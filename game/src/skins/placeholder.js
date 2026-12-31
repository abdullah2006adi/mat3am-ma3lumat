/* الأشكال المؤقتة: لتجربة اللعب قبل التصوير، ولأي مشهد لم يُصوَّر بعد.
   لها الواجهة نفسها التي لمشاهد الطبقات المصوّرة. */

import { Container, Graphics, ImageSource, Sprite, Texture } from '../../vendor/pixi.min.mjs';
import { TABLE } from '../core/layout.js';
import { clamp, inOutCubic, lerp, outCubic, ramp, smooth } from '../core/ease.js';
import { createRng } from '../core/rng.js';
import { outline, plateFrame, platePoint, POSE } from '../app/pose.js';
import { PlateMesh } from '../gfx/plate.js';
import { softDot } from '../gfx/soft.js';
import { BOARD_FONTS } from '../app/theme.js';

const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

const LOOK = {
  kitchen: { bg: ['#4a2f1c', '#1c100a'], lamp: 0xffa94d, table: 0x5b3a22, edge: 0x3a2414, base: 0xe6cfa6, rim: 0x9a5230, ink: 0x2c160b, food: 0xd8952f, sauce: 0xb35a1c, mirror: 0.04 },
  theatre: { bg: ['#0b1a44', '#05060f'], lamp: 0xffb85c, table: 0x0b0c11, edge: 0xb98b3c, base: 0xf4f4f1, rim: 0x2d4c8f, ink: 0x14233f, food: 0x4a2716, sauce: 0x2a120a, mirror: 0.2 },
  library: { bg: ['#38271a', '#120b07'], lamp: 0xffc070, table: 0x5a3521, edge: 0x3b2114, base: 0xf5ecd6, rim: 0x1f6b52, ink: 0x1c3a2c, food: 0xd59a45, sauce: 0x6b3310, mirror: 0.07 },
  garden: { bg: ['#a9c9b4', '#5f8a6c'], lamp: 0xfff2c4, table: 0xe9e7e2, edge: 0xbdb9b0, base: 0xffffff, rim: 0x2ba6a4, ink: 0x0f3f4a, food: 0xe2a94e, sauce: 0xe9b22c, mirror: 0.06 },
  palace: { bg: ['#27203f', '#0b0814'], lamp: 0xffb35a, table: 0x6a1226, edge: 0x3f0915, base: 0xf7eeda, rim: 0xc79a3e, ink: 0x4a1320, food: 0xe7b04a, sauce: 0x9a4a1a, mirror: 0 },
};

function gradient([a, b]) {
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
  const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 8, 256);
  return new Texture({ source: new ImageSource({ resource: cv }) });
}

export const HERO = { x: 0, y: -115.6, z: 70, pitch: 82 };           /* موضع الصب وسط المقدمة */

/* طريق الصحن: يعلو قليلاً ثم ينزل في موضع الصب بهدوء، ثم يتقدم الطبق نحو العين على خط النظر نفسه فيكبر في مكانه */
export const heroPath = (a, z, h) => {
  const m = inOutCubic(h.move), p = h.present;
  return { m, x: lerp(a.x, HERO.x, m), y: lerp(a.y, HERO.y - 28.6 * p, m), z: lerp(z, HERO.z + 14.7 * p, m) + 13 * Math.sin(Math.PI * h.move) ** 2 };
};

/* سطح الطاولة على الشاشة. half: نصف عرضها إن كانت أعرض من مساحة الصحون */
export function topShape(cam, half) {
  const { minX, maxX, minY: c, maxY: d } = TABLE, a = half ? -half : minX, b = half || maxX;
  return [[a, c], [b, c], [b, d], [a, d]].flatMap(([x, y]) => { const o = cam.project(x, y, 0); return [o.x, o.y]; });
}

export class PlaceholderPlate {
  constructor(scene, actor) {
    this.scene = scene; this.cam = scene.cam;
    const L = scene.look, look = { base: hex(L.base), rim: hex(L.rim), ink: hex(L.ink) };
    this.under = new Container(); this.body = new Container();
    this.shadow = new Sprite(softDot()); this.shadow.anchor.set(0.5); this.shadow.tint = 0;
    this.under.addChild(this.shadow);
    if (L.mirror) { this.mirror = new PlateMesh(this.cam, look, true); this.under.addChild(this.mirror); this.mirror.u.uFade = L.mirror; }
    this.mesh = new PlateMesh(this.cam, look);
    this.food = new Graphics(); this.shards = new Graphics();
    this.body.addChild(this.mesh, this.food, this.shards);
    this.mesh.setInk(actor.ink.texture);
    this.o = {}; this.frame = plateFrame({ flip: 0 });
    this.seed = createRng('shards' + actor.id);
    this.pieces = null;
  }

