/* يعرض ما يتيحه كل توزيع: عدد التبديلات السليمة لكل مستوى، وأنواعها، وزمن الحساب.
   node tests/explore-layouts.mjs [مسافات بين الصفين للتجربة مفصولة بفواصل] */
import { BODIES, slotsFor } from '../game/src/core/layout.js';
import { analyseLayout, hiddenFraction } from '../game/src/core/shuffle.js';

const gaps = process.argv[2] ? process.argv[2].split(',').map(Number) : [null];
for (const gap of gaps) for (const shape of ['plate', 'dome']) {
  if (gap) BODIES[shape].gap = gap;
  console.log('== gap', BODIES[shape].gap, shape, 'hidden at (0,27)', hiddenFraction(shape, 0, 27).toFixed(3));
  for (const n of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const slots = slotsFor(n, shape), t = performance.now();
    const a = analyseLayout(slots, { shape });
    const ms = performance.now() - t;
    const kind = s => (slots[s.i].row === slots[s.j].row ? slots[s.i].row[0] + Math.abs(slots[s.i].col - slots[s.j].col) : 'x');
    const c = {};
    for (const s of a.swaps) c[kind(s)] = (c[kind(s)] || 0) + 1;
    const within = d => a.swaps.filter(s => s.options.some(o => o.len <= 190 * d)).length;
    console.log(`n=${n} pairs ${n * (n - 1) / 2} valid ${a.swaps.length}`, JSON.stringify(c), `feints ${a.feints.length} | usable .80s ${within(.8)} .55s ${within(.55)} .38s ${within(.38)} | ${ms.toFixed(0)}ms`);
  }
}