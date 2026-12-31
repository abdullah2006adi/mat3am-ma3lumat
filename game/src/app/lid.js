/* الغطاء الفضي في مشهد القصر: مقاساته، ومقطعه، وحركته مع صحنه. الأرقام نفسها في studio/lid.py، ولا تُغيَّر هنا وحدها.
   u = 0  الصحن واقف والغطاء خلفه
   u = 1  الصحن مستلقٍ على ظهره والغطاء فوقه */

import { clamp } from '../core/ease.js';
import { leaning, plateFrame, POSE } from './pose.js';

export const LID = { r: 14.2, height: 15.9 };          /* نصف قطر الحافة، والارتفاع مع المقبض (سم) */
export const BEHIND = [8.7, 16.5];                     /* موضعه من مركز الخانة والصحن واقف */
const R0 = 13.42, Z0 = 1.1, Z1 = 12.4, P = 2.15, Q = 2.1, COLLAR = 1.62, FLAT = 90;

/* المقطع من أسفل إلى أعلى: [نصف القطر، الارتفاع] */
const FLANGE = [[13.28, 0.12], [13.5, 0.04], [13.75, 0], [13.98, 0.02], [14.14, 0.11], [14.2, 0.28], [14.17, 0.44], [14.06, 0.58], [13.90, 0.67], [13.73, 0.71], [13.57, 0.80], [13.46, 0.94], [13.42, 1.1]];
const KNOB = [[1.62, 12.18], [1.66, 12.42], [1.60, 12.58], [1.40, 12.66], [1.10, 12.80], [0.84, 13.05], [0.72, 13.38], [0.74, 13.68], [0.92, 13.92], [1.30, 14.10], [1.74, 14.38], [1.98, 14.78], [1.96, 15.18], [1.66, 15.54], [1.10, 15.78], [0.5, 15.88], [0, 15.9]];
const wall = z => R0 * (1 - clamp((z - Z0) / (Z1 - Z0)) ** Q) ** (1 / P);
export const RINGS = [...FLANGE, ...Array.from({ length: 26 }, (_, i) => Z0 + (Z1 - Z0) * Math.sin((i + 1) / 27 * Math.PI / 2) ** (2 / Q)).map(z => [wall(z), z]).filter(q => q[0] > COLLAR), ...KNOB];

/* ---------- الحركة ---------- */
const KEYS = [0, 0.10, 0.22, 0.34, 0.50, 0.66, 0.80, 1];
const PATH = {
  x: [8.7, 8.7, 8.6, 7.6, 4.0, 0.8, 0, 0],
  y: [16.5, 23, 27.4, 27.6, 16, 3, 0, 0],
  z: [0, 3.2, 12.5, 20, 21.5, 17.6, 8.8, 0],
  far: [0, 1.2, 5, 8.8, 9.2, 6.6, 3.7, 0],              /* ارتفاعه في الصف الخلفي: أقل ما يتجاوز به صحنه، كي لا يختفي خلف لوحة السؤال */
  pitch: [48, 48, 56, 70, 88, 90, 90, 90],
};

/* ميل منحنى أملس يمر بالمفاتيح ولا يتجاوزها (Fritsch–Carlson) */
const slopes = v => {
  const h = KEYS.slice(1).map((k, i) => k - KEYS[i]), d = h.map((k, i) => (v[i + 1] - v[i]) / k);
  return v.map((_, i) => {
    if (i === 0) return 0;
    if (i === v.length - 1) return d[i - 1];
    const a = d[i - 1], b = d[i], w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return a * b <= 0 ? 0 : (w1 + w2) / (w1 / a + w2 / b);
  });
};
const SLOPE = Object.fromEntries(Object.entries(PATH).map(([k, v]) => [k, slopes(v)]));

export function track(name, u) {
  u = clamp(u);
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1] <= u) i++;
  const v = PATH[name], m = SLOPE[name], h = KEYS[i + 1] - KEYS[i], t = (u - KEYS[i]) / h, t2 = t * t, t3 = t2 * t;
  return v[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + v[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
}

/* موضع الغطاء من مركز خانته. far: هل هو في الصف الخلفي؟ */
export const lidPlace = (u, far) => (u >= 1 ? [0, 0, 0] : [track('x', u), track('y', u), track(far ? 'far' : 'z', u)]);

const frame = () => ({ c: [0, 0, 0], e: [1, 0, 0], u: [0, 1, 0], n: [0, 0, 1] });

/* إطار الغطاء: مركز قاعدته نسبةً إلى الخانة، ويمينه، وما بَعُد عن اللاعب منه، وأعلاه. p: {u, far, lift, leanX, leanY, wobble} */
export function lidFrame(p, out = frame()) {
  const rot = leaning(p, 0.55), turn = v => (rot ? rot(v) : v), [x, y, z] = lidPlace(p.u, p.far);
  const e = turn([1, 0, 0]), u = turn([0, 1, 0]), n = turn([0, 0, 1]);
  /* يبقى أخفض حافته على الطاولة مهما مال */
  out.c[0] = x; out.c[1] = y; out.c[2] = z + (p.lift || 0) + 13.75 * Math.hypot(e[2], u[2]);
  for (let i = 0; i < 3; i++) { out.e[i] = e[i]; out.u[i] = u[i]; out.n[i] = n[i]; }
  return out;
}

/* إطار الصحن معه: يستلقي على ظهره بدل أن ينقلب */
export function underLid(p, out) {
  const pitch = track('pitch', p.u), f = plateFrame({ pitch, lift: p.lift, wobble: p.wobble }, out);
  f.c[1] = POSE.standY * (FLAT - pitch) / (FLAT - POSE.tilt);
  return f;
}

/* محيط الغطاء على الشاشة: لالتقاط اللمس */
export function lidOutline(cam, x, y, f, grow = 1) {
  const pts = [];
  for (const [r, h] of [[LID.r, 0.3], [R0, Z0], [wall(6), 6], [wall(9.5), 9.5], [wall(11.6), 11.6], [2, 14.8], [1.1, 15.8]]) for (let i = 0; i < 20; i++) {
    const t = i / 20 * Math.PI * 2, a = Math.cos(t) * r * grow, b = Math.sin(t) * r * grow;
    const o = cam.project(x + f.c[0] + a * f.e[0] + b * f.u[0] + h * f.n[0], y + f.c[1] + a * f.e[1] + b * f.u[1] + h * f.n[1], f.c[2] + a * f.e[2] + b * f.u[2] + h * f.n[2]);
    pts.push([o.x, o.y]);
  }
  /* الغلاف المحدب */
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(pts), ...half(pts.reverse())].flat();
}
