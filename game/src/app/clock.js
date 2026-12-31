/* ساعة اللعبة: كل حركة تمر من هنا، فيمكن إيقافها وتسريعها وإلغاؤها وإعادتها في الاختبار خطوة خطوة. */

export class Cancelled extends Error { constructor() { super('cancelled'); this.name = 'Cancelled'; } }

export class Clock {
  constructor() {
    this.now = 0;
    this.speed = 1;
    this.paused = false;
    this.tasks = new Set();
    this.epoch = 0;
  }

  /* dt بالثواني من زمن الشاشة */
  tick(dt) {
    if (this.paused) return 0;
    const d = dt * this.speed;
    this.now += d;
    for (const t of [...this.tasks]) if (this.tasks.has(t)) t.step(d);
    return d;
  }

  /* fn(u, t): u من 0 إلى 1 بعد المنحنى، وt بالثواني */
  tween(dur, fn, ease = null) {
    return new Promise((resolve, reject) => {
      let t = 0;
      const task = {
        reject,
        step: d => {
          t = Math.min(dur, t + d);
          const u = dur > 0 ? t / dur : 1;
          fn(ease ? ease(u) : u, t);
          if (t >= dur) { this.tasks.delete(task); resolve(); }
        },
      };
      this.tasks.add(task);
      fn(ease ? ease(0) : 0, 0);
    });
  }

  wait(dur) { return this.tween(dur, () => {}); }

  /* وعد خارجي (كاختيار اللاعب) يُلغى مع بقية الحركات */
  until(start) {
    return new Promise((resolve, reject) => {
      const task = { reject, step: () => {} };
      this.tasks.add(task);
      start(v => { if (this.tasks.delete(task)) resolve(v); });
    });
  }

  /* وعد من خارج الساعة، كتحميل ملف: يُلغى مع بقية الحركات */
  guard(job) {
    return new Promise((resolve, reject) => {
      const task = { reject, step: () => {} }, end = f => v => { if (this.tasks.delete(task)) f(v); };
      this.tasks.add(task);
      job.then(end(resolve), end(reject));
    });
  }

  /* يلغي كل ما يجري. من ينتظر حركة يستقبل Cancelled */
  cancelAll() {
    const all = [...this.tasks];
    this.tasks.clear();
    this.epoch++;
    this.speed = 1;
    for (const t of all) t.reject(new Cancelled());
  }
}
