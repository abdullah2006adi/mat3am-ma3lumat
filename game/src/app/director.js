/* المخرج: يسيّر الجولة خطوة خطوة. لا يرسم شيئاً، بل يغيّر أرقام الحالة، والجلد يرسمها. */

import { TIMING as T, ATTEMPTS } from '../../settings.js';
import { shuffleState } from '../core/shuffle.js';
import * as E from '../core/ease.js';
import { PlateActor } from './stage-state.js';
import { freeInk, makeInk, num } from './text.js';

const { clamp, lerp, ramp } = E;
/* صوت الطباخ: التنهيدة أخفت من الزفير والهمهمة، فتُرفع قليلاً لتُسمع من سماعة الجوال */
const VOICE = { sad: 0.85, angry: 0.5, disappointed: 0.8, proud: 0.5 };

export class Director {
  constructor({ clock, state, machine, skin, audio, input }) {
    Object.assign(this, { clock, S: state, m: machine, skin, audio, input });
  }

  /* يلعب المباراة كاملة ويعيد الملخص. يرمي Cancelled إن خرج اللاعب */
  async play(match) {
    this.match = match;
    const S = this.S;
    S.hud.count = match.rounds.length;
    S.hud.score = 0;
    for (;;) {
      await this.round(match, match.round);
      if (match.last) break;
      match.next();
    }
    /* تُخلى المنصة لشاشة النتيجة: اللوحة والعداد والبطاقات */
    await this.clock.tween(0.45, u => {
      S.board.show = Math.min(S.board.show, 1 - u); S.hud.show = Math.min(S.hud.show, 1 - u);
      for (const p of S.plates) if (p.card) p.card.fade = Math.max(p.card.fade || 0, u);
    }, E.inOutCubic);
    this.m.go('result');
    /* يطل الطباخ بتعبير يناسب النقاط، ويبقى حتى يغادر اللاعب الشاشة. وقد يكون حاضراً من آخر سؤال */
    const mood = this.verdict();
    if (!S.chef || S.chef.mood !== mood) S.chef = mood && { mood, side: 1, t: 0, stay: true };
    return match.summary();
  }

  /* تعبيره في شاشة النتيجة بحسب النقاط كلها، أو null إن لم يُصوَّر */
  verdict() { return this.skin.idleChef(this.match.score >= this.match.max * 0.4 ? 'proud' : 'sad'); }

  /* المقطع الذي يستقبل به سؤالاً أُجيب كاملاً. في السؤال الأخير يبقى لشاشة النتيجة إن كانت النقاط ترضيه */
  get cheer() { const v = this.match.last && this.verdict(); return v === 'proud_idle' ? v : 'proud'; }

  /* إسدال الستار. كل ثقيل بعده يجري خلفه: سحب الأسئلة، وتبديل المشهد، وتجهيز الصحون */
  async curtain() {
    const { S, audio } = this, from = S.veil;
    if (this.m.state !== 'sceneIn') this.m.go('sceneIn');
    if (from >= 1) return;
    audio.play('whoosh', { gain: 0.5 });
    await this.clock.tween(0.55, u => { S.veil = lerp(from, 1, u); S.board.show = Math.min(S.board.show, 1 - u); S.timer.show = Math.min(S.timer.show, 1 - u); }, E.inOutCubic);
  }

