/* يختبر خفض الجودة التلقائي، وتوفير بطارية الهاتف، على أجهزة مفترضة: node tests/pace.mjs */
import { Pace, Thrift } from '../game/src/core/pace.js';

/* cost: زمن رسم الإطار بالملّي ثانية في كل درجة، أو دالة في الزمن. hz: سقف الشاشة أو المتصفح.
   sync: الإطار المتأخر ينتظر دورة الشاشة التالية. stall: توقف عابر كل عشر ثوانٍ */
function run(cost, { hz = 60, sync = true, sec = 40, stall = 0 } = {}) {
  const p = new Pace(), log = [], unit = 1000 / hz; let t = 0, next = 3;
  while (t < sec) {
    const c = (typeof cost === 'function' ? cost(t) : cost)[p.grade];
    let ms = sync ? Math.max(1, Math.ceil(c / unit - 1e-6)) * unit : Math.max(unit, c);
    if (stall && t > next) { ms = stall; next += 10; }
    t += ms / 1000;
    const g = p.feed(ms / 1000); if (g !== null) log.push([+t.toFixed(1), g]);
  }
  return { grade: p.grade, log };
}

const slow = [50, 35, 14], cases = [
  ['جهاز سريع يبقى على الجودة الكاملة', run([5, 3, 2]), r => r.grade === 0 && !r.log.length],
  ['شاشة 120 هرتز', run([5, 3, 2], { hz: 120 }), r => r.grade === 0 && !r.log.length],
  ['توقف عابر أثناء التحميل لا يخفض الجودة', run([12, 8, 5], { stall: 900 }), r => r.grade === 0 && !r.log.length],
  ['أول ثانية ثقيلة ثم يخف', run(t => (t < 1 ? [60, 60, 60] : [12, 8, 5])), r => r.grade === 0 && !r.log.length],
  ['توقفات قصيرة متفرقة لا تخفض الجودة', run([12, 8, 5], { stall: 180 }), r => r.grade === 0 && !r.log.length],
  ['جهاز متوسط يكتفي بالدرجة الأولى', run([22, 15, 8]), r => r.grade === 1 && r.log.length === 1 && r.log[0][0] < 3.5],
  ['جهاز ضعيف ينزل إلى الأخف خلال ثانيتين', run(slow), r => r.grade === 2 && r.log.length === 1 && r.log[0][0] <= 2.1],
  ['ضعيف لا تنفعه الدرجة الأولى وتنفعه الثانية', run([30, 28, 14]), r => r.grade === 2 && r.log.at(-1)[0] < 5],
  ['بلا انتظار للشاشة', run([30, 28, 14], { sync: false }), r => r.grade === 2 && r.log.at(-1)[0] < 5],
  ['أضعف من أن تكفيه الدرجة الأخف: يبقى عليها', run([90, 70, 45]), r => r.grade === 2 && r.log.length === 1],
  ['سقف 30 من المتصفح: تعود الجودة كاملة وتثبت', run([5, 3, 2], { hz: 30 }), r => r.grade === 0 && r.log.length === 3 && r.log.at(-1)[0] < 7],
  ['سقف 30 ثم يثقل المشهد فعلاً', run(t => (t < 20 ? [5, 3, 2] : [60, 40, 20]), { hz: 30 }), r => r.grade === 2 && r.log.length === 4],
  ['المشهد خفيف ثم يثقل في منتصف اللعب', run(t => (t < 15 ? [12, 8, 5] : slow)), r => r.grade === 2 && r.log.length === 1 && r.log[0][0] < 18],
];
/* الموفّر: كم رسماً في الثانية بين لحظتين، وهل يُحفظ الزمن كله؟ calm: أساكن المشهد في اللحظة t؟ */
function draws(on, hz, calm, sec = 10) {
  const h = new Thrift(on), at = []; let sum = 0, t = 0;
  for (let i = 0; t < sec; i++) { const dt = 1 / hz + (i % 2 ? 1 : -1) * 0.0006; t += dt; const d = h.feed(dt, calm(t)); if (d) { at.push(t); sum += d; } }
  return { rate: (a, b) => at.filter(x => x > a && x <= b).length / (b - a), whole: Math.abs(sum + h.debt - t) < 1e-6 };
}
const move = () => false, rest = () => true, near = (a, b) => Math.abs(a - b) <= 1.5;
for (const [name, r, ok] of [
  ['الكمبيوتر لا يُمس', draws(false, 144, rest), r => near(r.rate(2, 10), 144)],
  ['جوال 60 هرتز أثناء الحركة', draws(true, 60, move), r => near(r.rate(0, 10), 60)],
  ['جوال 90 هرتز أثناء الحركة: كل إطاراته', draws(true, 90, move), r => near(r.rate(0, 10), 90)],
  ['جوال 100 هرتز أثناء الحركة: كل إطاراته', draws(true, 100, move), r => near(r.rate(0, 10), 100)],
  ['جوال 120 هرتز أثناء الحركة: 60', draws(true, 120, move), r => near(r.rate(0, 10), 60)],
  ['جوال 60 هرتز ساكن: 30', draws(true, 60, rest), r => near(r.rate(2, 10), 30)],
  ['جوال 120 هرتز ساكن: 30', draws(true, 120, rest), r => near(r.rate(2, 10), 30)],
  ['جوال يقف عند 30: كما هو', draws(true, 30, rest), r => near(r.rate(2, 10), 30)],
  ['تعود السرعة فوراً مع الحركة', draws(true, 60, t => t < 5), r => near(r.rate(2, 5), 30) && near(r.rate(5, 10), 60)],
]) cases.push([name, r, r => r.whole && ok(r)]);

const lean = new Pace(1); for (let t = 0; t < 10; t += 0.05) lean.feed(0.05);
cases.push(['جوال قليل الذاكرة يبدأ من الدرجة الأولى، ثم ينزل إن عجز', lean, r => r.start === 1 && r.grade === 2]);

let failed = 0;
for (const [name, r, ok] of cases) if (!ok(r)) { failed++; console.log(`✗ ${name}: ${JSON.stringify(r)}`); }
console.log(failed ? `✗ خفض الجودة: ${failed} من ${cases.length}` : `✓ خفض الجودة التلقائي: ${cases.length} جهازاً مفترضاً، 0 خطأ`);
process.exit(failed ? 1 : 0);
