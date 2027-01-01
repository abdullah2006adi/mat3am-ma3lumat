/* اختبار المنطق: ألف جولة آلية للمستوى المطلوب.
   الاستعمال: node tests/logic.mjs easy|medium|hard [عدد الجولات] [plate|dome]
   ولوضع «مخصص»: node tests/logic.mjs custom:10,5,fast,30   أي الصحون والصحيحة والسرعة والمدة */
import { readFileSync } from 'node:fs';
import { CUSTOM, LEVELS, FAIRNESS, ATTEMPTS, SCENE_ORDER, QUESTIONS_PER_GAME } from '../game/settings.js';
import { createRng } from '../game/src/core/rng.js';
import { Match, plateCounts } from '../game/src/core/match.js';
import { shuffleState, positionAt, hiddenFraction, beatTiming } from '../game/src/core/shuffle.js';
import { BODIES, TABLE, slotsFor } from '../game/src/core/layout.js';
import { customLevel } from '../game/src/core/modes.js';

const levelId = process.argv[2] || 'easy', target = +(process.argv[3] || 1000), shape = process.argv[4] || 'plate';
const [plates, correct, speed, shuffle] = levelId.startsWith('custom:') ? levelId.slice(7).split(',') : [];
const level = plates ? { ...customLevel(CUSTOM, { plates: +plates, correct: +correct, speed, shuffle: +shuffle }), name: levelId } : LEVELS[levelId];
const full = (a, n, w) => [...a, ...Array.from({ length: Math.max(0, n - a.length) }, (_, i) => `${w} ${i}`)];      /* أجوبة تكفي كل اختيار */
const base = JSON.parse(readFileSync(new URL('../game/questions.json', import.meta.url), 'utf8')).questions.map(q => ({ ...q, correct: full(q.correct, level.correct, 'صحيح'), wrong: full(q.wrong, level.wrong, 'خاطئ') }));
/* أسئلة ناقصة الأجوبة لاختبار تقليل الصحون */
const cut = (q, c, w) => ({ ...q, id: q.id + c + w, correct: q.correct.slice(0, c), wrong: q.wrong.slice(0, w) });
const short = [cut(base[0], 1, 2), cut(base[1], 2, 2), cut(base[2], 2, 3), cut(base[3], 3, 4), cut(base[4], 4, 5)];

let bad = 0;
const fail = (m, ctx) => { if (++bad <= 12) console.log('  ✗', m, ctx || ''); };
const R = BODIES[shape].r, R2 = 2 * R, FINE = 120;
const stat = { rounds: 0, swaps: 0, feints: 0, minGap: Infinity, maxHidden: 0, maxTogether: 0, retries: 0, moves: [], maxSpeed: 0, cross: 0, multi: 0 };
const t0 = performance.now();