  async round(match, r) {
    const { clock, S, skin, audio, m } = this;
    await this.curtain();
    S.motionBlur = match.level.motionBlur;
    const scene = await clock.guard(skin.arrive(r.scene, r));
    skin.enter(scene, match);
    audio.ambience(scene.id);
    const inks = makeInk(r.plates.map(p => p.text), skin.inkStyle);
    freeInk(S.plates);
    S.scene = scene.id; S.idle = 0;
    S.plates = r.plates.map((p, i) => new PlateActor(p, r.slots[p.slot], inks[i]));
    S.hats = Array.from({ length: ATTEMPTS }, () => ({ drop: 0 }));
    S.chef = S.chefSoon = null; S.focus = 0; S.cam.shake = 0;
    Object.assign(S.board, { show: 0, text: r.question.text, sub: '', subShow: 0, subMove: null });
    Object.assign(S.timer, { show: 0, frac: 1, num: '', pulse: 0 });
    S.hud.index = match.index;
    /* تصل الصور كلها إلى ذاكرة الرسوم قبل رفع الستار، ومنها اللوحات التي لم تظهر بعد */
    for (const o of [S.board, S.timer, S.hud]) o.show = Math.max(o.show, 0.002);
    await clock.wait(0.1);

    await clock.tween(T.sceneIn, u => {
      S.veil = 1 - E.outCubic(clamp(u * 1.35));
      S.cam.zoom = lerp(1.1, 1, E.outCubic(u));
      S.cam.y = lerp(-26, 0, E.outCubic(u));
      S.hud.show = Math.max(S.hud.show, ramp(u, 0.55, 1));
    });

    m.go('question');
    audio.play('board', { gain: 0.6 });
    await clock.tween(0.6, u => { S.board.show = E.outBack(u, 1.1); });
    await clock.wait(T.readQuestion);

    m.go('look');
    audio.play('answers', { gain: 0.5 });
    clock.tween(T.answersIn, u => { for (const p of S.plates) p.inkAlpha = u; }, E.smooth).catch(() => {});
    await this.countdown(match.level.look);

    m.go('flip');
    await this.flipAll();
    await clock.wait(T.settle);

    m.go('shuffle');
    await this.shuffle(r);

    /* يُقبل الاختيار لحظة تتوقف الصحون، فلا تضيع ضغطة لاعب تتبّع صحنه. والدعوة إليه تظهر بعد سكون قصير */
    m.go('pick');
    this.ask(r, T.afterShuffle);
    let combo = 0;
    for (;;) {
      const id = await this.input.nextPlate(clock);
      const res = r.pick(id);
      if (!res) continue;
      const a = S.plates[id];
      a.hoverTo = 0;
      m.go(res.correct ? 'correct' : 'wrong');
      this.sub(0);
      if (res.correct) await this.correct(a, r, combo++ === 0);
      else await this.wrong(a, r, res);
      clock.speed = 1;
      if (res.complete) { m.go('praise'); await this.praise(); break; }
      if (res.failed) { m.go('reveal'); await this.reveal(r); break; }
      m.go('pick');
      this.ask(r);
    }
    clock.speed = 1;
  }

  /* السطر الصغير تحت السؤال: يظهر ويختفي بنعومة، وآخر طلب يغلب ما قبله */
  sub(to, delay = 0) {
    const b = this.S.board, from = b.subShow, mine = b.subMove = {}, d = 0.35;
    this.clock.tween(delay + d, (u, t) => { if (b.subMove === mine) b.subShow = lerp(from, to, E.outCubic(clamp((t - delay) / d))); }).catch(() => {});
  }

  ask(r, delay) {
    const S = this.S, n = r.remaining;
    S.board.sub = 'اختر الصحون الصحيحة · ' + (n === 1 ? 'بقي جواب واحد' : n === 2 ? 'بقي جوابان' : `بقي ${num(n)} أجوبة`);
    this.sub(1, delay);
  }

  async countdown(seconds) {
    const { clock, S, audio } = this, t = S.timer;
    let shown = null;
    clock.tween(0.4, u => { t.show = E.outBack(u, 1.2); }).catch(() => {});
    await clock.tween(seconds, (u, time) => {
      const left = seconds - time, n = Math.max(1, Math.ceil(left - 1e-6));
      t.frac = 1 - u;
      if (n !== shown) {
        shown = n; t.num = num(n);
        if (n <= 3) audio.play('tick', { gain: 0.5, rate: n === 1 ? 1.18 : 1 });
      }
      t.pulse = left <= 3 ? Math.exp(-(n - left) * 5) * E.outQuad(clamp((n - left) / 0.07)) : 0;
    });
    clock.tween(0.35, u => { t.show = 1 - u; t.pulse = 0; }, E.inCubic).catch(() => {});
  }

