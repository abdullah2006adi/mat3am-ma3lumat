/* وضعية الصحن في الفراغ ومقطعه الجانبي. المعادلات نفسها في studio/pose.py، ولا تُغيَّر هنا وحدها.
   flip = 0  واقف يواجه اللاعب ومائل إلى الخلف
   flip = 1  مقلوب على وجهه فوق الطاولة */

import { TABLE } from '../core/layout.js';
import { clamp } from '../core/ease.js';

const RAD = Math.PI / 180;

export const POSE = {
  tilt: 48,          /* ميل الصحن الواقف إلى الخلف (درجات) */
  standY: 2,         /* مركز الصحن الواقف خلف مركز الخانة (سم) */
  hop: 7,            /* ارتفاع القفزة أثناء القلب (سم) */
  well: 1.9,         /* عمق قاع الصحن خلف مستوى الحافة (سم) */
  ink: 9.0,          /* نصف ضلع مربع الكتابة على قاع الصحن (سم) */
  lean: 2.4,         /* أقصى ميل في اتجاه الحركة أثناء الخلط (درجات) */
  wobble: 2.2,       /* سعة ارتجاف الاستقرار (درجات) */
};

/* المقطع الجانبي: [نصف القطر، العمق خلف مستوى الحافة] بالسنتيمتر */
export const PROFILE = {
  face: [[0, 1.90], [4, 1.90], [7.0, 1.88], [7.9, 1.72], [8.5, 1.38], [8.95, 1.02], [9.5, 0.76], [10.5, 0.50], [11.6, 0.24], [12.4, 0.06], [12.8, 0.0]],
  edge: [[12.95, 0.06], [13.0, 0.20], [12.95, 0.34], [12.8, 0.45]],
  slope: [[11.5, 0.72], [10.2, 1.04], [9.4, 1.36], [8.9, 1.80], [8.5, 2.26]],
  foot: [[8.25, 2.62], [7.95, 2.76], [7.65, 2.76], [7.4, 2.62], [7.2, 2.44]],
  base: [[4, 2.38], [0, 2.38]],
};
const HULL = [[12.8, 0], ...PROFILE.edge, ...PROFILE.slope, ...PROFILE.foot];

/* ميل خفيف في اتجاه الحركة وارتجاف عند الاستقرار: دوران صغير يميل بالمحور الرأسي. يعيد null إن لم يكن ميل. k نصيب الجسم منه */
export function leaning({ leanX = 0, leanY = 0, wobble = 0 }, k = 1) {
  const tx = leanX * POSE.lean * k * RAD, ty = (leanY * POSE.lean + wobble * POSE.wobble) * k * RAD, a = Math.hypot(tx, ty);
  if (a <= 1e-5) return null;
  const ax = -ty / a, ay = tx / a, c = Math.cos(a), s = Math.sin(a);
  return v => { const d = (ax * v[0] + ay * v[1]) * (1 - c); return [v[0] * c + ay * v[2] * s + ax * d, v[1] * c - ax * v[2] * s + ay * d, v[2] * c + (ax * v[1] - ay * v[0]) * s]; };
}

/* p: {flip, lift, leanX, leanY, wobble, pitch}
   يعيد: c مركز دائرة الحافة نسبةً إلى الخانة، وe يمين الصحن، وu أعلاه، وn اتجاه وجهه. pitch يغلب flip إن وُجد (درجات) */
export function plateFrame(p, out = { c: [0, 0, 0], e: [1, 0, 0], u: [0, 0, 1], n: [0, -1, 0] }) {
  const flip = p.flip || 0, k = clamp(flip);
  const phi = (p.pitch ?? POSE.tilt + (-90 - POSE.tilt) * flip) * RAD, co = Math.cos(phi), si = Math.sin(phi);
  let e = [1, 0, 0], u = [0, si, co], n = [0, -co, si];
  const rot = leaning(p);
  if (rot) { e = rot(e); u = rot(u); n = rot(n); }
  /* أخفض نقطة في الصحن تلامس الطاولة تماماً مهما كان ميله */
  const h = Math.hypot(e[2], u[2]);
  let z = -Infinity;
  for (const [r, d] of HULL) z = Math.max(z, r * h + d * n[2]);
  out.c[0] = 0; out.c[1] = POSE.standY * (1 - k); out.c[2] = z + POSE.hop * Math.sin(Math.PI * k) + (p.lift || 0);
  for (let i = 0; i < 3; i++) { out.e[i] = e[i]; out.u[i] = u[i]; out.n[i] = n[i]; }
  return out;
}

/* نقطة على الصحن: a يمين، b أعلى، d خلف مستوى الحافة (سم) */
export function platePoint(f, x, y, a, b, d, out = [0, 0, 0]) {
  out[0] = x + f.c[0] + a * f.e[0] + b * f.u[0] - d * f.n[0];
  out[1] = y + f.c[1] + a * f.e[1] + b * f.u[1] - d * f.n[1];
  out[2] = f.c[2] + a * f.e[2] + b * f.u[2] - d * f.n[2];
  return out;
}

/* أركان مربع الكتابة على الشاشة: أعلى اليسار، أعلى اليمين، أسفل اليمين، أسفل اليسار */
export function inkCorners(cam, x, y, pose) {
  const f = plateFrame(pose), q = POSE.ink;
  return [[-q, q], [q, q], [q, -q], [-q, -q]].map(([a, b]) => { const o = cam.project(...platePoint(f, x, y, a, b, POSE.well)); return [o.x, o.y]; });
}

/* هل يرى اللاعب وجه الصحن؟ (موجب = نعم) */
export function facing(cam, x, y, f) {
  const vx = -(x + f.c[0]), vy = -cam.distance - (y + f.c[1]), vz = cam.height - f.c[2], l = Math.hypot(vx, vy, vz);
  return (f.n[0] * vx + f.n[1] * vy + f.n[2] * vz) / l;
}

/* محيط الصحن على الشاشة: لالتقاط اللمس */
export function outline(cam, x, y, f, grow = 1, n = 20) {
  const pts = [], p = [0, 0, 0], R = TABLE.plateRadius * grow;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, o = cam.project(...platePoint(f, x, y, Math.cos(t) * R, Math.sin(t) * R, 0.2, p));
    pts.push(o.x, o.y);
  }
  return pts;
}
