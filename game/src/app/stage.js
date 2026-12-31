/* المسرح: يركّب الطبقات فوق بعضها كل إطار من أرقام الحالة. لا يعرف قواعد اللعب.
   المشهد (scene) يأتي من الجلد: إما الأشكال المؤقتة وإما الطبقات المصوّرة، وبينهما الواجهة نفسها. */

import { BlurFilter, Container, Graphics, Rectangle, Sprite, Texture } from '../../vendor/pixi.min.mjs';
import { CORE, OVERSCAN } from './camera.js';
import { plateFrame, platePoint } from './pose.js';
import { clamp, lerp, outBack, outCubic, ramp, smooth } from '../core/ease.js';
import { Label, num } from './text.js';
import { softDot } from '../gfx/soft.js';
import { THEME } from './theme.js';
import { spread } from '../core/spread.js';

const inside = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    if ((pts[i + 1] > y) !== (pts[j + 1] > y) && x < (pts[j] - pts[i]) * (y - pts[i + 1]) / (pts[j + 1] - pts[i + 1]) + pts[i]) c = !c;
  }
  return c;
};

export class Stage {
  constructor({ renderer, camera, state }) {
    Object.assign(this, { renderer, cam: camera, S: state });
    this.view = { w: 1, h: 1, s: 1, hw: 960, hh: 540, safe: { l: 0, r: 0, t: 0, b: 0 }, res: 1 };
    const C = () => new Container({ eventMode: 'none' });
    this.root = C();
    this.world = C();
    this.far = C();                      /* كل ما يصيبه التضبيب عند التقديم */
    this.ground = C();                   /* ما لا يتحرك من المشهد: الخلفية والطاولة */
    this.backdrop = C(); this.table = C(); this.under = C(); this.halo = C(); this.bodies = C(); this.air = C();
    this.cards = C(); this.stand = C(); this.hero = C(); this.tag = C(); this.chefLayer = C(); this.boardLayer = C(); this.hud = C();
    this.front = C();                    /* الطبق الطائر إلى النقاط: يعبر أمام لوحة السؤال */
    this.veil = new Sprite(Texture.WHITE);
    this.veil.anchor.set(0.5); this.veil.tint = 0x050403;
    this.ground.addChild(this.backdrop, this.table);
    this.far.addChild(this.ground, this.under, this.halo, this.bodies, this.air);
    /* بطاقات الأجوبة تبقى مقروءة والخلفية مضببة. وبطاقة الطبق الذي يُصب عليه فوقه حتى يطير */
    this.world.addChild(this.far, this.cards, this.stand, this.hero, this.tag);
    this.root.addChild(this.world, this.chefLayer, this.boardLayer, this.hud, this.front, this.veil);
    this.blur = new BlurFilter({ strength: 0, quality: 3, resolution: 0.5, antialias: 'off' });
    this.views = new Map();
    this.scene = null;
    this.time = 0; this.quality = 0; this.frame = 0;
    this.buildHud();
  }

  /* درجة الأداء. الأخف: الخلفية والطاولة وأضواؤهما تُجمع في صورة واحدة تُحدَّث عشرين مرة في الثانية، والتضبيب أخشن، ولا ضبابية حركة */
  setQuality(q) {
    this.quality = q;
    this.blur.quality = q ? 2 : 3;
    this.cached = null;
  }

  cacheGround() {
    const on = this.quality === 2;
    if (this.cached !== on) {
      /* ما تراه الشاشة وحده، وحوله هامش لحركة الكاميرا */
      this.ground.boundsArea = on ? this.seen : null;
      this.ground.cacheAsTexture(on ? { resolution: Math.min(1, this.view.res), antialias: false } : false);
      this.cached = on; this.fresh = this.time;
    } else if (on && this.time - this.fresh > 0.045) { this.ground.updateCacheTexture(); this.fresh = this.time; }
  }