for (let g = 0; stat.rounds < target; g++) {
  const reduced = g % 10 === 9, seed = `test-${levelId}-${g}`;
  const mk = () => new Match({ questions: reduced ? short : base, level, levelId, rng: createRng(seed), count: QUESTIONS_PER_GAME, attempts: ATTEMPTS, fairness: FAIRNESS, sceneOrder: SCENE_ORDER, shapes: Object.fromEntries(SCENE_ORDER.map(s => [s, shape])) });
  const m = mk(), again = mk();
  if (JSON.stringify(m.rounds.map(r => [r.plates, r.plan])) !== JSON.stringify(again.rounds.map(r => [r.plates, r.plan]))) fail('البذرة نفسها أعطت جولة مختلفة', seed);
  if (new Set(m.rounds.map(r => r.scene)).size !== 5) fail('تكرر مشهد', seed);
  let score = 0, max = 0;
  const mind = createRng(seed + '/player');

  for (const r of m.rounds) {
    stat.rounds++;
    const c = plateCounts(r.question, level), { slots, plan } = r, ctx = `${seed} «${r.question.text}»`;
    max += c.correct;
    if (r.plates.length !== c.total || r.plates.filter(p => p.correct).length !== c.correct) fail('عدد الصحون غير صحيح', ctx);
    if (!reduced && (c.correct !== level.correct || c.wrong !== level.wrong)) fail('العدد لا يطابق المستوى', ctx);
    if (new Set(r.plates.map(p => p.text)).size !== r.plates.length) fail('تكرر جواب', ctx);
    for (const p of r.plates) if ((p.correct ? r.question.correct : r.question.wrong).indexOf(p.text) < 0) fail('جواب في غير قائمته', ctx);
    const texts = r.plates.map(p => p.text);

    /* التوقيت */
    const { n } = beatTiming(level.shuffle, level.swap, FAIRNESS.gapBetweenSwaps), lastBeat = plan.beats[plan.beats.length - 1];
    if (plan.beats.length !== n) fail('عدد التبديلات', ctx);
    if (Math.abs(lastBeat.t + lastBeat.dur - level.shuffle) > 1e-6 && n > 1) fail('الخلط لا ينتهي في وقته', ctx);

    /* تتبّع مستقل: من أين انطلق كل صحن وإلى أين وصل */
    const where = slots.map((_, i) => i), moved = slots.map(() => 0);
    let prev = new Set();
    for (const b of plan.beats) {
      const real = b.moves.filter(x => !x.feint), pairs = new Set();
      stat.maxTogether = Math.max(stat.maxTogether, real.length / 2);
      if (real.length > 2) stat.multi++;
      if (real.length / 2 > level.together) fail('تبديلات أكثر من المسموح معاً', ctx);
      if (new Set(b.moves.map(x => x.plate)).size !== b.moves.length) fail('صحن يتحرك حركتين معاً', ctx);
      for (const mv of b.moves) {
        if (where[mv.plate] !== mv.from) fail('صحن انطلق من غير مكانه', ctx);
        const a = positionAt(mv, 0), z = positionAt(mv, 1);
        if (Math.hypot(a.x - slots[mv.from].x, a.y - slots[mv.from].y) > 1e-6) fail('قفزة عند البداية', ctx);
        if (Math.hypot(z.x - slots[mv.to].x, z.y - slots[mv.to].y) > 1e-6) fail('قفزة عند النهاية', ctx);
        if (mv.feint) stat.feints++;
        else { pairs.add(Math.min(mv.from, mv.to) + '-' + Math.max(mv.from, mv.to)); moved[mv.plate]++; if (slots[mv.from].row !== slots[mv.to].row) stat.cross += 0.5; }
      }
      for (const p of pairs) if (prev.has(p)) fail('تكرر التبديل نفسه مباشرة', ctx);
      prev = pairs; stat.swaps += real.length / 2;
      for (const mv of real) where[mv.plate] = mv.to;
      if (new Set(where).size !== slots.length) fail('صحنان في خانة واحدة', ctx);
    }
    if (!level.feints && stat.feints) fail('خداع في مستوى لا خداع فيه', ctx);
    r.plates.forEach(p => { if (p.correct && moved[p.id] < (plates ? plan.minMoves : FAIRNESS.minMovesForCorrect)) fail('صحن صحيح تحرك أقل من نصيبه', ctx); });
    if (plan.minMoves < FAIRNESS.minMovesForCorrect) stat.short = (stat.short || 0) + 1;
    if (where.some((s, p) => s !== plan.slotOf[p])) fail('الموضع النهائي لا يطابق التتبع', ctx);
    stat.retries = Math.max(stat.retries, plan.attempts); stat.moves.push(moved.reduce((a, b) => a + b, 0) / moved.length);

    /* المسار المعروض فعلاً: تصادم وحجب وحدود وقفزات */
    let before = null;                 /* أعلى سرعة يسمح بها الخلط 540: حد 400 ومعه 35% للتوزيعات الصغيرة. ما فوقها قفزة */
    const beat = plan.beats[0].dur + plan.gap;
    for (let i = 0; i <= n * FINE / 4; i++) {
      const time = Math.min(level.shuffle, i * beat / (FINE / 4));
      const s = shuffleState(plan, slots, time);
      for (let a = 0; a < s.length; a++) {
        if (s[a].x < TABLE.minX + R || s[a].x > TABLE.maxX - R || s[a].y < TABLE.minY + R || s[a].y > TABLE.maxY - R) fail('صحن خرج عن الطاولة', ctx);
        for (let b = a + 1; b < s.length; b++) {
          const dx = s[a].x - s[b].x, dy = s[a].y - s[b].y, d = Math.hypot(dx, dy);
          if (d < stat.minGap) stat.minGap = d;
          if (d < R2 + FAIRNESS.clearance * 0.75) fail('تصادم أو تلامس ' + d.toFixed(2), ctx + ' t=' + time.toFixed(3));
          if (Math.abs(dy) > 1) { const h = hiddenFraction(shape, dx, dy); if (h > stat.maxHidden) stat.maxHidden = h; if (h > FAIRNESS.maxHidden + 0.01) fail('حجب زائد ' + h.toFixed(2), ctx); }
        }
        if (before) { const v = Math.hypot(s[a].x - before[a][0], s[a].y - before[a][1]) / (beat / (FINE / 4)); if (v > stat.maxSpeed) stat.maxSpeed = v; if (v > 550) fail('قفزة في الحركة ' + v.toFixed(0), ctx); }
      }
      before = s.map(p => [p.x, p.y]);
    }

    /* لا اختيار قبل الخلط، ثم لعب عشوائي مع ضغط مكرر */
    if (r.pick(0)) fail('قُبل اختيار قبل نهاية الخلط', ctx);
    r.finishShuffle(); r.finishShuffle();
    r.plates.forEach((p, i) => { if (p.text !== texts[i] || p.slot !== where[i]) fail('جواب فارق صحنه بعد الخلط', ctx); });
    const skill = [0, 1, 0.5][stat.rounds % 3], hidden = () => r.plates.filter(p => p.state === 'hidden');
    let mistakes = 0, found = 0, guard = 0;
    while (!r.over && guard++ < 40) {
      const pool = hidden().filter(p => p.correct === mind.chance(skill));
      const p = mind.pick(pool.length ? pool : hidden()), e = r.pick(p.id);
      if (!e || e.correct !== p.correct) { fail('نتيجة الاختيار غير صحيحة', ctx); break; }
      if (e.correct) { found++; score++; } else mistakes++;
      if (r.pick(p.id)) fail('الصحن نفسه حُسب مرتين', ctx);
      if (r.found !== found || r.mistakes !== mistakes) fail('العدّ غير صحيح', ctx);
      if (e.failed !== (mistakes === ATTEMPTS) || e.complete !== (found === c.correct)) fail('شرط النهاية غير صحيح', ctx);
    }
    if (!(found === c.correct || mistakes === ATTEMPTS)) fail('انتهت الجولة قبل وقتها', ctx);
    if (hidden().length && r.pick(hidden()[0].id)) fail('قُبل اختيار بعد النهاية', ctx);
    if (r.missed().length !== c.correct - found) fail('الأجوبة الباقية غير صحيحة', ctx);
  }
  if (m.score !== score || m.max !== max) fail('المجموع غير صحيح', seed);
  if (!reduced && max !== level.correct * 5) fail('أعلى نتيجة غير صحيحة', seed);
}