  /* موجة القلب: من يمين الشاشة إلى يسارها، والصف الخلفي يسبق قليلاً. وفي مشهد الأغطية ينزل على كل صحن غطاؤه */
  async flipAll() {
    const { clock, S, audio } = this, lid = this.skin.cover;
    const order = [...S.plates].sort((a, b) => (b.x - a.x) + (b.y - a.y) * 0.12);
    await Promise.all(order.map(async (p, i) => {
      await clock.wait(i * T.flipWave);
      audio.play(lid ? 'lid-up' : 'flip', { pan: this.pan(p), gain: lid ? 0.22 : 0.35 });
      await clock.tween(lid ? lid.down : T.flip, u => {
        /* قفزة سريعة، ثم سقوط يتسارع حتى يلامس الطاولة. وتوقيت الغطاء في مساره نفسه */
        p.flip = lid ? u : u < 0.5 ? E.push(u * 2) * 0.46 : 0.46 + 0.54 * E.inQuad((u - 0.5) * 2) ** 0.92;
        p.inkAlpha = 1;
      });
      p.flip = 1; p.inkAlpha = 0;
      audio.play(lid ? 'lid-down' : 'settle', { pan: this.pan(p), gain: lid ? 0.42 : 0.55 });
      await clock.tween(0.32, (u, t) => { p.wobble = E.ring(t, 9, 11) * (1 - u); });
      p.wobble = 0;
    }));
  }

  async shuffle(r) {
    const { clock, S, audio } = this, pos = [], prev = S.plates.map(p => [p.x, p.y]);
    let last = 0, beat = -1;
    const slide = audio.slide();
    try {
      await clock.tween(r.plan.duration, (u, t) => {
        shuffleState(r.plan, r.slots, t, pos.length ? pos : (pos.push(...r.slots.map(s => ({ x: s.x, y: s.y, move: null, u: 0 }))), pos));
        const dt = t - last;
        if (dt <= 0) return;                 /* إعادة رسم بلا زمن جديد: تبقى السرعة، وضبابية الحركة معها */
        let vmax = 0, px = 0;
        S.plates.forEach((p, i) => {
          p.x = pos[i].x; p.y = pos[i].y;
          p.vx = (p.x - prev[i][0]) / dt; p.vy = (p.y - prev[i][1]) / dt;
          prev[i][0] = p.x; prev[i][1] = p.y;
          const v = Math.hypot(p.vx, p.vy);
          if (v > vmax) { vmax = v; px = p.x; }
          p.leanX = lerp(p.leanX, clamp(p.vx / 420, -1, 1), clamp(dt * 18));
          p.leanY = lerp(p.leanY, clamp(p.vy / 420, -1, 1), clamp(dt * 18));
        });
        slide.set(vmax / 400, px / 70);
        /* رنين خفيف حين يستقر كل تبديل */
        const b = r.plan.beats.findIndex(k => t < k.t + k.dur), cur = b < 0 ? r.plan.beats.length : b;
        if (cur !== beat) {
          if (beat >= 0) for (const mv of r.plan.beats[beat].moves) if (!mv.feint) {
            const s = r.slots[mv.to];
            audio.play('clink', { pan: s.x / 75, gain: 0.16 + 0.05 * (mv.plate % 3) });
          }
          beat = cur;
        }
        last = t;
      });
    } finally { slide.stop(); }
    r.finishShuffle();
    S.plates.forEach((p, i) => {
      p.slot = r.slots[r.plates[i].slot];
      p.x = p.slot.x; p.y = p.slot.y; p.vx = p.vy = p.leanX = p.leanY = 0;
    });
  }

  pan(p) { return clamp(p.x / 75, -1, 1) * 0.7; }

  /* يرتفع الغطاء عن صحنه وينزل خلفه، فيقف الصحن بجوابه. glow: هل تظهر الهالة الذهبية */
  async uncover(p, glow = true) {
    const { clock, audio } = this, d = this.skin.cover.up;
    audio.play('lid-up', { pan: this.pan(p), gain: 0.42 });
    p.inkAlpha = 1;
    await clock.tween(d, u => { p.flip = 1 - u * u * (2 - u); if (glow) p.glow = ramp(u, 0.6, 1); });
    p.flip = 0;
    audio.play('lid-down', { pan: this.pan(p), gain: 0.16 });
  }