  /* ---------- المقاسات ---------- */
  resize(w, h, dpr, safe) {
    const s = Math.max(Math.min(w / CORE.w, h / CORE.h), w / OVERSCAN.w, h / OVERSCAN.h), v = this.view;
    v.w = w; v.h = h; v.s = s; v.hw = w / 2 / s; v.hh = h / 2 / s; v.res = Math.min(3, s * dpr); v.dpr = dpr;
    v.safe = { l: safe.l / s, r: safe.r / s, t: safe.t / s, b: safe.b / s };
    this.root.position.set(w / 2, h / 2);
    this.root.scale.set(s);
    this.veil.width = w / s + 4; this.veil.height = h / s + 4;
    this.seen = new Rectangle(-v.hw - EDGE, -v.hh - EDGE, (v.hw + EDGE) * 2, (v.hh + EDGE) * 2);
    this.far.filterArea = this.seen;      /* مساحة التضبيب معلنة: لو تُركت للحساب لأخطأ فيها حين تكون الأرض صورة واحدة */
    this.cached = null;
    if (this.scene) this.scene.resize?.(v);
  }

  toUnits(px, py) { return { x: (px - this.view.w / 2) / this.view.s, y: (py - this.view.h / 2) / this.view.s }; }

  /* ---------- المشهد ---------- */
  setScene(scene) {
    if (this.scene === scene) return;
    for (const l of [this.backdrop, this.table, this.air, this.stand, this.boardLayer]) l.removeChildren();
    if (this.scene?.underMask) this.scene.table.addChild(this.scene.underMask);      /* يعود إلى مشهده ليُمحى معه */
    this.scene = scene; this.cached = null;
    if (!scene) return;
    this.backdrop.addChild(scene.backdrop); this.table.addChild(scene.table);
    if (scene.air) this.air.addChild(scene.air);
    if (scene.stand) this.stand.addChild(scene.stand.view);
    this.under.mask = scene.underMask || null;
    if (scene.underMask) this.far.addChildAt(scene.underMask, 1);      /* خارج الطاولة: قد تكون هي صورة واحدة */
    if (scene.board.view) this.boardLayer.addChild(scene.board.view);
    for (const h of this.hats) h.destroy();
    this.hats = [];
    this.timerBody.removeChildren(); this.plaque?.removeFromParent(); this.plaque = null;
    this.boardLayer.addChild(this.qText, this.qSub);
    scene.resize?.(this.view);
  }

  /* ---------- الواجهة المركّبة ---------- */
  buildHud() {
    const T = THEME;
    this.qLabel = new Label({ family: T.board, weight: 700, size: 78, fill: '#2a1c10', maxWidth: 900, maxHeight: 190, maxLines: 3 });
    this.sLabel = new Label({ family: T.ui, weight: 600, size: 42, fill: '#5a4326', maxWidth: 940 });
    this.qText = new Sprite(); this.qSub = new Sprite();
    this.qText.anchor.set(0.5); this.qSub.anchor.set(0.5);

    this.timer = new Container();
    this.ring = new Graphics();
    this.timerGlow = new Sprite(softDot()); this.timerGlow.anchor.set(0.5); this.timerGlow.blendMode = 'add'; this.timerGlow.tint = 0xffb347;
    this.tLabel = new Label({ family: T.ui, weight: 700, size: 86, fill: '#fff6e0', shadow: 'rgba(0,0,0,.55)' });
    this.tText = new Sprite(); this.tText.anchor.set(0.5);
    this.timerBody = new Container();
    this.timer.addChild(this.timerGlow, this.timerBody, this.ring, this.tText);      /* الوهج خلف العداد، فلا يبهت الرقم مع النبضة */

    this.score = new Container();
    this.scoreBack = new Graphics();
    this.nLabel = new Label({ family: T.ui, weight: 700, size: 84, fill: ['#fff3c9', '#f0b94a'], shadow: 'rgba(0,0,0,.6)' });
    this.nText = new Sprite(); this.nText.anchor.set(0.5);
    this.iLabel = new Label({ family: T.ui, weight: 500, size: 34, fill: '#e9dcc3', shadow: 'rgba(0,0,0,.6)' });
    this.iText = new Sprite(); this.iText.anchor.set(0.5);
    this.scoreGlow = new Sprite(softDot()); this.scoreGlow.anchor.set(0.5); this.scoreGlow.blendMode = 'add'; this.scoreGlow.tint = 0xffc35a;
    this.hats = [];
    this.score.addChild(this.scoreBack, this.scoreGlow, this.nText, this.iText);
    this.hud.addChild(this.timer, this.score);
  }

