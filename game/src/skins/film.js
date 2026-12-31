/* مشهد من الطبقات المصوّرة في Unreal: الخلفية وأضواؤها المتحركة، والطاولة، والصحن بلقطاته وانعكاسه،
   ومقاطع الكسر والطعام والطباخ، واللوحة والعداد.
   ملفات المشهد في assets/<المشهد>/: scene.json للوضعيات والمواضع، ومجلد l للكمبيوتر وs للجوال. */

import { Container, ImageSource, Sprite, Texture, TilingSprite } from '../../vendor/pixi.min.mjs';
import { clamp, inOutCubic, lerp, outCubic, ramp, smooth } from '../core/ease.js';
import { load, loadJson, within } from '../core/net.js';
import { plateFrame, POSE } from '../app/pose.js';
import { FOOT, invert3, LoopQuad, MAX_REF, mul3, planeMatrix, ProjQuad, RefMesh, uvMatrix } from '../gfx/layers.js';
import { Clip, ClipPool } from '../gfx/clip.js';
import { Dust } from '../gfx/dust.js';
import { Motes } from '../gfx/motes.js';
import { softGrain } from '../gfx/soft.js';
import { OVERSCAN } from '../app/camera.js';
import { HERO, heroPath, PlaceholderScene, topShape } from './placeholder.js';

const MASTER = 4 / 3;                    /* بكسل لكل وحدة في اللقطة الأصلية */
const FLIPS = 12;                        /* خطوات القلب */
const MID = 0.9;                         /* مستوى الصحن المقلوب الذي تُنقل عليه صورته (سم من الحافة) */
const SHUTTER = 0.012;                   /* زمن فتحة الغالق لضبابية الحركة (ث) */
export const RIGHT = [1, 0, 0], AWAY = [0, 1, 0];
const HALO = [0.46, 0.32, 0.15], PALE = [0.12, 0.09, 0.05];      /* هالة المؤشر على الطاولة حول الصحن، وعلى الرخام الأبيض */
const LAYERS = ['body', 'lid', 'gloss', 'under'];

export async function loadTexture(url, { mip = false, part = null } = {}) {
  const file = URL.createObjectURL(await load(url, part)), im = new Image();
  im.decoding = 'async'; im.src = file;
  try { await im.decode(); } finally { URL.revokeObjectURL(file); }
  return new Texture({ source: new ImageSource({ resource: im, alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: mip, scaleMode: 'linear', addressMode: 'clamp-to-edge' }) });
}

/* ---------- حركة الأجواء ---------- */
/* ضجيج أملس بين -1 و1، لا يتكرر على نمط ملحوظ */
const waver = (t, p) => (Math.sin(t * 1.0 + p * 5.1) + Math.sin(t * 1.73 + p * 2.3) + Math.sin(t * 2.91 + p * 8.7)) / 3;
const flicker = (t, p) => clamp(0.62 + 0.30 * waver(t * 3.1, p) + 0.26 * waver(t * 8.7, p + 0.37));

export const between = (list, v) => {
  /* العنصران المحيطان بالقيمة ووزن الثاني */
  if (v <= list[0]) return [0, 0, 0];
  const n = list.length - 1;
  if (v >= list[n]) return [n, n, 0];
  let i = 0; while (list[i + 1] < v) i++;
  return [i, i + 1, (v - list[i]) / (list[i + 1] - list[i])];
};
export const uniq = a => [...new Set(a)].sort((x, y) => x - y);
export const blankFrame = () => ({ c: [0, 0, 0], e: [1, 0, 0], u: [0, 0, 1], n: [0, -1, 0] });

/* ---------- لقطات الصحن ---------- */
export class PoseBook {
  constructor(meta, atlas) {
    this.poses = meta.poses;
    for (const p of this.poses) {
      p.frame = p.kind === 'hero' ? plateFrame({ pitch: HERO.pitch }, blankFrame()) : this.frameOf(p);
      if (p.kind === 'hero') p.frame.c[2] = HERO.z;
      /* من الشاشة إلى موضع اللقطة في الأطلس: مقياس ثم إزاحة، ومعه حدودها فيه */
      for (const l of LAYERS) if (p[l]) {
        const [page, x, y, w, h, sx, sy, k = 1] = p[l], u = meta.unit[l] / k, im = atlas[l + page];
        p[l + 'UV'] = [1 / (u * im.w), 1 / (u * im.h), (x - sx / u) / im.w, (y - sy / u) / im.h];
        p[l + 'Rect'] = [(x + 0.5) / im.w, (y + 0.5) / im.h, (x + w - 0.5) / im.w, (y + h - 0.5) / im.h];
      }
    }
    this.hero = this.poses.find(p => p.kind === 'hero');
    this.index(this.poses);
  }

  frameOf(p) { return plateFrame({ flip: p.flip }, blankFrame()); }

