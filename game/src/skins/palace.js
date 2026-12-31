/* القصر: يستلقي الصحن على ظهره وينزل عليه غطاء فضي، والذي يُخلط هو الغطاء.
   a.flip هنا لحظة الحركة u: صفر الصحن واقف والغطاء خلفه، وواحد الغطاء فوقه (app/lid.js). */

import { Container } from '../../vendor/pixi.min.mjs';
import { clamp, ramp, smooth } from '../core/ease.js';
import { BEHIND, LID, lidFrame, lidOutline, lidPlace, underLid } from '../app/lid.js';
import { LidMesh } from '../gfx/lid.js';
import { AWAY, between, blankFrame, FilmPlate, FilmScene, PoseBook, RIGHT, uniq } from './film.js';

const HIGH = 18, LOW = 8;                /* ارتفاع الغطاء (سم) الذي تحل عنده لقطات الهواء محل لقطاته على الطاولة، في الصف الأمامي والخلفي */
const COVER = { down: 1.1, up: 0.75 };   /* مدة نزول الغطاء على صحنه، ومدة ارتفاعه عنه (ث) */
const side = x => (x < 0 ? -1 : 1), far = y => y > 30;

/* ---------- لقطات الصحن وغطائه ---------- */
class LidBook extends PoseBook {
  frameOf(p) { return underLid({ u: p.flip }, blankFrame()); }

  index(P) {
    const of = kind => P.filter(p => p.kind === kind), xs = kind => uniq(of(kind).map(p => p.x)), us = kind => uniq(of(kind).map(p => p.flip));
    const line = (kind, y, u) => {
      const list = of(kind).filter(p => p.y === y && (u === undefined || p.flip === u)).sort((a, b) => a.x - b.x);
      return { y, xs: list.map(p => p.x), set: list };
    };
    this.rows = uniq(of('stand').map(p => p.y));
    this.sx = xs('stand');
    /* الصحن: واقفاً، ثم درجات استلقائه */
    this.steps = [0, ...us('mid')];
    this.plate = this.steps.map(u => this.rows.map(y => (u ? line('mid', y, u) : line('stand', y))));
    /* الغطاء: خلف صحنه، وفوقه، وعلى الطاولة بينهما، وفي الهواء */
    this.pair = this.rows.map(y => line('pair', y));
    this.over = this.rows.map(y => line('over', y));
    this.table = [...uniq(of('slide').map(p => p.y)).map(y => line('slide', y)), ...this.over].sort((a, b) => a.y - b.y);
    this.air = uniq(of('air').map(p => p.y)).map(y => line('air', y));
    /* ظلهما معاً أثناء الحركة */
    this.phases = [0, ...us('shade'), 1];
    this.dim = this.phases.map(u => (u === 0 ? this.pair : u === 1 ? this.over : this.rows.map(y => line('shade', y, u))));
  }

  /* اللقطتان المحيطتان بالموضع x في سطر واحد. السطر المصوَّر نصفه تُعكس لقطاته للجهة الأخرى */
  mix(out, { xs, set }, x, w) {
    const half = xs[0] >= 0, [i, j, t] = between(xs, half ? Math.abs(x) : x), m = half ? side(x) : 1;
    this.push(out, set[i], w * (1 - t), m);
    this.push(out, set[j], w * t, m);
  }

  at(y) { return y > (this.rows[0] + this.rows[1]) / 2 ? 1 : 0; }

  pick(x, y, u) {
    const out = [], [i, j, t] = between(this.steps, u), r = this.at(y);
    this.mix(out, this.plate[i][r], x, 1 - t);
    this.mix(out, this.plate[j][r], x, t);
    return this.level(out);
  }

  /* الغطاء على الطاولة عند (x, y): قرب الخانة تغلب لقطتها، فالساكن صورته حادة بلا مزج */
  rest(out, x, y, w) {
    const X = Math.abs(x), row = this.over[this.at(y)];
    let best = null, bd = Infinity;
    for (const p of row.set) { const d = Math.hypot(p.x - X, p.y - y); if (d < bd) { bd = d; best = p; } }
    const near = smooth(clamp(1 - bd / 5));
    this.push(out, best, w * near, side(x));
    if (near > 0.999) return;
    const [a, b, t] = between(this.table.map(l => l.y), y), k = w * (1 - near);
    this.mix(out, this.table[a], x, k * (1 - t));
    this.mix(out, this.table[b], x, k * t);
  }

