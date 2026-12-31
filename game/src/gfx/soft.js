/* صور صغيرة مولّدة للمؤثرات الدقيقة فقط: نقطة ناعمة للتوهج والظل. */

import { ImageSource, Texture } from '../../vendor/pixi.min.mjs';

let dot = null;

const puffs = [];

/* نفخة غبار 128×128: قرص ناعم يأكل أطرافه تشويش متعدد المقاسات. ثلاث صور مختلفة */
export function softPuff(k = 0) {
  if (puffs[k]) return puffs[k];
  const n = 128, cv = document.createElement('canvas'), rnd = i => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(n, n);
  const noise = (x, y, o) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => rnd(p * 1.37 + q * 57.3 + o * 13.1); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 63.5, y - 63.5) / 63, f = 0.52 * noise(x / 26, y / 26, 1) + 0.28 * noise(x / 12, y / 12, 2) + 0.2 * noise(x / 6, y / 6, 3);
    const a = Math.max(0, 1 - r * (0.72 + 0.75 * f)), i = (y * n + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
    im.data[i + 3] = r >= 1 ? 0 : Math.round(255 * a * a * (3 - 2 * a) * (0.45 + 0.75 * f) * Math.min(1, (1 - r) * 6));
  }
  ctx.putImageData(im, 0, 0);
  return puffs[k] = new Texture({ source: new ImageSource({ resource: cv }) });
}

/* حبيبات الصورة الفوتوغرافية: 256×256 تتكرر وتُجمع فوق الخلفية، من 0 إلى 5 درجات من 255.
   تخفي حدود التدرج في السواد كما تخفيها حبيبات المستشعر في الصور الحقيقية */
let grain = null;
export function softGrain() {
  if (grain) return grain;
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(n, n);
  for (let i = 0; i < im.data.length; i += 4) {
    im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.round((Math.random() + Math.random()) * 2.5);
    im.data[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return grain = new Texture({ source: new ImageSource({ resource: cv, addressMode: 'repeat', scaleMode: 'nearest' }) });
}

/* قرص 128×128 يخبو من وسطه بنعومة */
export function softDot() {
  if (dot) return dot;
  const n = 128, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.min(1, Math.hypot(x - 63.5, y - 63.5) / 63), a = (1 - r * r) ** 2 * Math.exp(-2.2 * r * r), i = (y * n + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
    im.data[i + 3] = Math.round(255 * a + (((x * 7 + y * 13) % 5) - 2) * 0.12);
  }
  ctx.putImageData(im, 0, 0);
  dot = new Texture({ source: new ImageSource({ resource: cv }) });
  return dot;
}
