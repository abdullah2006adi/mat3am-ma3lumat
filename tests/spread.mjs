/* يختبر ترتيب بطاقات الأجوبة على آلاف الصفوف العشوائية: node tests/spread.mjs */
import { spread } from '../game/src/core/spread.js';
import { createRng } from '../game/src/core/rng.js';

const rng = createRng('spread'), between = (a, b) => a + (b - a) * rng.next(), GAP = 12;
let failed = 0, tight = 0; const N = 20000, no = (what, d) => { if (failed++ < 5) console.log(`✗ ${what}: ${JSON.stringify(d)}`); };
for (let t = 0; t < N; t++) {
  const n = 1 + Math.floor(rng.next() * 5), lo = -944 + (rng.next() < 0.3 ? 330 : 0), hi = 944 - (rng.next() < 0.3 ? 330 : 0);
  const row = Array.from({ length: n }, () => ({ x: between(-800, 800), half: between(80, 220) })).sort((a, b) => a.x - b.x);
  const { x, fit } = spread(row, lo, hi, GAP), h = row.map(r => r.half * fit);
  if (fit < 1) tight++;
  for (let i = 1; i < n; i++) if (x[i] - x[i - 1] < h[i] + h[i - 1] + GAP - 1e-6) no('تراكب', { row, x });
  if (x[0] - h[0] < lo - 1e-6 || x[n - 1] + h[n - 1] > hi + 1e-6) no('خرجت عن حدودها', { row, x, lo, hi });
  /* ما لا يتراكب ولا يخرج لا يتحرك */
  if (fit === 1 && row.every((r, i) => r.x - r.half >= lo && r.x + r.half <= hi && (!i || r.x - row[i - 1].x >= r.half + row[i - 1].half + GAP + 1e-6)) && row.some((r, i) => Math.abs(r.x - x[i]) > 1e-6)) no('تحركت بلا حاجة', { row, x });
}
console.log(failed ? `✗ ترتيب البطاقات: ${failed} خطأ` : `✓ ترتيب البطاقات: ${N} صف، منها ${tight} ضاق فصغرت بطاقاته، 0 خطأ`);
process.exit(failed ? 1 : 0);