  async correct(p, r, first) {
    const { clock, S, audio } = this, total = first ? T.correctFull : T.correctShort, pan = this.pan(p), lid = this.skin.cover;
    /* يُقرأ الجواب من منتصف الانقلاب، فمدة ظهوره تشمل آخر الارتفاع */
    const up = first ? 0.42 : 0.34, show = Math.max(0.4, T.correctReveal - (first ? 0.15 : 0.4));
    /* الصف الخلفي أقرب إلى لوحة السؤال، فارتفاعه أقل. وما كان تحت غطاء يقف في مكانه */
    const high = lid ? 0 : p.y > 30 ? 4 : 9;
    p.soon = { food: true };
    if (lid) await this.uncover(p);
    else {
      audio.play('lift', { pan, gain: 0.5 });
      /* يرتفع وينقلب على ظهره في الهواء */
      await clock.tween(up, u => {
        p.lift = high * E.outCubic(u);
        p.flip = 1 - E.inOutCubic(clamp(u * 1.08));
        p.inkAlpha = 1;
        p.glow = ramp(u, 0.45, 1);
      });
    }
    audio.play('correct', { gain: 0.5 });
    await clock.tween(show, (u, t) => { if (!lid) p.lift = high + 0.35 * Math.sin(t * 3); });
    /* يفارق النص الصحن قبل أن يلمسه الطعام */
    p.card = { ok: true, rise: 0, settle: 0 };
    clock.tween(0.32, u => { p.card.rise = E.outCubic(u); }).catch(() => {});
    clock.tween(0.75, u => { p.card.settle = ramp(u, 0.2, 1); }).catch(() => {});
    await clock.tween(0.16, u => { p.inkAlpha = 1 - u; });
    p.inkAlpha = 0;
    /* ما بقي من المدة للصب. ومقطع الطعام يجري بزمنه الطبيعي تقريباً في المرة الأولى، وأسرع قليلاً بعدها */
    const move = first ? 0.32 : 0.26, show2 = first ? 0.38 : 0.2, fly = first ? 0.3 : 0.24, pour = Math.max(0.5, total - up - show - 0.16 - move - show2 - fly);
    const h = p.hero = { move: 0, pour: 0, present: 0, fly: 0, t: 0 }, film = this.skin.food, rate = (film?.pour ?? pour) / pour;
    await clock.tween(move, u => { h.move = u; S.focus = 0.5 * u; p.glow = 1 - u; });
    audio.play('settle', { gain: 0.14, rate: 1.12 });      /* الصحن على الحامل */
    clock.tween(pour + show2 + fly, (u, t) => { h.t = t * rate; }).catch(() => {});
    audio.play('pour', { gain: 0.6, rate: Math.min(1.35, rate), delay: (film?.sound ?? 0) / rate });
    for (const t of [film?.touch ?? []].flat()) audio.play('touch', { gain: 0.34, delay: t / rate });      /* قطع الطعام تنزل في الصحن */
    await clock.tween(pour, u => { h.pour = u; });
    if (!r.remaining && this.skin.hasChef('proud')) S.chefSoon = this.cheer;      /* آخر جواب: يجهّز الجلد مقطع الطباخ */
    await clock.tween(show2, u => { h.present = u; S.focus = 0.5 + 0.5 * u; }, E.inOutCubic);      /* تزداد ضبابية الخلفية وهو يُقدَّم */
    audio.play('whoosh', { gain: 0.35, rate: 1.4 });
    await clock.tween(fly, u => { h.fly = u; S.focus = 1 - u; }, E.inCubic);
    p.visible = false; p.hero = null; S.focus = 0;
    S.hud.score = this.match.score;
    audio.play('point', { gain: 0.5 });
    clock.tween(0.5, u => { S.hud.bump = Math.sin(Math.PI * u) * (1 - u * 0.3); }).catch(() => {});
  }

