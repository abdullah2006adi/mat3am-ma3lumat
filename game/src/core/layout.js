/* توزيع الصحون على الطاولة.
   الإحداثيات بالسنتيمتر: x يمين الشاشة، y بعيداً عن اللاعب (الصفر عند مركز الصف الأمامي)، z إلى أعلى.
   هذه الأرقام هي نفسها التي يصوّر بها Unreal. من غيّرها فعليه إعادة التصوير. */

export const TABLE = {
  plateRadius: 13,        /* نصف قطر الصحن */
  rowGap: 60,             /* المسافة بين مركزي الصفين */
  minX: -75, maxX: 75,    /* حدود سطح الطاولة */
  minY: -19, maxY: 129,
  edge: 1.2,              /* أقل بعد لحافة الصحن عن حافة الطاولة */
};

/* مواضع الأعمدة لكل عدد من الصحون في الصف */
export const COLUMNS = {
  1: [0],
  2: [-17, 17],
  3: [-42, 0, 42],
  4: [-51, -17, 17, 51],
  5: [-56.4, -28.2, 0, 28.2, 56.4],
};

export const MIN_PLATES = 3;
export const MAX_PLATES = 10;

/* ما يُخلط على الطاولة: صحون، أو أغطية القصر الفضية. الغطاء أعرض من الصحن وأعلى، فأعمدة الخمسة أوسع قليلاً كي لا تتلامس،
   والصفان أبعد كي يبقى بينهما ممر يتبادلان عبره.
   r: نصف القطر الذي يُحسب به التصادم. gap: ما بين الصفين. five: أعمدة صف الخمسة. tight: أعمدته متلاصقة، فتُجرَّب له المسارات المتزامنة أيضاً */
export const BODIES = {
  plate: { r: TABLE.plateRadius, gap: TABLE.rowGap, five: COLUMNS[5] },
  dome: { r: 14.2, gap: 72, five: [-58.8, -29.4, 0, 29.4, 58.8], tight: true },
};

/* الصف الأمامي يأخذ النصف الأكبر. رقم الخانة ثابت: الأمامي أولاً ثم الخلفي، من اليسار إلى اليمين. */
export function slotsFor(count, shape = 'plate') {
  if (count < MIN_PLATES || count > MAX_PLATES) throw new RangeError('عدد الصحون غير مدعوم: ' + count);
  const front = Math.ceil(count / 2), back = count - front, { gap, five } = BODIES[shape];
  const mk = (n, row, skip) => (n === 5 ? five : COLUMNS[n]).map((x, col) => ({
    x, y: row === 'front' ? 0 : gap, row, col, columns: n, gap,
    key: `${row === 'front' ? 'f' : 'b'}${n}${col}`,
  })).filter(s => s.col !== skip);
  /* تسعة صحون: الصف الخلفي على أعمدة الخمسة ووسطه خالٍ، فتتقابل الأعمدة ويبقى التبديل بين الصفين ممكناً */
  const rear = count === 9 ? mk(5, 'back', 2) : mk(back, 'back');
  return [...mk(front, 'front'), ...rear].map((s, index) => ({ ...s, index }));
}