  find(kind, x, y, flip) { return this.poses.find(p => p.kind === kind && Math.abs(p.x - x) < 0.01 && Math.abs(p.y - y) < 0.01 && (flip === undefined || Math.abs(p.flip - flip) < 0.004)); }

  index(P) {
    const find = this.find.bind(this);
    this.rows = [0, 60];
    this.sx = uniq(P.filter(p => p.kind === 'stand').map(p => p.x));
    this.stand = this.rows.map(y => this.sx.map(x => find('stand', x, y)));
    this.rest = this.rows.map(y => this.sx.map(x => find('down', x, y)));
    this.fx = uniq(P.filter(p => p.kind === 'flip').map(p => p.x));
    /* flip[k][الصف][العمود]: خطوات القلب من 1 إلى 11 */
    this.flip = Array.from({ length: FLIPS - 1 }, (_, i) => this.rows.map(y => this.fx.map(x => find('flip', x, y, (i + 1) / FLIPS))));
    const slots = new Set(this.rest.flat()), grid = P.filter(p => p.kind === 'down' && !slots.has(p));
    /* صفوف الشبكة وأعمدتها قد تتقاطع مع الخانات، فتُستعار لقطة الخانة */
    const down = P.filter(p => p.kind === 'down');
    this.gx = uniq(grid.map(p => p.x)); this.gy = uniq(grid.map(p => p.y));
    this.grid = this.gy.map(y => this.gx.map(x => down.find(p => p.x === x && p.y === y)));
  }

  /* وضعيات واقفة أو مقلوبة ساكنة في صف بعينه */
  row(out, set, list, y, x, w) {
    const [r0, r1, tr] = between(this.rows, y), [i, j, t] = between(list, x);
    for (const [r, wr] of [[r0, 1 - tr], [r1, tr]]) for (const [k, wk] of [[i, 1 - t], [j, t]]) this.push(out, set[r][k], w * wr * wk);
  }

  push(out, pose, w, m = 1) {
    if (w <= 1e-4 || !pose) return;
    const e = out.find(o => o.pose === pose && o.m === m);
    if (e) e.w += w; else out.push({ pose, w, m });
  }

  /* أقرب اللقطات إلى حالة الصحن وأوزانها */
  pick(x, y, flip) {
    const out = [], X = Math.abs(x), f = clamp(flip) * FLIPS;
    if (f < 1e-3) this.row(out, this.stand, this.sx, y, X, 1);
    else if (f > FLIPS - 1e-3) this.down(out, X, y);
    else {
      const lo = Math.floor(f), t = f - lo;
      for (const [k, w] of [[lo, 1 - t], [lo + 1, t]]) {
        if (k === 0) this.row(out, this.stand, this.sx, y, X, w);
        else if (k === FLIPS) this.row(out, this.rest, this.sx, y, X, w);
        else this.row(out, this.flip[k - 1], this.fx, y, X, w);
      }
    }
    return this.finish(out, x, y, clamp(flip));
  }

  down(out, X, y) {
    /* قرب الخانة تغلب لقطتها، فالصحن الساكن صورته حادة بلا مزج */
    const [r0, r1, tr] = between(this.rows, y), r = tr > 0.5 ? r1 : r0;
    let best = 0, bd = Infinity;
    this.sx.forEach((sx, i) => { const d = Math.hypot(sx - X, this.rows[r] - y); if (d < bd) { bd = d; best = i; } });
    const near = smooth(clamp(1 - bd / 5));
    this.push(out, this.rest[r][best], near);
    if (near < 0.999) {
      const [i, j, t] = between(this.gx, X), [a, b, s] = between(this.gy, y), w = 1 - near;
      this.push(out, this.grid[a][i], w * (1 - t) * (1 - s)); this.push(out, this.grid[a][j], w * t * (1 - s));
      this.push(out, this.grid[b][i], w * (1 - t) * s); this.push(out, this.grid[b][j], w * t * s);
    }
  }

  finish(out, x, y = 0, flip = 0) {
    /* لقطة ناقصة: أقرب ما صُوِّر إليها */
    if (!out.length) {
      const X = Math.abs(x), far = p => (p.kind === 'hero' ? 1e6 : 0) + Math.abs(p.flip - flip) * 400 + Math.hypot(p.x - X, p.y - y);
      out.push({ pose: this.poses.filter(p => p.body).reduce((a, b) => (far(b) < far(a) ? b : a)), w: 1, m: 1 });
    }
    this.level(out);
    for (const o of out) o.m = x < 0 ? -1 : 1;
    return out;
  }

  /* أثقل اللقطات وزناً، ومجموع أوزانها واحد */
  level(out) {
    out.sort((a, b) => b.w - a.w);
    if (out.length > MAX_REF) out.length = MAX_REF;
    let s = 0; for (const o of out) s += o.w;
    for (const o of out) o.w /= s;
    return out;
  }
}