  update(a, f, S, stage) {
    const o = this.o, cam = this.cam, L = this.scene.look;
    this.under.visible = this.body.visible = a.visible;
    if (!a.visible) return;
    this.food.clear(); this.shards.clear();
    let x = a.x, y = a.y, fr = f, alpha = 1;
    if (a.hero) {
      const h = a.hero, w = heroPath(a, f.c[2], h), fly = h.fly;
      fr = plateFrame({ pitch: lerp(POSE.tilt, HERO.pitch, w.m), lift: 0 }, this.frame);
      x = w.x; y = w.y; fr.c[2] = w.z;
      const t = stage.scoreTarget, c = cam.project(x + fr.c[0], y + fr.c[1], fr.c[2], o), k = lerp(1, 0.08, fly);
      const px = lerp(0, t.x - o.x, fly * fly), py = lerp(0, t.y - o.y, fly) - 90 * Math.sin(Math.PI * fly);
      this.body.scale.set(k); this.body.position.set(o.x * (1 - k) + px, o.y * (1 - k) + py);
      alpha = 1 - ramp(fly, 0.8, 1);
    } else { this.body.scale.set(1); this.body.position.set(0, 0); }

    const u = this.mesh.u;
    this.mesh.setFrame(x, y, fr);
    u.uInkAlpha = S.hideInk ? 0 : a.inkAlpha; u.uGlow = a.glow; u.uHover = a.hover; u.uFade = alpha;
    this.mesh.visible = !a.broken || a.broken.t < 0.16;
    if (this.mirror) { this.mirror.setFrame(x, y, fr); this.mirror.u.uInkAlpha = S.hideInk ? 0 : a.inkAlpha; this.mirror.u.uFade = L.mirror * (a.hero ? 1 - a.hero.move : 1) * clamp(1 - a.lift / 40); this.mirror.visible = this.mesh.visible; }

    /* ظل ناعم يبتعد ويخفت مع الارتفاع */
    const h = Math.max(0, fr.c[2] - Math.abs(fr.u[2]) * 13), up = clamp(h / 16);
    cam.project(x, y + fr.c[1] + h * 0.3, 0, o);
    const depth = lerp(9, 14.5, Math.abs(fr.n[2]));
    this.shadow.position.set(o.x, o.y); this.shadow.scale.set(o.scale * 30 * (1 + 0.5 * up) / 128 * 1.45, o.scale * depth * (1 + 0.5 * up) / 128 * 1.3);
    this.shadow.alpha = (0.75 - 0.5 * up) * (a.hero ? 1 - a.hero.move : 1) * (a.broken ? 1 - ramp(a.broken.t, 0.1, 0.5) * 0.7 : 1);

    if (a.hero) this.drawFood(a.hero, x, y, fr, alpha);
    if (a.broken) this.drawBreak(a, f);
  }

  /* قرص طعام يكبر، وخيط ينصب من أعلى */
  drawFood(h, x, y, f, alpha) {
    const g = this.food, L = this.scene.look, cam = this.cam, k = smooth(h.pour);
    if (k <= 0) return;
    const disc = (r, d, color, al) => {
      const pts = [];
      for (let i = 0; i < 36; i++) { const t = i / 36 * Math.PI * 2, w = r * (1 + 0.04 * Math.sin(t * 5 + 1)), o = cam.project(...platePoint(f, x, y, Math.cos(t) * w, Math.sin(t) * w, d)); pts.push(o.x, o.y); }
      g.poly(pts).fill({ color, alpha: al * alpha });
    };
    for (let i = 0; i < 6; i++) disc(7.6 * Math.min(1, k * 1.6) * (1 - i * 0.05), 1.7 - i * 0.75 * k, i % 2 ? L.food : L.sauce, 1);
    disc(5.2 * k, 1.7 - 4.4 * k, L.sauce, 0.95);
    if (h.pour < 0.86) { const o = cam.project(...platePoint(f, x, y, 0, 0, -2.4)); g.rect(o.x - 13, -900, 26, 900 + o.y).fill({ color: L.sauce, alpha: 0.92 * alpha }); }
  }