  layoutHud() {
    const v = this.view, S = this.S, b = this.scene.board;
    const lift = Math.min(150, Math.max(0, v.hh - CORE.h / 2) * 0.55);
    b.y0 = b.y - lift;
    const left = -v.hw + v.safe.l, right = v.hw - v.safe.r, top = -v.hh + v.safe.t;
    this.timerPos = { x: Math.max(left + 300, -(b.w / 2 + 40 + 100 + Math.min(120, (v.hw - 960) * 0.4))), y: b.y0 + 6 };
    this.scorePos = { x: Math.min(right - 200, b.w / 2 + 40 + 180 + Math.min(120, (v.hw - 960) * 0.4)), y: Math.max(top + 130, b.y0) };
  }

  hat(i) {
    if (!this.hats[i]) {
      const h = this.scene.makeHat?.() || simpleHat();
      this.hats[i] = h; this.score.addChild(h);
    }
    return this.hats[i];
  }

  updateHud(dt) {
    const S = this.S, v = this.view, b = this.scene.board, res = v.res;
    this.layoutHud();
    /* اللوحة */
    const show = S.board.show, drop = (1 - show) * -(b.h + 130);
    if (this.qLabel.set(S.board.text, res, b.text)) { this.qText.texture = this.qLabel.texture; this.qText.scale.set(1); }
    if (S.board.sub && this.sLabel.set(S.board.sub, res, b.sub)) this.qSub.texture = this.sLabel.texture;
    if (b.view) { b.view.position.set(0, b.y0 + drop); b.view.visible = show > 0.001; }
    const up = smooth(S.board.subShow) * (b.shift ?? 30);
    this.qText.position.set(0, b.y0 + drop + (b.textY || 0) - up);
    this.qSub.position.set(0, b.y0 + drop + (b.subY ?? 62));
    this.qText.visible = this.qSub.visible = show > 0.001;
    const squeeze = (b.inner ?? b.h * 0.86) - 60, need = this.qLabel.lines * this.qLabel.size * 1.42;
    this.qText.scale.set(lerp(1, Math.min(1, squeeze / need), smooth(S.board.subShow)));
    this.qSub.alpha = S.board.subShow * clamp(show * 2 - 1);

    /* العداد */
    const t = S.timer, tp = this.timerPos, k = 1 + 0.09 * t.pulse;
    this.timer.visible = t.show > 0.001;
    if (this.timer.visible) {
      this.timer.position.set(tp.x, tp.y); this.timer.scale.set(Math.max(0.001, t.show) * k); this.timer.alpha = clamp(t.show * 1.5);
      const body = this.scene.timer;
      if (body?.view && body.view.parent !== this.timerBody) { this.timerBody.removeChildren(); this.timerBody.addChild(body.view); }
      const R = body?.r || 78, W = body?.width || 13, hot = clamp(1 - t.frac * 2.2), g = this.ring;
      const mix = (a, c) => Math.round(lerp(a, c, hot)), color = (mix(255, 255) << 16) | (mix(206, 112) << 8) | mix(120, 60);
      g.clear();
      if (!body?.view) g.circle(0, 0, R + 20).fill({ color: 0x120d08, alpha: 0.72 });
      g.circle(0, 0, R).stroke({ width: W, color: 0xffffff, alpha: 0.1 });
      const a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * t.frac;
      if (t.frac > 0.002) {
        g.moveTo(Math.cos(a0) * R, Math.sin(a0) * R).arc(0, 0, R, a0, a1).stroke({ width: W * (1.9 + 0.8 * t.pulse), color, alpha: 0.2 + 0.25 * t.pulse, cap: 'round' });
        g.moveTo(Math.cos(a0) * R, Math.sin(a0) * R).arc(0, 0, R, a0, a1).stroke({ width: W, color, cap: 'round' });
        g.moveTo(Math.cos(a0) * R, Math.sin(a0) * R).arc(0, 0, R, a0, a1).stroke({ width: W * 0.35, color: 0xfffbe8, alpha: 0.85, cap: 'round' });
      }
      this.timerGlow.tint = color; this.timerGlow.scale.set(R * 6.4 / 128); this.timerGlow.alpha = 0.12 + 0.68 * t.pulse;
      if (this.tLabel.set(t.num, res)) this.tText.texture = this.tLabel.texture;
    }

    /* النقاط والمحاولات */
    const h = S.hud, sp = this.scorePos, at = { n: -46, size: 84, hats: 25, info: 74, infoSize: 34, ...this.scene.score };
    this.score.visible = h.show > 0.001;
    if (this.score.visible) {
      this.score.position.set(sp.x, sp.y); this.score.alpha = h.show;
      if (this.nLabel.set(num(h.score), res, { size: at.size })) this.nText.texture = this.nLabel.texture;
      if (this.iLabel.set(`سؤال ${num(h.index + 1)} من ${num(h.count)}`, res, { size: at.infoSize })) this.iText.texture = this.iLabel.texture;
      const plaque = this.scene.scorePlaque;
      if (plaque && plaque.parent !== this.score) { this.score.addChildAt(plaque, 0); this.plaque = plaque; }
      this.scoreBack.clear();
      if (!plaque) this.scoreBack.roundRect(-170, -106, 340, 212, 34).fill({ color: 0x120d08, alpha: 0.62 }).stroke({ width: 2.5, color: 0xd9a94a, alpha: 0.55 });
      this.nText.position.set(0, at.n); this.nText.scale.set(1 + 0.32 * h.bump);
      this.scoreGlow.position.set(0, at.n); this.scoreGlow.scale.set(260 / 128 * (0.6 + h.bump)); this.scoreGlow.alpha = h.bump * 0.9;
      this.iText.position.set(0, at.info);
      S.hats.forEach((hat, i) => {
        const o = this.hat(i), d = hat.drop, x = (i - (S.hats.length - 1) / 2) * -84;
        /* تنخلع القبعة ثم تسقط وهي تدور */
        o.position.set(x + d * 26, at.hats - 40 * Math.sin(Math.PI * clamp(d * 1.6)) * (d < 0.63 ? 1 : 0) + 420 * d * d);
        o.rotation = d * 1.7; o.alpha = 1 - ramp(d, 0.45, 1); o.visible = d < 1;
      });
      this.hats.forEach((o, i) => { if (i >= S.hats.length) o.visible = false; });
    }
  }