/* ---------- الصحن ---------- */
const V = (p, k, q) => [p[0] + k * q[0], p[1] + k * q[1], p[2] + k * q[2]];
const times = (v, k) => [v[0] * k, v[1] * k, v[2] * k];

/* ظل الصحن المرفوع عن الطاولة: من لحظة في القلب ترتفع مثله، فيأتي ناعماً كما صُوّر. at اللحظة، وw نصيبها، وrest ما زاد من ارتفاع (سم).
   أول القلب لا يصلح: صحنه يحجب ظله فلم يُحفظ. فالواقف المرفوع يأخذ ظل نظيره المائل إلى الجهة الأخرى */
function risen(flip, lift) {
  if (flip < 0.5) return { at: 0.69 - 0.38 * flip, w: smooth(clamp(lift / 1.8)), rest: Math.max(0, lift - 4.5 * (1 - 2 * flip)) };
  /* ظل التلامس الأسود يزول سريعاً مع أول الارتفاع */
  const now = POSE.hop * Math.sin(Math.PI * clamp(flip)) + Math.max(lift, Math.min(lift * 2.5, 1.8)), t = Math.min(now, POSE.hop);
  return { at: 1 - Math.asin(t / POSE.hop) / Math.PI, w: 1, rest: now - t };
}

export class FilmPlate {
  constructor(scene, actor, halo = 13) {
    this.scene = scene; this.cam = scene.cam; this.actor = actor;
    this.under = new Container(); this.body = new Container();
    this.mesh = new RefMesh(scene.cam, { body: scene.atlas.body0.tex, gloss: scene.atlas.gloss0.tex, ink: scene.inkColor, rim: scene.rimColor, clear: CLEAR[scene.id] });
    this.mesh.setInk(actor.ink.texture);
    this.quad = new ProjQuad(scene.atlas.body0.tex, scene.rimColor);
    this.shade = new ProjQuad(scene.atlas.under0.tex, scene.id === 'garden' ? PALE : HALO, halo);
    this.gain = this.shade.u.uShade = 1 / (scene.meta.underGain || 1);      /* الانعكاس محفوظ أسطع من حقيقته كي لا يطمسه الضغط */
    this.mirror = new ProjQuad(scene.atlas.under0.tex, HALO);      /* انعكاس الصحن المرفوع وحده، وظله في shade */
    this.mirror.u.uShade = this.gain; this.mirror.u.uAlpha = 0; this.mirror.visible = false;
    this.under.addChild(this.shade, this.mirror);
    this.body.addChild(this.mesh, this.quad);
    this.frame = blankFrame();
    this.clip = this.soon = this.dust = null;
    this.o = {};
  }