  async wrong(p, r, res) {
    const { clock, S, audio } = this, pan = this.pan(p), n = res.nth;
    /* نسخة الكسر تخالف أقرب صحن انكسر في صفه، فلا يتجاور كسران متشابهان */
    const near = S.plates.filter(q => q.broken && Math.abs(q.y - p.y) < 1).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    const variant = near ? 1 - near.broken.variant : (p.id + n) % 2;
    const mood = n >= 3 ? 'disappointed' : n === 2 ? 'angry' : 'sad';
    p.soon = { broken: variant }; S.chefSoon = mood;   /* ليجهّز الجلد مقطعي الكسر والطباخ */
    if (this.skin.cover) await this.uncover(p, false);
    else {
      audio.play('lift', { pan, gain: 0.4 });
      await clock.tween(0.42, u => { p.lift = 2.5 * Math.sin(Math.PI * u); p.flip = 1 - E.inOutCubic(u); p.inkAlpha = 1; });
      p.lift = 0;
    }
    await clock.wait(T.wrongReveal);
    p.card = { ok: false, rise: 0, settle: 0 };
    audio.play('wrong', { gain: 0.4 });
    await clock.tween(0.32, u => { p.card.rise = E.outCubic(u); p.inkAlpha = 1 - ramp(u, 0, 0.55); });
    p.inkAlpha = 0;
    /* صحن فارغ تماماً: الآن فقط ينكسر */
    const hat = S.hats[ATTEMPTS - n];
    p.broken = { variant, t: 0 };
    audio.play('crack', { pan, gain: 0.4 });
    const dur = this.skin.breakDuration;
    clock.tween(dur, (u, t) => { p.broken.t = t; }).catch(() => {});
    await clock.wait(this.skin.breakImpact);
    audio.play('break', { pan, gain: 0.55 });
    clock.tween(0.45, (u, t) => { S.cam.shake = (1 - u) ** 2; }).catch(() => {});
    if (hat) clock.tween(0.7, u => { hat.drop = u; }).catch(() => {});
    clock.tween(0.55, u => { p.card.settle = u; }).catch(() => {});
    await clock.wait(0.35);
    /* يدخل الطباخ من الجهة المقابلة للصحن المكسور */
    await this.chef(mood, p.x > 0 ? -1 : 1);
  }

  async chef(mood, side) {
    const { clock, S, audio } = this, dur = this.skin.chefDuration(mood);
    S.chef = { mood, side, t: 0, dur };
    /* صوته مع حركة صدره، ويتوقف معه إن أوقفت اللعبة */
    const cue = this.skin.chefCue(mood) ?? dur * 0.38;
    let said = false;
    await clock.tween(dur, (u, t) => {
      S.chef.t = t;
      if (!said && t >= cue) { said = true; audio.play(this.skin.chefVoice(mood), { pan: side * 0.6, gain: VOICE[mood] }); }
    });
    S.chef = S.chefSoon = null;
  }

  async praise() {
    const { clock, S, audio, skin } = this, mood = this.cheer;
    audio.play('complete', { gain: 0.5 });
    if (!skin.hasChef('proud')) return clock.wait(1.2);
    /* يدخل من اليمين مرة ومن اليسار مرة. وشاشة النتيجة مكانه فيها اليمين */
    if (mood === 'proud') return this.chef(mood, this.match.index % 2 && !this.match.last ? -1 : 1);
    S.chef = { mood, side: 1, t: 0, stay: true };
    const cue = skin.chefCue('proud') ?? 1;
    await clock.wait(cue);
    audio.play(skin.chefVoice('proud'), { pan: 0.6, gain: VOICE.proud });
    await clock.wait(2.3 - cue);
  }

  /* بعد الخطأ الثالث: تُكشف الأجوبة الباقية وتبقى ليتعلمها اللاعب */
  async reveal(r) {
    const { clock, S, audio } = this, left = r.missed().map(p => S.plates[p.id]);
    S.board.sub = left.length > 1 ? 'هذه الأجوبة الصحيحة الباقية' : 'هذا الجواب الصحيح الباقي';
    this.sub(1);
    await Promise.all(left.map(async (p, i) => {
      await clock.wait(i * 0.16);
      if (this.skin.cover) return this.uncover(p);
      audio.play('lift', { pan: this.pan(p), gain: 0.4 });
      await clock.tween(0.5, u => { p.lift = 5 * Math.sin(Math.PI * u) * (1 - u) + 1.5 * u; p.flip = 1 - E.inOutCubic(u); p.inkAlpha = 1; p.glow = ramp(u, 0.4, 1); });
    }));
    audio.play('answers', { gain: 0.5 });
    await clock.wait(T.revealRest);
  }
}
