/* منحنيات الحركة. لا حركة خطية في أي مكان من اللعبة. */

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);

/* أقل نفضة ممكنة (minimum jerk): أقرب منحنى إلى حركة اليد البشرية */
export const minJerk = t => t * t * t * (10 + t * (6 * t - 15));

export const inQuad = t => t * t;
export const outQuad = t => 1 - (1 - t) * (1 - t);
export const inCubic = t => t * t * t;
export const outCubic = t => 1 - (1 - t) ** 3;
export const inOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/* انطلاق بدفعة قصيرة ثم تباطؤ طويل: a نصيب الدفعة من الزمن */
export const push = (t, a = 0.2) => (t < a ? t * t / a : 1 - (1 - t) ** 2 / (1 - a));
export const outQuint = t => 1 - (1 - t) ** 5;
export const inOutSine = t => 0.5 - 0.5 * Math.cos(Math.PI * t);
export const outBack = (t, k = 1.4) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2;

/* ارتجاف يخبو: لاستقرار الخزف */
export const ring = (t, freq, decay) => Math.sin(t * freq * 2 * Math.PI) * Math.exp(-t * decay);

/* نافذة: صفر قبل a، وواحد بعد b */
export const ramp = (t, a, b, f = smooth) => f(clamp((t - a) / (b - a)));