  /* شقوق، ثم قطع تتناثر وتستقر */
  drawBreak(a, f) {
    const g = this.shards, t = a.broken.t, L = this.scene.look, cam = this.cam, R = TABLE.plateRadius;
    if (!this.pieces) {
      const rng = this.seed, n = 13, cut = Array.from({ length: n }, (_, i) => (i + rng.range(-0.3, 0.3)) / n * Math.PI * 2);
      this.pieces = cut.flatMap((t0, i) => {
        const t1 = i < n - 1 ? cut[i + 1] : cut[0] + Math.PI * 2, r = rng.range(4, 7.5), tm = (t0 + t1) / 2;
        return [[[0, 0], [r, t0], [r, t1]], [[r, t0], [R, t0], [R, tm], [R, t1], [r, t1]]].map((pts, k) => ({
          pts: pts.map(([q, w]) => [q * Math.cos(w), q * Math.sin(w)]), k,
          vx: Math.cos(tm) * rng.range(-3, 7) * (k + 0.5), vz: rng.range(4, 26), vy: rng.range(-16, 10), spin: rng.range(-5, 5),
          cx: Math.cos(tm) * (k ? 10 : 3), cy: Math.sin(tm) * (k ? 10 : 3),
        }));
      });
    }
    if (t < 0.16) {
      const q = clamp(t / 0.13);
      for (const p of this.pieces) if (p.k) { const A = cam.project(...platePoint(f, a.x, a.y, 0, 0, 1.9)), B = cam.project(...platePoint(f, a.x, a.y, p.pts[1][0] * q, p.pts[1][1] * q, 0.6)); g.moveTo(A.x, A.y).lineTo(B.x, B.y).stroke({ width: 2.2, color: 0x2a2622, alpha: 0.85 }); }
      return;
    }
    const s = t - 0.16;
    for (const p of [...this.pieces].sort((m, n) => n.vy - m.vy)) {
      const c = platePoint(f, a.x, a.y, p.cx, p.cy, 0.8), G = 420, land = (p.vz + Math.sqrt(p.vz * p.vz + 2 * G * c[2])) / G, w = Math.min(s, land), flat = smooth(clamp(s / land)), slide = Math.max(0, 1 - Math.exp(-(s - land) * 9)) * (s > land ? 1 : 0);
      const px = c[0] + p.vx * w + p.vx * 0.12 * slide, py = c[1] + p.vy * w + p.vy * 0.1 * slide, pz = Math.max(0.3, c[2] + p.vz * w - G * w * w / 2), rot = p.spin * w * 0.6;
      const pts = [];
      for (const [qx, qy] of p.pts) {
        const lx = qx - p.cx, ly = qy - p.cy, rx = lx * Math.cos(rot) - ly * Math.sin(rot), ry = lx * Math.sin(rot) + ly * Math.cos(rot);
        const o = cam.project(px + rx, py + lerp(ry * 0.34, ry, flat), pz + lerp(ry * 0.94, 0.1 * ry, flat) * (1 - flat * 0.7) + 0.2);
        pts.push(o.x, o.y);
      }
      g.poly(pts).fill(p.k ? 0xe9e9e6 : 0xfafaf8).stroke({ width: 1.4, color: 0x9a968e, alpha: 0.8 });
      if (p.k) g.poly(pts).fill({ color: L.rim, alpha: 0.28 });
    }
  }

  destroy() { this.under.destroy({ children: true }); this.body.destroy({ children: true }); }
}

export class PlaceholderScene {
  constructor(id, cam) {
    this.id = id; this.cam = cam; this.look = LOOK[id] || LOOK.theatre;
    const L = this.look;
    this.backdrop = new Container(); this.table = new Container();
    const bg = new Sprite(gradient(L.bg)); bg.anchor.set(0.5); bg.width = 2700; bg.height = 1560; this.backdrop.addChild(bg);
    this.lamps = [];
    for (let i = 0; i < 6; i++) { const s = new Sprite(softDot()); s.anchor.set(0.5); s.blendMode = 'add'; s.tint = L.lamp; s.position.set((i - 2.5) * 420, -420 + (i % 2) * 90); s.scale.set(3 + (i % 3)); s.alpha = 0.35; this.backdrop.addChild(s); this.lamps.push(s); }
    const q = (x, y, z) => { const o = cam.project(x, y, z); return [o.x, o.y]; }, { minX: a, maxX: b, minY: c } = TABLE, g = new Graphics();
    g.poly([...q(a, c, 0), ...q(b, c, 0), ...q(b, c, -30), ...q(a, c, -30)]).fill(L.edge);
    g.poly(topShape(cam)).fill(L.table).stroke({ width: 9, color: L.edge, join: 'round' });
    this.table.addChild(g);
    this.underMask = new Graphics().poly(topShape(cam)).fill(0xffffff);
    this.table.addChild(this.underMask);
    this.chef = new Graphics(); this.chef.visible = false;

    this.board = {
      x: 0, y: -404, w: 1060, h: 214, textY: 0, subY: 62, shift: 30, view: new Container(),
      text: { family: BOARD_FONTS[id], size: 82, fill: '#2a1c10', maxWidth: 940 }, sub: { fill: '#5a4326' },
    };
    const p = new Graphics();
    p.roundRect(-530, -100, 1060, 214, 34).fill({ color: 0, alpha: 0.35 });
    p.roundRect(-530, -107, 1060, 214, 34).fill(0xf6ecd8).stroke({ width: 9, color: L.edge === 0xbdb9b0 ? 0x2ba6a4 : 0xb98b3c });
    this.board.view.addChild(p);
    this.timer = null;
  }