/* كل عدد من الصحون من 3 إلى 10 له توزيع بلا تلامس */
for (let n = 3; n <= 10; n++) { const s = slotsFor(n, shape); for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (Math.hypot(s[a].x - s[b].x, s[a].y - s[b].y) < R2 + FAIRNESS.clearance) fail('توزيع متلامس ' + n); }

const avg = stat.moves.reduce((a, b) => a + b, 0) / stat.moves.length;
console.log(`${bad ? '✗' : '✓'} ${level.name} (${shape}): ${stat.rounds} جولة، ${stat.swaps} تبديلاً (${stat.cross} بين الصفين، ${stat.multi} لحظة فيها أكثر من تبديل)، ${stat.feints} خداعاً | أقل مسافة ${stat.minGap.toFixed(2)} سم (التلامس ${R2}) | أكبر حجب ${(stat.maxHidden * 100).toFixed(0)}% | أعلى سرعة ${stat.maxSpeed.toFixed(0)} سم/ث | متوسط حركات الصحن ${avg.toFixed(1)} | ${stat.short ? stat.short + ' جولة لم تتسع لحركتين لكل صحيح | ' : ''}${bad} خطأ | ${((performance.now() - t0) / 1000).toFixed(1)} ث`);
process.exit(bad ? 1 : 0);