  /* ينقل لقطات المستوى إلى مكان الصحن الحالي */
  project(q, refs, key, plane, target, vel, pad) {
    const u = q.u, cam = this.cam, T = invert3(planeMatrix(cam, target[0], target[1], target[2])), box = [1e9, 1e9, -1e9, -1e9];
    let n = 0;
    for (const r of refs) {
      const p = r.pose, uv = p[key + 'UV'];
      if (!uv) continue;
      const [c, e, up] = plane(p, r.m, r), H = mul3(uvMatrix(uv), mul3(planeMatrix(cam, c, e, up), T)), I = invert3(H), R = p[key + 'Rect'];
      u.uRW[n] = r.w; u.uH.set(H, n * 9); u.uRect.set(R, n * 4); n++;
      for (const [a, b] of [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]]) {
        const w = I[2] * a + I[5] * b + I[8], sx = (I[0] * a + I[3] * b + I[6]) / w, sy = (I[1] * a + I[4] * b + I[7]) / w;
        if (sx < box[0]) box[0] = sx; if (sy < box[1]) box[1] = sy; if (sx > box[2]) box[2] = sx; if (sy > box[3]) box[3] = sy;
      }
    }
    for (let i = n; i < MAX_REF; i++) u.uRW[i] = 0;
    const L = Math.hypot(vel[0], vel[1]);
    u.uVel[0] = vel[0]; u.uVel[1] = vel[1]; u.uTaps = L > 1 ? Math.min(12, Math.ceil(L / this.gap) + 3) : 1;
    const bx = Math.abs(vel[0]) / 2 + pad, by = Math.abs(vel[1]) / 2 + pad;
    u.uBox[0] = box[0] - bx; u.uBox[1] = box[1] - by; u.uBox[2] = box[2] + bx; u.uBox[3] = box[3] + by;
    return n > 0;
  }

  /* ---------- المقاطع ---------- */
  /* يجهّز المقطع حين يعلن المخرج قرب الحاجة إليه، فلا ينتظر اللاعب فك الفيديو */
  prepare(a) {
    if (!a.soon || a.soon === this.soon) return;
    this.soon = a.soon;
    this.clip?.destroy();
    this.clip = this.scene.clip(a.soon.food ? 'food' : `break_${'AB'[a.soon.broken]}${this.scene.book.rows[a.y > 30 ? 1 : 0]}`);
    if (this.clip) this.body.addChildAt(this.clip, 0);
  }

  /* يضع المقطع في مكان الصحن. كل عنصر: [المستوى حيث صُوّر، المستوى المطلوب، الوزن] */
  aim(clip, planes) {
    const [x, y, w, h] = clip.def.rect, at = [x, y, x + w, y, x + w, y + h, x, y + h], out = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const [src, dst, k] of planes) {
      if (k <= 0) continue;
      const M = mul3(planeMatrix(this.cam, dst[0], dst[1], dst[2]), invert3(planeMatrix(this.cam, src[0], src[1], src[2])));
      for (let i = 0; i < 8; i += 2) {
        const p = at[i], q = at[i + 1], d = M[2] * p + M[5] * q + M[8];
        out[i] += k * (M[0] * p + M[3] * q + M[6]) / d; out[i + 1] += k * (M[1] * p + M[4] * q + M[7]) / d;
      }
    }
    clip.place(out);
  }

  /* ضوء الموضع x على مقطع صُوّر في عمود واحد: الصحن عند طرف الطاولة أخفت منه في الوسط */
  tint({ u, def: { tint, mirror } }, x) {
    if (!tint) return;
    const [i, j, t] = between(tint.x, mirror === false ? x : Math.abs(x));
    for (let k = 0; k < 9; k++) u.uTint[k] = lerp(tint.k[i][k], tint.k[j][k], t);
  }

  /* الكسر: يحل المقطع محل الصحن في أول صورتين، وينتقل من مستوى الصحن الواقف إلى مستوى الطاولة مع سقوط القطع.
     يعيد ما بقي ظاهراً من الصحن السليم */
  playBreak(a, f, stage) {
    const c = this.clip, t = a.broken.t, D = c.def, m = a.x < 0 && D.mirror !== false ? -1 : 1, hit = this.scene.breakImpact, w = ramp(t, hit, hit + 0.34);
    c.sync(t, stage.dt, stage.manual); c.visible = c.shown;
    this.tint(c, a.x);
    this.aim(c, [
      [[[D.x + f.c[0], D.y + f.c[1], f.c[2]], times(f.e, m), f.u], [[a.x + f.c[0], a.y + f.c[1], f.c[2]], f.e, f.u], 1 - w],
      [[[D.x, D.y, 0.4], times(RIGHT, m), AWAY], [[a.x, a.y, 0.4], RIGHT, AWAY], w],
    ]);
    this.puff(a, t - hit);
    /* جهاز شديد البطء أخذ الفيديو قبل سقوط القطع: يتلاشى الصحن في غباره، ولا يبقى واقفاً كأنه سليم */
    const lost = c.cut && c.last < hit + 0.5 ? 1 - ramp(t, hit, hit + 0.2) : 1;
    c.u.uFade = lost;
    return c.shown ? 1 - ramp(t, 0, 0.07) : lost;
  }

  /* غبار خزفي منذ لحظة الارتطام */
  puff(a, t) {
    if (t <= 0) return;
    if (!this.dust) this.body.addChild(this.dust = new Dust(this.cam, a.x, a.y, a.id, this.scene.meta.dust));
    this.dust.update(t - 0.1);
  }

  /* الصب والتقديم: مقطع واحد وسط المقدمة، ثم يتحرك مع الطبق */
  playFood(h, x, y, fr, stage, m) {
    const c = this.clip, g = this.scene.book.hero.frame;
    c.sync(h.t, stage.dt, stage.manual);
    c.visible = c.shown && h.pour > 0;
    if (!c.visible) return 1;
    this.aim(c, [[[[HERO.x + g.c[0], HERO.y + g.c[1], g.c[2]], times(g.e, m), g.u], [[x + fr.c[0], y + fr.c[1], fr.c[2]], fr.e, fr.u], 1]]);
    c.u.uFade = 1 - ramp(h.fly, 0.8, 1);
    return h.pour > 0.03 ? 0 : 1;           /* المقطع يبدأ بالصحن نفسه في موضعه، فيحل محله دون مزج */
  }

  /* ---------- الإطار ---------- */
  /* أين الصحن الآن؟ في خانته، أو يتقدم إلى موضع الصب، أو ينكسر. fade ما بقي ظاهراً من صورته تحت مقطعه */
  now(a, f, stage) {
    const { cam, scene, o } = this, h = a.hero, filmed = !!this.clip && !this.clip.failed;
    let x = a.x, y = a.y, fr = f, fade = 1;
    const turn = a.x > 0 ? -1 : 1;              /* الإبريق يأتي من الجهة المقابلة لموضع الصحن، حيث لا بطاقة */
    this.body.scale.set(1); this.body.position.set(0, 0);
    if (h) {
      const w = heroPath(a, f.c[2], h), fly = h.fly;
      fr = plateFrame({ pitch: lerp(POSE.tilt, HERO.pitch, w.m), lift: 0 }, this.frame);
      x = w.x; y = w.y; fr.c[2] = w.z;
      const t = stage.scoreTarget, k = lerp(1, 0.08, fly);
      cam.project(x + fr.c[0], y + fr.c[1], fr.c[2], o);
      this.body.scale.set(k);
      this.body.position.set(o.x * (1 - k) + lerp(0, t.x - o.x, fly * fly), o.y * (1 - k) + lerp(0, t.y - o.y, fly) - 90 * Math.sin(Math.PI * fly));
      fade = 1 - ramp(fly, 0.8, 1);
      if (filmed) fade *= this.playFood(h, x, y, fr, stage, turn);
    } else if (a.broken && filmed) fade = this.playBreak(a, f, stage);
    else if (a.broken) { this.puff(a, a.broken.t - scene.breakImpact); fade = 1 - ramp(a.broken.t, scene.breakImpact, scene.breakImpact + 0.2); }      /* انقطع النت قبل وصول المقطع: يتلاشى الصحن في غباره */
    else if (filmed) this.clip.sync(0, stage.dt, stage.manual);
    return { x, y, fr, fade, turn };
  }

  /* لقطات الصحن المناسبة لهذه اللحظة. وفي تقدمه تحل لقطة التقديم محل لقطة وقوفه */
  shots(a, turn) {
    const B = this.scene.book;
    if (!a.hero) return B.pick(a.x, a.y, a.flip);
    const w = smooth(clamp(a.hero.move)), refs = B.pick(a.x, a.y, 0).map(r => ({ ...r, w: r.w * (1 - w) }));
    if (w > 0) refs.push({ pose: B.hero, w, m: turn });
    return refs.filter(r => r.w > 1e-3).sort((p, q) => q.w - p.w).slice(0, MAX_REF);
  }

  /* ما يقطعه على الشاشة أثناء فتحة الغالق */
  smear(a, S, stage) {
    const { cam, o } = this;
    this.gap = stage.quality ? 6 : 2.5;         /* المسافة بين نسخ ضبابية الحركة: أقرب، فأنعم */
    if (!S.motionBlur || stage.quality > 1 || !(a.vx || a.vy)) return [0, 0];
    const p = cam.project(a.x, a.y, 0, o), px = p.x, py = p.y;
    cam.project(a.x + a.vx * SHUTTER, a.y + a.vy * SHUTTER, 0, o);
    return [o.x - px, o.y - py];
  }

  drawPlate(a, S, { x, y, fr, fade }, refs) {
    const { mesh } = this, u = mesh.u;
    mesh.setFrame(x, y, fr); mesh.setRefs(refs);
    u.uInkAlpha = S.hideInk ? 0 : a.inkAlpha; u.uGlow = a.glow; u.uHover = a.hover; u.uFade = fade;
  }

  /* هالة المؤشر على الطاولة حول الصحن */
  halo(x, y, hover, z = 0) {
    const u = this.shade.u;
    u.uHover = hover;
    if (hover > 0.002) u.uPlate.set(invert3(planeMatrix(this.cam, [x, y, z], RIGHT, AWAY)));
  }

  update(a, f, S, stage) {
    const { mesh, quad, shade, mirror, cam, scene } = this, h = a.hero;
    this.prepare(a);
    this.under.visible = this.body.visible = a.visible;
    if (!a.visible) { this.clip?.destroy(); this.clip = null; return; }      /* قُدّم الطبق: تُحرَّر صورة مقطعه */
    const at0 = this.now(a, f, stage), { x, y, fr, fade, turn } = at0, refs = this.shots(a, turn), vel = this.smear(a, S, stage);
    const flat = !h && a.flip > 0.9999;
    mesh.visible = !flat && fade > 0; quad.visible = flat;
    if (mesh.visible) this.drawPlate(a, S, at0, refs);
    if (quad.visible) {
      const at = (px, py, fm, m) => [V([px + fm.c[0], py + fm.c[1], fm.c[2]], -MID, fm.n), times(fm.e, m), fm.u];
      this.project(quad, refs, 'body', (p, m) => at(p.x, p.y, p.frame, m), at(x, y, fr, 1), vel, 3);
      quad.u.uHover = a.hover;
      if (a.hover > 0.002) for (const [k, d] of [['uPlate', 0], ['uFoot', FOOT]]) quad.u[k].set(invert3(planeMatrix(cam, V(V([x, y, 0], 1, fr.c), -d, fr.n), fr.e, fr.u)));
    }

    /* الظل والانعكاس على مستوى الطاولة.
       ظل القطع المكسورة وانعكاسها داخل مقطع الكسر، ويحلان محل ظل الصحن بالتدريج */
    const gone = a.broken ? ramp(a.broken.t, scene.breakImpact - 1 / 30, scene.breakImpact + 0.1) : 0;
    const lift = a.lift + a.hover * 1.1, k = (h ? 1 - smooth(clamp(h.move * 1.6)) : 1) * (1 - gone), z = flat ? -MID : 0, glass = scene.id === 'theatre', up = lift > 0.01 && !glass;
    const lay = (q, list, drop, fade) => { this.project(q, list, 'under', (p, m) => [[p.x, p.y, z], [m, 0, 0], AWAY], [[a.x, a.y, z - drop], RIGHT, AWAY], vel, a.hover > 0.002 ? 66 : 6); q.u.uFade = fade; };
    shade.visible = k > 0.01; mirror.visible = shade.visible && up;
    if (shade.visible) {
      shade.u.uShade = up ? 0 : this.gain;
      if (up) {
        const { at, w, rest } = risen(a.flip, lift), B = scene.book, part = (list, q) => list.map(r => ({ ...r, w: r.w * q }));
        const list = w < 1 ? [...part(B.pick(a.x, a.y, a.flip), 1 - w), ...part(B.pick(a.x, a.y, at), w)] : B.pick(a.x, a.y, at);
        lay(shade, B.level(list.filter(r => r.w > 1e-3)), 0, k * (1 - 0.5 * clamp(rest / 12)));
        lay(mirror, refs, lift, k * (1 - 0.62 * clamp(lift / 14)));      /* ويهبط انعكاسه بقدر ما ارتفع */
      } else lay(shade, refs, glass ? lift : 0, k * (glass ? 1 - 0.62 * clamp(lift / 14) : 1));      /* زجاج المسرح مرآة: لا ظل عليه، وانعكاس الصحن يهبط بقدر ارتفاعه */
      this.halo(a.x, a.y, a.hover, lift);
    }
  }

  destroy() {
    this.clip?.destroy();
    this.under.destroy({ children: true }); this.body.destroy({ children: true });
  }
}