  createPlate(actor) { return new PlaceholderPlate(this, actor); }

  /* وضعية الصحن في هذه اللحظة، ومحيطه على الشاشة لالتقاط اللمس */
  frame(a, out) { return plateFrame({ flip: a.flip, lift: a.lift + a.hover * 1.1, leanX: a.leanX, leanY: a.leanY, wobble: a.wobble }, out); }
  outline(a, f, grow) { return outline(this.cam, a.x, a.y, f, grow); }

  update(S, dt, stage) {
    this.lamps.forEach((s, i) => { s.alpha = 0.33 + 0.05 * Math.sin(stage.time * (1.3 + i * 0.37) + i * 2); });
    this.updateChef(S, stage);
  }

  updateChef(S, stage) {
    if (this.chef.parent !== stage.chefLayer) stage.chefLayer.addChild(this.chef);
    const c = S.chef; this.chef.visible = !!c;
    if (c) this.drawChef(c, stage.view);
  }

  /* وجه مبسط يطل من الجانب: للتوقيت فقط */
  drawChef({ mood, side, t, dur }, view) {
    const g = this.chef, inn = smooth(clamp(t / 0.45)) * (1 - smooth(clamp((t - dur + 0.45) / 0.45))), k = 1.55;
    const look = ramp(t, 0.9, 1.4), M = { sad: [9, -9], angry: [-10, 9], disappointed: [6, -5], proud: [-2, 2] }[mood];
    g.clear(); g.scale.set(side * k, k); g.position.set(side * (view.hw + 190 - 330 * inn), 190); g.rotation = -side * (0.26 * inn) + (mood === 'disappointed' ? 0.07 * Math.sin(t * 5) : 0);
    g.roundRect(-150, 130, 330, 420, 60).fill(0xf2f0ec);
    g.ellipse(0, 0, 100, 128).fill(0xc98d62);
    g.circle(-62, -172, 52).circle(0, -198, 66).circle(62, -172, 52).roundRect(-88, -168, 176, 92, 12).fill(0xfbfaf7);
    const ex = (1 - look) * -11, ey = (1 - look) * 12, shut = mood === 'disappointed' && t > 0.8 && t < dur - 0.6;
    for (const s of [-1, 1]) {
      if (shut) g.moveTo(s * 40 - 17, -8).quadraticCurveTo(s * 40, 4, s * 40 + 17, -8).stroke({ width: 5, color: 0x3a2418 });
      else { g.ellipse(s * 40, -8, 18, 12).fill(0xffffff); g.circle(s * 40 + ex, -8 + ey * 0.5, 8).fill(0x2a1810); }
      const e = M[0] * look, i = M[1] * look;
      g.moveTo(s * 66, -40 + e * 0.6).lineTo(s * 16, -40 + i * 1.3).stroke({ width: 11, color: 0x33251d, cap: 'round' });
    }
    g.moveTo(-46, 62).quadraticCurveTo(0, 34, 46, 62).stroke({ width: 22, color: 0x4a4038, cap: 'round' });
    const m = mood === 'proud' ? 20 : mood === 'sad' ? -12 : -5;
    g.moveTo(-26, 86).quadraticCurveTo(0, 86 + m * look, 26, 86).stroke({ width: 5, color: 0x7a3d2c, cap: 'round' });
  }

  destroy() { this.chef.destroy(); this.backdrop.destroy({ children: true }); this.table.destroy({ children: true }); this.board.view.destroy({ children: true }); }
}