  /* نقطة وصول الطبق إلى عداد النقاط، بإحداثيات العالم */
  get scoreTarget() { return { x: this.scorePos?.x ?? 700, y: (this.scorePos?.y ?? -400) - 52 }; }

  /* ---------- الصحون ---------- */
  syncPlates() {
    const S = this.S;
    for (const [a, w] of this.views) if (!S.plates.includes(a)) { w.view.destroy(); w.glow.destroy(); w.card?.destroy({ children: true }); this.views.delete(a); }
    for (const a of S.plates) if (!this.views.has(a)) {
      const view = this.scene.createPlate(a);
      const glow = new Sprite(softDot()); glow.anchor.set(0.5); glow.blendMode = 'add'; glow.tint = (this.scene.halo || HALO).tint; glow.visible = false;
      this.halo.addChild(glow);
      if (view.under) this.under.addChild(view.under);
      this.bodies.addChild(view.body);
      if (view.lid) this.bodies.addChild(view.lid);
      this.views.set(a, { view, glow, frame: plateFrame(a), card: null, layer: this.bodies });
    }
  }

  updatePlates(dt) {
    const S = this.S, cam = this.cam, o = {}, p3 = [0, 0, 0];
    this.serving = S.plates.find(p => p.hero) || null;
    this.guest = this.scene.chefEdge?.(S, this) ?? null;      /* حد الطباخ الداخلي على الشاشة، وجهته */
    for (const [a, w] of this.views) {
      a.hover += (a.hoverTo - a.hover) * clamp(dt * 22);
      const f = this.scene.frame(a, w.frame);
      w.depthY = a.y;
      const layer = !a.hero ? this.bodies : a.hero.fly > 0.3 ? this.front : this.hero;      /* تيار الصلصة ينزل من خلف اللوحة، ثم يطير الطبق أمامها */
      if (w.layer !== layer) { layer.addChild(w.view.body); w.layer = layer; }
      w.view.update(a, f, S, this);
      w.view.body.zIndex = a.hero ? 1e6 : -Math.round(a.y * 100);
      /* الهالة */
      const g = w.glow, on = a.glow > 0.002 && a.visible;
      g.visible = on;
      if (on) {
        cam.project(...platePoint(f, a.x, a.y, 0, 0, 0, p3), o);
        const H = this.scene.halo || HALO;
        g.position.set(o.x, o.y); g.scale.set(o.scale * 13 * H.size / 128);
        g.alpha = a.glow * H.gain * (1 + 0.16 * Math.sin(this.time * 3.1 + a.id)) * (a.hero ? 1 - ramp(a.hero.move, 0, 0.35) : 1);      /* لا تبقى على الطاولة بعد أن يفارقها صحنها */
      }
      this.updateCard(a, w, f, dt);
    }
    this.arrangeCards(dt);
    this.bodies.sortableChildren = true; this.bodies.sortDirty = true;
  }