/* ---------- المشهد ---------- */
const chefScale = v => clamp(v.hh / 540, 1, 1.22);      /* يكبر قليلاً على الشاشات الطويلة */
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(v => v ** 2.2);
const INK = { theatre: 0x101c38, kitchen: 0x2c160b, library: 0x14301f, garden: 0x0d3742, palace: 0x46101c };
const CLEAR = { kitchen: 0.88, palace: 0.8 };             /* غشاوة الضوء على طلائهما أوسع، فتُخفف عن الكتابة أكثر */
const GLOW = { palace: { tint: 0xffc67a, gain: 0.4, size: 4.3 }, garden: { tint: 0xffc247, gain: 0.34, size: 4.4 } };      /* المخمل العنابي يحمرّ تحت الهالة المعتادة، والرخام الأبيض يحترق */

/* غبار شعاع الشمس الداخل من المشربية إلى يمين المكتب */
const MOTES = { library: { beam: [330, -560, 900, 40, 170, 230] } };

export class FilmScene extends PlaceholderScene {
  constructor(id, cam, meta, tex, reels = {}) {
    super(id, cam);
    this.meta = meta; this.textures = tex; this.reels = reels; this.pool = new ClipPool();
    const b = reels.break_A0;
    if (b) { this.breakImpact = b.crack / b.fps; this.breakDuration = b.frames / b.fps; }
    this.inkColor = hex(INK[id]); this.rimColor = [1.0, 0.965, 0.87]; this.halo = GLOW[id];
    this.backdrop.removeChildren().forEach(c => c.destroy());
    this.lamps = [];
    /* تبقى حدود السطح قناعاً للظل والانعكاس، ويُستبدل رسم الطاولة بصورتها */
    if (meta.tableX) this.underMask.clear().poly(topShape(cam, meta.tableX)).fill(0xffffff);      /* طاولة أعرض من مساحة الصحون */
    const mask = this.underMask;
    this.table.removeChildren().forEach(c => { if (c !== mask) c.destroy(); });
    this.atlas = {}; this.moving = [];
    const props = {};
    for (const [name, im] of Object.entries(meta.images)) {
      if (im.w) this.atlas[name] = { tex: tex[name], w: im.w, h: im.h };
      else if (im.prop) (props[im.prop] ||= []).push(name);
      else (name === 'table' || im.layer === 'table' ? this.table : this.backdrop).addChild(this.piece(name));
    }
    this.grain = new TilingSprite({ texture: softGrain(), width: OVERSCAN.w, height: OVERSCAN.h, blendMode: 'add' });
    this.grain.position.set(-OVERSCAN.w / 2, -OVERSCAN.h / 2);
    if (MOTES[id]) this.table.addChild(this.motes = new Motes(MOTES[id]));
    this.table.addChild(this.grain, mask);
    /* اللوحة والعداد ولوحة النقاط والقبعة */
    const prop = n => { const c = new Container(); for (const name of props[n]) c.addChild(this.piece(name)); return c; };
    if (props.board) {
      const b = this.board, m = meta.board || {};
      b.view.destroy({ children: true });
      Object.assign(b, m, { view: prop('board'), text: { ...b.text, ...m.text }, sub: { ...b.sub, ...m.sub } });
    }
    if (props.timer) this.timer = { r: 78, width: 13, ...meta.timer, view: prop('timer') };
    if (props.plaque) { this.scorePlaque = prop('plaque'); this.score = meta.score; }
    if (props.hat) this.makeHat = () => prop('hat');
    if (props.stand) {
      const on = this.piece('stand'), view = new Container({ visible: false });
      view.addChild(this.piece('stand_empty'), on);
      this.stand = { view, on };
    }
    this.book = this.makeBook(meta);
  }

