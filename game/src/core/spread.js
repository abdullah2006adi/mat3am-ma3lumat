/* يرتب صفاً من البطاقات بلا تراكب، بأقل إزاحة ممكنة عن مواضعها الأصلية: منطق خالص بلا رسم.
   row: ‏[{ x: المركز المطلوب، half: نصف العرض }] مرتبة من اليسار إلى اليمين. lo وhi: حدّا المكان المتاح.
   يعيد { x: المراكز الجديدة، fit: نسبة التصغير، وهي 1 ما دام المكان يتسع } */
export function spread(row, lo, hi, gap = 12) {
  const n = row.length;
  if (!n) return { x: [], fit: 1 };
  const need = row.reduce((s, r) => s + 2 * r.half, 0), fit = Math.min(1, (hi - lo - gap * (n - 1)) / need), off = [0];
  for (let i = 1; i < n; i++) off[i] = off[i - 1] + (row[i - 1].half + row[i].half) * fit + gap;
  /* المتلاصقات تتحرك مجموعةً واحدة إلى حيث يقل مجموع إزاحاتها */
  const groups = [];
  for (let i = 0; i < n; i++) {
    let g = { sum: row[i].x - off[i], n: 1 };
    while (groups.length && groups[groups.length - 1].sum / groups[groups.length - 1].n >= g.sum / g.n) { const p = groups.pop(); g = { sum: g.sum + p.sum, n: g.n + p.n }; }
    groups.push(g);
  }
  const first = lo + row[0].half * fit, last = hi - row[n - 1].half * fit - off[n - 1], x = [];
  for (const g of groups) {
    const u = Math.max(first, Math.min(last, g.sum / g.n));
    for (let k = 0; k < g.n; k++) x.push(u + off[x.length]);
  }
  return { x, fit };
}