  updateCard(a, w, f, dt) {
    const c = a.card;
    if (!c) { if (w.card) { w.card.destroy({ children: true }); w.card = null; } return; }
    const res = this.view.res, cam = this.cam;
    if (!w.card || w.card.ok !== c.ok || Math.abs(w.card.res - res) > 0.02) { w.card?.destroy({ children: true }); w.card = makeCard(a.ink.text, c.ok, res); this.cards.addChild(w.card); }
    const layer = a.hero && a.hero.fly === 0 ? this.tag : this.cards;
    if (w.card.parent !== layer) layer.addChild(w.card);
    const from = cam.project(...platePoint(f, a.x, a.y, 0, 0, 1.9)), top = cam.project(...platePoint(f, a.x, a.y, 0, 13, 0));
    if (!a.hero && a.visible && !a.broken) { c.sx = from.x; c.sy = from.y; c.ty = top.y - 52; }
    const home = cam.project(a.x, a.y, 0), hy = home.y - 13.2 * home.scale, r = c.rise, s = smooth(c.settle || 0);
    /* بطاقة الصف الأمامي تقف تحت مكان بطاقة الصف الخلفي في عمودها */
    const back = a.y < 30 ? cam.project(a.x, a.slot.gap, 0) : null, limit = back ? back.y - 13.2 * back.scale + w.card.h * 0.94 + 8 : -1e4;
    const y0 = lerp(c.sy, Math.max(c.ty, Math.min(limit, c.sy)), r), y = lerp(y0, hy, s), k = lerp(0.62, 1, outBack(clamp(r), 1.6)) * lerp(1, SETTLED, s);
    /* لا تختفي البطاقة خلف لوحة السؤال */
    const b = this.scene.board, roof = Math.abs(c.sx) < b.w / 2 + w.card.w / 2 ? (b.y0 ?? b.y) + b.h / 2 + w.card.h * k / 2 + 10 : -this.view.hh + 60;
    /* الطبق في المقدمة: تتنحى بطاقته إلى جانبه المقابل للإبريق كي تُقرأ أثناء الصب، وتخفت سائر البطاقات */
    w.aside = near(w.aside || 0, a.hero && a.hero.fly < 0.4 ? 1 : 0, dt * 11); w.dim = near(w.dim || 0, this.serving && !a.hero ? 1 : 0, dt * 9);
    const x = lerp(c.sx, (a.x > 0 ? 1 : -1) * Math.max(Math.abs(c.sx), 335 + w.card.w / 2 * k), smooth(w.aside));
    w.spot = { x, y: Math.max(y, lerp(-1e4, roof, clamp(r * 1.2))), k };
    w.card.alpha = clamp(r * 2.4) * lerp(1, c.ok ? 1 : 0.82, s) * (1 - (c.fade || 0)) * (1 - 0.72 * w.dim) * (S_hidden(this.S) ? 0 : 1);
    w.card.zIndex = -a.y;
  }