  makeBook(meta) { return new PoseBook(meta, this.atlas); }

  /* صورة في موضعها بوحدات اللعبة. الأضواء المتحركة تُجمع فوق ما تحتها */
  piece(name) {
    const im = this.meta.images[name], t = this.textures[name], s = im.loop ? new LoopQuad(t, im.loop) : new Sprite(t), k = 1 / (MASTER * im.scale) / (t.width / im.px);
    s.scale.set(k); s.position.set(im.x ?? -t.width * k / 2, im.y ?? -t.height * k / 2);
    if (im.kind && !im.loop) s.blendMode = 'add';
    if (im.kind) this.moving.push({ s, ...im });
    return s;
  }

  createPlate(actor) { return new FilmPlate(this, actor); }

  /* لا يبدأ السؤال قبل وصول المقاطع، إلا إن طال الانتظار */
  ready() { return within(25000, this.films); }

  /* مقطع جديد بالاسم، أو null إن لم يُصوَّر */
  clip(name) { return this.play(this.reels[name]); }
  play(d) { return d ? new Clip(this.pool, d) : null; }

  /* تعبير الطباخ المتاح: ما لم يُصوَّر من تعابير الخطأ ينوب عنه الحزين، ومعه صوته */
  chefMood(mood) { return this.reels['chef_' + mood] || mood === 'proud' ? mood : 'sad'; }
  chefReel(mood) { return this.reels['chef_' + this.chefMood(mood)]; }
  chefDuration(mood) { const d = this.chefReel(mood); return d ? d.frames / d.fps : undefined; }

