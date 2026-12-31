/* اللمس والفأرة ولوحة المفاتيح. الاستجابة عند أول ملامسة، لا بعد رفع الإصبع. */

import { TIMING } from '../../settings.js';

const SHOWING = new Set(['correct', 'wrong', 'praise', 'reveal']);

export class Input {
  constructor({ canvas, stage, state, machine, clock, audio }) {
    Object.assign(this, { canvas, stage, S: state, m: machine, clock, audio });
    this.resolve = null; this.focus = null; this.pickedAt = this.skipAt = -1e9; this.openAt = 0; this.enabled = true;
    canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; this.mouse = { clientX: e.clientX, clientY: e.clientY }; this.hover(this.at(e, false)); });
    canvas.addEventListener('pointerleave', () => { this.mouse = null; this.hover(null); });
    canvas.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      const touch = e.pointerType === 'touch';
      this.mouse = touch ? null : { clientX: e.clientX, clientY: e.clientY };      /* السبورة الذكية قد تضغط دون حركة قبلها */
      this.down(this.at(e, touch), touch);
    });
    canvas.addEventListener('pointerup', e => { if (e.pointerType === 'touch') this.hover(null); });
    canvas.addEventListener('pointercancel', () => this.hover(null));
    addEventListener('keydown', e => this.key(e));
  }

  at(e, touch) {
    if (!this.enabled || this.m.state !== 'pick' || this.clock.paused) return null;
    const r = this.canvas.getBoundingClientRect(), u = this.stage.toUnits(e.clientX - r.left, e.clientY - r.top);
    return this.stage.pick(u.x, u.y, touch);
  }

  hover(a, quiet = false) {
    if (a !== this.hot) { if (a && !this.touching && !quiet) this.audio.play('hover', { gain: 0.16, pan: a.x / 110 }); this.hot = a; }
    for (const p of this.S.plates) p.hoverTo = p === a ? 1 : 0;
    this.canvas.style.cursor = a ? 'pointer' : 'default';
  }

  down(a, touch) {
    if (!this.enabled || this.clock.paused) return;
    if (this.m.state === 'pick') {
      if (!a || this.clock.now < this.openAt) return;
      if (touch) { this.touching = true; this.hover(a); this.touching = false; }
      this.choose(a);
    } else this.skip();
  }

  /* ضغطة أثناء العرض تسرّعه */
  skip() { if (SHOWING.has(this.m.state) && performance.now() - this.pickedAt > 420) { this.clock.speed = TIMING.skipSpeed; this.skipAt = performance.now(); } }

  choose(a) {
    if (!this.resolve) return;
    const f = this.resolve; this.resolve = null; this.focus = null; this.pickedAt = performance.now();
    this.canvas.style.cursor = 'default';
    for (const p of this.S.plates) if (p !== a) p.hoverTo = 0;
    f(a.id);
  }

  /* الأسهم تنقل التحديد بين الصحون، ومسافة أو إدخال للاختيار */
  key(e) {
    if (!this.enabled || this.clock.paused || e.repeat && e.key === 'Enter') return;
    if (this.m.state === 'pick') {
      const open = this.S.plates.filter(p => p.visible && !p.broken && !p.card);
      if (!open.length) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (d) {
        e.preventDefault();
        const c = open.includes(this.focus) ? this.focus : null;
        if (!c) this.focus = open[0];
        else {
          let best = null, bs = Infinity;
          for (const p of open) { const dx = p.x - c.x, dy = p.y - c.y, along = dx * d[0] + dy * d[1], off = Math.abs(dx * d[1]) + Math.abs(dy * d[0]); if (along > 5 && along + off * 1.6 < bs) { bs = along + off * 1.6; best = p; } }
          if (best) this.focus = best;
        }
        this.hover(this.focus);
      } else if ((e.key === 'Enter' || e.key === ' ') && this.focus && open.includes(this.focus)) { e.preventDefault(); if (this.clock.now >= this.openAt) this.choose(this.focus); }
    } else if (e.key === 'Enter' || e.key === ' ') this.skip();
  }

  nextPlate(clock) {
    if (this.mouse) this.hover(this.at(this.mouse, false), true);      /* مؤشر واقف على صحن قبل أن يبدأ الاختيار: يضيئه دون انتظار حركته */
    /* من يضغط ضغطات متتالية لتسريع العرض قد تصيب آخرها صحناً وقد بدأ الاختيار، فتُهمل نصف ثانية */
    this.openAt = performance.now() - this.skipAt < 600 ? clock.now + 0.5 : 0;
    return clock.until(res => { this.resolve = res; });
  }
  reset() { this.resolve = null; this.focus = null; this.hot = null; this.canvas.style.cursor = 'default'; }
}