  /* بطاقات الصف الواحد تتزحزح بأقل مقدار كي لا تتراكب، ولا يغطيها الطباخ حين يدخل */
  arrangeCards(dt) {
    const all = [...this.views].filter(([a, w]) => a.card && w.card), g = this.guest, edge = this.view.hw - 16;
    const lo = g?.side < 0 ? Math.max(-edge, 14 - g.x) : -edge, hi = g?.side > 0 ? Math.min(edge, g.x - 14) : edge;
    for (const [, w] of all) { w.to = 0; w.fitTo = 1; }
    for (const front of [true, false]) {
      const row = all.filter(([a, w]) => a.y < 30 === front && a.card.settle > 0 && w.aside < 0.5).sort(([a], [b]) => a.card.sx - b.card.sx);
      const { x, fit } = spread(row.map(([a, w]) => ({ x: a.card.sx, half: w.card.w / 2 * SETTLED })), lo, hi);
      row.forEach(([a, w], i) => { w.to = x[i] - a.card.sx; w.fitTo = fit; });
    }
    for (const [, w] of all) {
      w.dodge = near(w.dodge || 0, w.to, dt * 10); w.fit = near(w.fit || 1, w.fitTo, dt * 10);
      const k = w.spot.k * w.fit, lim = edge - w.card.w / 2 * k;
      w.card.position.set(clamp(w.spot.x + w.dodge, -lim, lim), w.spot.y); w.card.scale.set(k);
    }
  }