  /* ما يشغله من عرض الشاشة (0..1) */
  chefWidth(mood, view) { return -(this.reels['chef_' + mood]?.rect[0] ?? 0) * chefScale(view) / (2 * view.hw); }

  /* أين يصل الطباخ من الشاشة: بُعد طرف قبعته عن الوسط، وجهته */
  chefEdge(S, stage) {
    const c = S.chef, d = c && this.chefReel(c.mood);
    return d ? { side: c.side, x: stage.view.hw + d.rect[0] * chefScale(stage.view) } : null;
  }

  /* الطباخ: مقطعه ملتصق بحافة الشاشة، ونسخته المعكوسة للجهة الأخرى */
  updateChef(S, stage) {
    const c = S.chef, mood = c?.mood || S.chefSoon;
    if (!mood) { this.chefClip?.destroy(); this.chefClip = null; return; }
    if (this.chefClip?.mood !== mood) {
      this.chefClip?.destroy();
      this.chefClip = this.play(this.chefReel(mood));
      if (this.chefClip) { this.chefClip.mood = mood; stage.chefLayer.addChild(this.chefClip); }
    }
    const k = this.chefClip;
    if (!k) return;
    if (c?.stay) c.t += stage.dt;                          /* في شاشة النتيجة لا يعدّ له المخرج زمناً */
    k.sync(c ? c.t : 0, stage.dt, stage.manual); k.visible = !!c && k.shown;
    if (c) {
      /* جسمه مقصوص عند أسفل الشاشة، فيبقى أسفله على حافتها */
      const [x, y, w, h] = k.def.rect, { hw, hh } = stage.view, q = chefScale(stage.view);
      const x0 = c.side * (hw + x * q), x1 = c.side * (hw + (x + w) * q), y1 = hh + (y + h - 540) * q, y0 = y1 - h * q;
      k.place([x0, y0, x1, y0, x1, y1, x0, y1]);
    }
  }

