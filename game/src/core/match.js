/* منطق اللعب والنقاط: خالص بلا رسم ولا صوت، ليُختبر وحده. */

import { slotsFor, MIN_PLATES, MAX_PLATES } from './layout.js';
import { planShuffle } from './shuffle.js';

/* ---------- آلة الحالات ---------- */
export const STATES = {
  loading: ['start', 'error'],
  start: ['sceneIn'],
  sceneIn: ['question', 'start'],
  question: ['look', 'start'],
  look: ['flip', 'start'],
  flip: ['shuffle', 'start'],
  shuffle: ['pick', 'start'],
  pick: ['correct', 'wrong', 'start'],
  correct: ['pick', 'praise', 'start'],
  wrong: ['pick', 'reveal', 'start'],
  praise: ['sceneIn', 'result', 'start'],
  reveal: ['sceneIn', 'result', 'start'],
  result: ['sceneIn', 'start'],
  error: [],
};

export class Machine {
  constructor(onChange) { this.state = 'loading'; this.onChange = onChange; }
  can(next) { return STATES[this.state].includes(next); }
  go(next) {
    if (!this.can(next)) throw new Error(`انتقال غير مسموح: ${this.state} ← ${next}`);
    const prev = this.state;
    this.state = next;
    if (this.onChange) this.onChange(next, prev);
  }
}

/* ---------- عدد الصحون الفعلي ----------
   النظام: يؤخذ من كل قائمة العدد المطلوب للمستوى، أو كل الموجود إن كان أقل. لا يتكرر جواب.
   الحد الأدنى: جواب صحيح واحد، وثلاثة صحون في المجموع. */
export function plateCounts(question, level) {
  const correct = Math.min(level.correct, question.correct.length);
  /* في «مخصص» العدد المطلوب هو عدد الصحون: ما نقص من الصحيحة يكمله غير الصحيح */
  const wrong = Math.min(level.plates ? level.plates - correct : level.wrong, question.wrong.length, MAX_PLATES - correct);
  return { correct, wrong, total: correct + wrong, playable: correct >= 1 && wrong >= 1 && correct + wrong >= MIN_PLATES };
}

export class Round {
  constructor({ question, level, scene, rng, attempts, fairness, shape }) {
    const c = plateCounts(question, level);
    if (!c.playable) throw new Error('أجوبة السؤال لا تكفي: ' + question.text);
    const mix = rng.shuffle([
      ...rng.shuffle(question.correct).slice(0, c.correct).map(text => ({ text, correct: true })),
      ...rng.shuffle(question.wrong).slice(0, c.wrong).map(text => ({ text, correct: false })),
    ]);
    this.question = question;
    this.level = level;
    this.scene = scene;
    /* الصحن رقم i يقف أول الأمر في الخانة رقم i */
    this.plates = mix.map((p, id) => ({ id, text: p.text, correct: p.correct, slot: id, state: 'hidden' }));
    this.need = c.correct;
    this.found = 0;
    this.attempts = attempts;
    this.mistakes = 0;
    this.log = [];
    this.shuffled = false;
    /* الخانات ومسار الخلط بحسب ما يُخلط: صحون أو أغطية. تُعاد إن لم يصل المشهد فلُعب السؤال في غيره */
    this.arrange = shape => {
      this.slots = slotsFor(c.total, shape);
      this.plan = planShuffle({ slots: this.slots, level, rng: rng.fork('shuffle'), fairness, shape, correct: this.plates.filter(p => p.correct).map(p => p.id) });
    };
    this.arrange(shape);
  }

  finishShuffle() {
    if (this.shuffled) return;
    this.shuffled = true;
    this.plan.slotOf.forEach((slot, plate) => { this.plates[plate].slot = slot; });
  }

  get over() { return this.found === this.need || this.mistakes === this.attempts; }
  get remaining() { return this.need - this.found; }

  /* يعيد ما حدث، أو null إن كان الضغط لا معنى له (قبل الخلط، أو على صحن انكشف، أو بعد النهاية) */
  pick(id) {
    const p = this.plates[id];
    if (!this.shuffled || this.over || !p || p.state !== 'hidden') return null;
    p.state = p.correct ? 'served' : 'broken';
    if (p.correct) this.found++; else this.mistakes++;
    this.log.push({ id, text: p.text, correct: p.correct });
    return {
      plate: p, correct: p.correct,
      points: p.correct ? 1 : 0,
      nth: p.correct ? this.found : this.mistakes,
      complete: this.found === this.need,
      failed: this.mistakes === this.attempts,
    };
  }

  /* الأجوبة الصحيحة التي لم يجدها اللاعب */
  missed() { return this.plates.filter(p => p.correct && p.state === 'hidden'); }
}

export class Match {
  /* steps: في الوضع المتدرج، دالة تعطي مستوى كل سؤال بحسب عددها. والمشاهد فيه بترتيبها دائماً، وإن ذُكر في السؤال مشهد */
  constructor({ questions, level, steps = null, levelId, rng, count, attempts, fairness, sceneOrder, shapes = {} }) {
    this.levelId = levelId;
    this.level = level;
    this.seed = rng.seed;
    const usable = questions.filter(q => plateCounts(q, level).playable);
    if (!usable.length) throw new Error('لا يوجد سؤال صالح للعب');
    const chosen = (usable.length > count ? rng.fork('questions').shuffle(usable) : usable).slice(0, count);

    /* المشهد المذكور في السؤال أولى، ثم توزع بقية المشاهد بترتيبها */
    const taken = new Set(chosen.map(q => q.scene).filter(s => sceneOrder.includes(s)));
    const free = sceneOrder.filter(s => !taken.has(s));
    let k = 0;
    const levels = steps?.(chosen.length);
    this.rounds = chosen.map((question, i) => {
      const scene = levels ? sceneOrder[i % sceneOrder.length] : sceneOrder.includes(question.scene) ? question.scene : free.length ? free[k++ % free.length] : sceneOrder[i % sceneOrder.length];
      return new Round({ question, level: levels ? levels[i] : level, scene, attempts, fairness, rng: rng.fork('round' + i), shape: shapes[scene] || 'plate' });
    });
    this.index = 0;
  }

  get round() { return this.rounds[this.index]; }
  get score() { return this.rounds.reduce((s, r) => s + r.found, 0); }
  get max() { return this.rounds.reduce((s, r) => s + r.need, 0); }
  get last() { return this.index === this.rounds.length - 1; }
  next() { if (!this.last) this.index++; return this.round; }

  /* ملخص للشاشة الأخيرة وللمنصة المضيفة */
  summary() {
    return {
      level: this.levelId, score: this.score, max: this.max, seed: this.seed,
      questions: this.rounds.map(r => ({
        text: r.question.text, scene: r.scene, found: r.found, need: r.need, mistakes: r.mistakes,
        correct: r.plates.filter(p => p.correct).map(p => ({ text: p.text, found: p.state === 'served' })),
        picked: r.log.map(l => ({ text: l.text, correct: l.correct })),
      })),
    };
  }
}