  /* لقطات الغطاء. gone: كم غاب صحنه (قُدّم أو انكسر)، فتغيب صورته وظله عن الفضة */
  lids(x, y, u, gone) {
    const out = [];
    if (u >= 1) this.rest(out, x, y, 1);
    else {
      const [dx, dy, dz] = lidPlace(u, far(y)), k = smooth(clamp(dz / (far(y) ? LOW : HIGH))), r = this.at(y);
      if (u < 0.5) {
        this.mix(out, this.pair[r], x, (1 - k) * (1 - gone));
        if (gone > 0) this.rest(out, x + dx, y + dy, (1 - k) * gone);
      } else this.mix(out, this.over[r], x, 1 - k);
      this.mix(out, this.air[r], x + dx, k);
    }
    return this.level(out);
  }

  /* لقطات الظل على الطاولة. الغطاء الوحيد خلف خانته تُنقل لقطته من مركزه هو، فلها إزاحة (dx, dy) */
  shades(x, y, u, gone) {
    const out = [], r = this.at(y);
    if (u >= 1) this.rest(out, x, y, 1);
    else {
      const [i, j, t] = between(this.phases, u), alone = [];
      this.mix(out, this.dim[i][r], x, (1 - t) * (1 - gone));
      this.mix(out, this.dim[j][r], x, t * (1 - gone));
      if (gone > 0) this.rest(alone, x + BEHIND[0], y + BEHIND[1], gone);
      for (const o of alone) { o.dx = BEHIND[0]; o.dy = BEHIND[1]; out.push(o); }
    }
    return this.level(out);
  }
}

/* ---------- الصحن وغطاؤه ---------- */
class PalacePlate extends FilmPlate {
  constructor(scene, actor) {
    super(scene, actor, LID.r);
    this.dome = new LidMesh(scene.cam, { atlas: scene.atlas.lid0.tex, rim: scene.rimColor });
    this.lid = new Container();          /* طبقة مستقلة: مرة خلف صحنه، ومرة فوقه، ويبقى مكانه بعد أن يُقدَّم الصحن أو ينكسر */
    this.lid.addChild(this.dome);
    this.top = lidFrame({ u: 0 });
  }

  update(a, f, S, stage) {
    const { mesh, shade, dome, scene } = this, B = scene.book, h = a.hero, u = a.flip, vel = this.smear(a, S, stage), hit = scene.breakImpact;
    this.prepare(a);
    this.body.visible = a.visible;
    if (a.visible) {
      const now = this.now(a, f, stage);
      mesh.visible = now.fade > 0 && (!!h || u < 0.999);
      if (mesh.visible) this.drawPlate(a, S, now, this.shots(a, now.turn));
    } else { this.clip?.destroy(); this.clip = null; }
    const gone = !a.visible ? 1 : h ? smooth(clamp(h.move * 1.6)) : a.broken ? ramp(a.broken.t, hit - 1 / 30, hit + 0.1) : 0;

    const top = lidFrame({ u, far: far(a.y), lift: a.hover * 1.1, leanX: a.leanX, leanY: a.leanY, wobble: a.wobble }, this.top);
    dome.set(a.x, a.y, top, B.lids(a.x, a.y, u, gone), vel, this.gap);
    dome.u.uHover = a.hover;
    /* وهو في الهواء لا يتقاطعان على الشاشة، فعندها ينتقل من خلف صحنه إلى ما فوقه */
    this.lid.zIndex = u < 0.5 ? -Math.round((a.y + top.c[1]) * 100) : 1 - Math.round(a.y * 100);

    this.project(shade, B.shades(a.x, a.y, u, gone), 'under', (p, m, r) => [[p.x - m * (r.dx || 0), p.y - (r.dy || 0), 0], [m, 0, 0], AWAY], [[a.x, a.y, 0], RIGHT, AWAY], vel, a.hover > 0.002 ? 66 : 6);
    this.halo(a.x + top.c[0], a.y + top.c[1], a.hover);
  }

  destroy() { super.destroy(); this.lid.destroy({ children: true }); }
}

export class PalaceScene extends FilmScene {
  get cover() { return COVER; }
  makeBook(meta) { return new LidBook(meta, this.atlas); }
  createPlate(actor) { return new PalacePlate(this, actor); }
  frame(a, out) { return underLid({ u: a.flip, lift: a.lift }, out); }
  outline(a, f, grow) { return a.flip > 0.5 ? lidOutline(this.cam, a.x, a.y, lidFrame({ u: a.flip, far: far(a.y) }), grow) : super.outline(a, f, grow); }
}