  /* حامل التقديم: يصعد من أسفل الشاشة ليستقبل الصحن، ويهبط حين يُرفع الطبق عنه */
  updateStand(stage) {
    const h = stage.serving?.hero, s = this.stand;
    s.view.visible = !!h && h.fly < 1;
    if (!h) return;
    const down = (h.present + h.fly) / 2;
    s.view.y = (stage.view.hh - 40) * (1 - outCubic(clamp(h.move * 1.12)) + down * down);
    s.on.alpha = smooth(ramp(h.move, 0.8, 1)) * (1 - ramp(h.present, 0, 0.5));
  }

  update(S, dt, stage) {
    super.update(S, dt, stage);
    if (this.stand) this.updateStand(stage);
    const t = stage.time;
    this.grain.visible = stage.quality < 2; this.grain.tileScale.set(1 / stage.view.res);       /* حبيبة لكل بكسل على الشاشة */
    if (this.motes && (this.motes.visible = stage.quality < 2)) this.motes.update(t);
    for (const { s, kind, phase = 0, side = 0, of = 3, period = 9 } of this.moving) {
      if (kind === 'bulb') s.alpha = 0.5 + 0.38 * Math.sin(t * 1.9 - phase * Math.PI * 2 / 3) + 0.12 * Math.sin(t * 7.3 + phase * 2.1) * Math.sin(t * 0.9 + phase);
      else if (kind === 'mini') s.alpha = 0.5 + 0.42 * Math.tanh(2.2 * Math.sin(t * 2.6 + phase * Math.PI));
      else if (kind === 'flame') s.alpha = flicker(t, phase);                                  /* ضوء النار والفانوس */
      else if (kind === 'loop') s.update(t + phase);
      else if (kind === 'sway') s.alpha = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (t / period + 0.06 * waver(t * 0.7, 1) - phase / of));      /* ظلال أوراق تتمايل: مجموع أوزانها ثابت */
      else if (kind === 'beam') { s.alpha = 0.62 + 0.26 * Math.sin(t * 0.43 + phase) + 0.12 * Math.sin(t * 1.17 + phase * 1.7); s.skew.x = side * 0.018 * Math.sin(t * 0.31 + phase); }
    }
  }

  destroy() {
    this.chefClip?.destroy(); this.pool.destroy();
    super.destroy();
    this.timer?.view.destroy({ children: true }); this.scorePlaque?.destroy({ children: true }); this.stand?.view.destroy({ children: true });
    for (const t of Object.values(this.textures)) t.destroy(true);
  }
}

/* الطباخ واحد في كل المشاهد، ومقاطعه في assets/chef */
let cast = null;

/* يختار مقاس الصور بحسب كثافة الشاشة، ثم يحمّلها كلها معاً. Kind صنف المشهد، وpart تُستدعى بما وصل من صوره، من 0 إلى 1 */
export async function loadFilm(id, skin, base, Kind = FilmScene, part = null) {
  const dir = new URL(`assets/${id}/`, base), chefs = new URL('assets/chef/', base), index = d => loadJson(new URL('scene.json', d));
  cast ||= index(chefs).catch(e => { cast = null; console.warn('الطباخ', e.message); return { clips: {} }; });
  const [meta, chef] = await Promise.all([index(dir), cast]), gl = skin.stage.renderer.gl, max = gl?.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  /* الجوال: الصور الصغيرة تكفي شاشته، وتوفر ثلاثة أرباع ذاكرة الرسوم. النص يبقى بدقة الشاشة كاملة */
  const v = skin.stage.view, small = v.res <= 0.8 || Math.min(v.w, v.h) < 500 || max < 4096, sz = small ? 's' : 'l', half = small ? 0.5 : 1;
  const names = Object.keys(meta.images), tex = {}, reels = {};
  const add = (clips, from, more) => { for (const [n, d] of Object.entries(clips || {})) reels[n] = { ...d, ...more, w: d.w * half, h: d.h * half, url: new URL(`${sz}/${n}.mp4`, from).href }; };
  add(meta.clips, dir); add(chef.clips, chefs, { light: meta.chef, shared: true });
  /* ما وصل من حجم الصور كلها */
  const got = {}, sum = f => names.reduce((s, n) => s + meta.images[n].kb[small ? 1 : 0] * f(n), 0), all = sum(() => 1);
  const tell = n => part && (u => { got[n] = u; part(sum(k => got[k] || 0) / all); });
  await Promise.all(names.map(async n => { tex[n] = await loadTexture(new URL(`${sz}/${n}.webp`, dir).href, { mip: !!meta.images[n].w, part: tell(n) }); }));
  const scene = new Kind(id, skin.cam, meta, tex, reels);
  /* المقاطع تكمل تحميلها أثناء شاشة البداية والنظر. وما له late ينتظر دوره: 1 بداية الجولة، و2 السؤال الأخير */
  const fetch = (a, b) => Promise.allSettled(Object.values(reels).filter(({ late = 0 }) => late >= a && late <= b).map(d => scene.pool.fetch(d)));
  scene.films = fetch(0, 0); scene.later = n => fetch(1, n);
  return scene;
}
