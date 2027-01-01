/* يختبر خفض الجودة التلقائي على أجهزة مفترضة: node tests/pace.mjs */
import { Pace } from '../game/src/core/pace.js';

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
/* جهاز رديء المواصفات يبدأ بدرجة أقل: يبقى عليها إن لحق، وينزل إن عجز، ولا يصعد فوقها */
const from = (start, fps) => { const p = new Pace(start); for (let t = 0; t < 12; t += 1 / fps) p.feed(1 / fps); return p.grade; };
for (const [name, r, want] of [['ضعيف المواصفات يلحق', from(1, 60), 1], ['ضعيف المواصفات يعجز', from(1, 20), 2], ['ضعيف جداً', from(2, 60), 2], ['سليم المواصفات', from(0, 60), 0]]) cases.push([name, r, x => x === want]);

let failed = 0;
for (const [name, r, ok] of cases) if (!ok(r)) { failed++; console.log(`✗ ${name}: ${JSON.stringify(r)}`); }
console.log(failed ? `✗ خفض الجودة: ${failed} من ${cases.length}` : `✓ خفض الجودة التلقائي: ${cases.length} جهازاً مفترضاً، 0 خطأ`);
process.exit(failed ? 1 : 0);