  /* أي صحن تحت الإصبع؟ الأقرب إلى الإصبع يغلب */
  pick(ux, uy, touch) {
    const S = this.S, x = ux - this.world.x, y = uy - this.world.y;
    let best = null, bd = Infinity;
    for (const [a, w] of this.views) {
      if (!a.visible || a.broken || a.hero || a.card) continue;
      const pts = this.scene.outline(a, w.frame, touch ? 1.16 : 1.03);
      if (!inside(pts, x, y)) continue;
      let cx = 0, cy = 0;
      for (let i = 0; i < pts.length; i += 2) { cx += pts[i]; cy += pts[i + 1]; }
      const d = Math.hypot((cx * 2 / pts.length - x), (cy * 2 / pts.length - y) * 2.2);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  /* ---------- الإطار ---------- */
  update(dt) {
    const S = this.S;
    this.time += dt; S.time = this.time; this.dt = dt; this.frame++; this.manual = !!globalThis.__game?.manual;
    if (!this.scene) return;
    this.syncPlates();
    /* في شاشة البداية تقترب الكاميرا وتبتعد ببطء */
    const c = S.cam, sh = c.shake * 9, t = this.time, x = c.x + S.idle * 18 * Math.sin(t * 0.17), y = c.y - S.idle * 6 * Math.cos(t * 0.21);
    this.world.scale.set(c.zoom * (1 + S.idle * (0.05 + 0.024 * Math.sin(t * 0.24))));
    this.world.position.set(x + sh * Math.sin(t * 71), y + sh * Math.cos(t * 83) * 0.7);
    this.front.scale.copyFrom(this.world.scale); this.front.position.copyFrom(this.world.position);
    /* منظور طفيف: الخلفية تتحرك أقل من الطاولة */
    this.backdrop.position.set(Math.sin(t * 0.21) * 5 - x * 0.4, Math.sin(t * 0.17 + 1) * 3 - y * 0.35);
    this.updatePlates(dt);
    this.scene.update(S, dt, this);
    this.cacheGround();
    this.updateHud(dt);
    if (S.focus > 0.004) { this.blur.strength = 9 * S.focus * this.view.s * 1.6; this.blur.resolution = [0.5, 0.4, 0.3][this.quality]; if (!this.far.filters?.length) this.far.filters = [this.blur]; }
    else if (this.far.filters?.length) this.far.filters = [];
    this.veil.alpha = S.veil; this.veil.visible = S.veil > 0.001;
  }
}

const S_hidden = S => S.hideInk;
const EDGE = 60;                        /* أبعد ما تتحرك إليه الكاميرا عن الوسط (دخول المشهد 26) والخلفية معها */
/* الهالة الذهبية حول الصحن: لونها، وشدتها، وقطرها بأنصاف أقطار الصحن */
const HALO = { tint: 0xffb84d, gain: 0.62, size: 4.4 };
const SETTLED = 0.86;                   /* حجم البطاقة بعد أن تستقر في صفها */
const near = (v, to, k) => v + (to - v) * clamp(k);

/* ---------- بطاقة الجواب ---------- */
export function makeCard(text, ok, res) {
  const c = new Container(), L = new Label({ family: THEME.plate, weight: 700, size: 46, fill: '#24180c', maxWidth: 420, maxLines: 2, lineHeight: 1.25 });
  L.set(text, res);
  const t = new Sprite(L.texture), h = Math.max(78, L.h * 0.82), r = 25, w = L.w + r * 2 + 40, g = new Graphics();
  const edge = ok ? 0xc8923a : 0xb4553f;
  g.roundRect(-w / 2 + 3, -h / 2 + 8, w - 2, h, 24).fill({ color: 0x000000, alpha: 0.28 });
  g.roundRect(-w / 2, -h / 2, w, h, 24).fill({ color: ok ? 0xfffaf0 : 0xfbf1ec }).stroke({ width: 3, color: edge, alpha: 0.9 });
  const mx = w / 2 - r - 14;
  g.circle(mx, 0, r).fill({ color: ok ? 0x2f8f57 : 0xb8402f });
  if (ok) g.moveTo(mx - 11, 1).lineTo(mx - 3, 9).lineTo(mx + 12, -9).stroke({ width: 5.5, color: 0xffffff, cap: 'round', join: 'round' });
  else g.moveTo(mx - 9, -9).lineTo(mx + 9, 9).moveTo(mx + 9, -9).lineTo(mx - 9, 9).stroke({ width: 5.5, color: 0xffffff, cap: 'round' });
  t.anchor.set(0.5); t.position.set(-r - 6, 0);
  c.addChild(g, t);
  c.w = w; c.h = h; c.ok = ok; c.res = res;
  c.on('destroyed', () => { if (L.texture !== Texture.EMPTY) L.texture.destroy(true); });
  return c;
}

function simpleHat() {
  const g = new Graphics();
  g.circle(-15, -10, 14).circle(0, -16, 17).circle(15, -10, 14).fill(0xfdfaf3).roundRect(-20, -6, 40, 24, 5).fill(0xf1eadc).stroke({ width: 1.5, color: 0xb9ad97, alpha: 0.5 });
  return g;
}
