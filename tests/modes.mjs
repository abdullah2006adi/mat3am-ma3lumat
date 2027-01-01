/* الوضعان «متدرج» و«مخصص»: node tests/modes.mjs */
import { readFileSync } from 'node:fs';
import { ATTEMPTS, CUSTOM, FAIRNESS, GRADUAL, LEVELS, SCENE_ORDER } from '../game/settings.js';
import { createRng } from '../game/src/core/rng.js';
import { Match, plateCounts } from '../game/src/core/match.js';
import { customLevel, customPick, gradualSteps } from '../game/src/core/modes.js';

let bad = 0;
const t = (ok, what, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); };
const order = Object.keys(LEVELS), share = GRADUAL.share;
const tally = n => { const s = gradualSteps(n, share); return order.map(k => s.filter(x => x === k).length).join('/'); };

t(tally(10) === '4/4/2', 'عشرة أسئلة: 4 سهلة و4 متوسطة و2 صعبة', tally(10));
t(tally(5) === '2/2/1' && tally(20) === '8/8/4' && tally(1) === '1/0/0', 'خمسة، وعشرون، وواحد', [tally(5), tally(20), tally(1)]);
const off = [];
for (let n = 1; n <= 200; n++) {
  const s = gradualSteps(n, share), i = s.map(k => order.indexOf(k));
  if (s.length !== n || i.some((v, k) => k && v < i[k - 1]) || order.some(k => Math.abs(s.filter(x => x === k).length - n * share[k] / 100) >= 1)) off.push(n);
}
t(!off.length, 'من سؤال إلى مئتين: العدد تام، والترتيب من السهل إلى الصعب، والنصيب أقرب ما يمكن', off);

const base = JSON.parse(readFileSync(new URL('../game/questions.json', import.meta.url), 'utf8')).questions;
const many = Array.from({ length: 12 }, (_, i) => ({ ...base[i % base.length], id: 'q' + i, text: `سؤال ${i}`, scene: i === 3 ? 'palace' : undefined }));
const m = new Match({ questions: many, level: LEVELS.easy, steps: n => gradualSteps(n, share).map(k => LEVELS[k]), levelId: 'gradual', rng: createRng('modes'), count: many.length, attempts: ATTEMPTS, fairness: FAIRNESS, sceneOrder: SCENE_ORDER, shapes: { palace: 'dome' } });
t(m.rounds.every((r, i) => r.question === many[i]), 'كل الأسئلة بترتيبها في القائمة');
t(m.rounds.every((r, i) => r.scene === SCENE_ORDER[i % 5]), 'المشاهد بترتيبها ثم تعود من أولها، وإن ذُكر في السؤال مشهد', m.rounds.map(r => r.scene));
t(m.rounds.every((r, i) => r.plates.length === (i < 5 ? 6 : i < 10 ? 8 : 10) && r.plan.duration === r.level.shuffle), 'كل سؤال بصحون مستواه ومدته', m.rounds.map(r => r.plates.length));

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), good = { plates: 10, correct: 5, speed: 'fast', shuffle: 30 };
t(same(customPick(CUSTOM, good), good), 'الاختيار المحفوظ يعود كما هو');
t([null, 7, 'x', [], { plates: 7, correct: 0, speed: 'toString', shuffle: -1 }].every(v => same(customPick(CUSTOM, v), CUSTOM.first)), 'المحفوظ الفاسد يعود إلى الاختيار الأول');
t(CUSTOM.plates.every(p => CUSTOM.look[p] > 0 && CUSTOM.correct.every(c => { const l = customLevel(CUSTOM, { ...good, plates: p, correct: c }); return l.correct === c && l.correct + l.wrong === p && l.wrong >= 1; })), 'كل عدد من الصحون مع كل عدد من الصحيحة');
const one = plateCounts({ correct: ['أ'], wrong: ['ب', 'ج', 'د', 'ه', 'و', 'ز'] }, customLevel(CUSTOM, { ...good, plates: 6, correct: 5 }));
t(one.playable && one.total === 6, 'سؤال له جواب صحيح واحد يبقى بعدد الصحون المطلوب', one);
process.exit(bad ? 1 : 0);
