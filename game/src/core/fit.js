/* هل يتسع الصحن للنص؟ حساب خالص، تستعمله اللعبة عند الرسم والفاحصُ قبل اللعب. */

import { LETTERS } from './letters.js';

export const LINE = 1.2, ASC = 0.62, DESC = 0.42;      /* نسبة إلى حجم الخط */
/* نصف قطر موضع الكتابة في قاع الصحن (سم)، وأكبر حجم للخط (سم)، وأقل حجم مقبول على أصغر جوال (667×375) في الصف الخلفي.
   السنتيمتر هناك 3.8345 بكسل */
export const PLATE_TEXT = { radius: 8.6, maxEm: 4.7, minPx: 14, pxPerCm: 3.8345 };

/* كل التقسيمات الممكنة للكلمات على سطر فأكثر */
export function splits(words, max) {
  const out = [];
  const go = (i, lines) => {
    if (i === words.length) { out.push(lines); return; }
    if (lines.length === max) return;
    for (let j = i + 1; j <= words.length; j++) go(j, [...lines, words.slice(i, j).join(' ')]);
  };
  go(0, []);
  return out;
}

/* أكبر حجم يتسع له النص داخل دائرة، بأفضل تقسيم للأسطر. width: عرض السطر نسبةً إلى حجم الخط */
export function fitCircle(text, width, r) {
  let best = null;
  for (const lines of splits(text.trim().split(/\s+/), 3)) {
    const w = lines.map(width), n = lines.length;
    let lo = 0, hi = 2 * r;
    for (let k = 0; k < 24; k++) {
      const s = (lo + hi) / 2;
      const ok = lines.every((_, i) => {
        const mid = (i - (n - 1) / 2) * LINE * s, top = Math.abs(mid - ASC * s * 0.8), bot = Math.abs(mid + DESC * s * 0.8), e = Math.max(top, bot);
        return e < r && w[i] * s / 2 <= Math.sqrt(r * r - e * e);
      });
      if (ok) lo = s; else hi = s;
    }
    if (!best || lo > best.size * (n > best.lines.length ? 1.12 : 1)) best = { lines, size: lo };
  }
  return best;
}

/* عرض النص من جدول الحروف: الحرف يتصل بما بعده إلا الحروف الستة وأخواتها، والتشكيل لا عرض له */
const MARK = /[\u0610-\u061A\u064B-\u065F\u0670]/g, NO_NEXT = new Set('ءآأؤإادذرزوةى'), ARABIC = /[\u0621-\u064A]/;
export function textWidth(text) {
  const t = String(text).normalize('NFC').replace(MARK, ''), s = [];
  for (let i = 0; i < t.length; i++) {
    const two = t.slice(i, i + 2);
    if (t[i] === 'ل' && LETTERS[two]) { s.push(two); i++; } else s.push(t[i]);
  }
  let sum = 0;
  s.forEach((c, i) => {
    const w = LETTERS[c];
    if (c === '\u0640') { sum += 250; return; }
    if (w === undefined) { sum += 620; return; }
    if (typeof w === 'number') { sum += w; return; }
    const p = s[i - 1], n = s[i + 1], joins = x => x === '\u0640' || (x && ARABIC.test(x[0]) && x !== 'ء');
    const before = joins(p) && c !== 'ء' && !(p.length > 1 || NO_NEXT.has(p)), after = joins(n) && !(c.length > 1 || NO_NEXT.has(c));
    sum += w[before ? (after ? 3 : 1) : after ? 2 : 0];
  });
  return sum / 1000;
}

/* حجم الخط بالبكسل على أصغر جوال وفي الصف الخلفي. يزاد العرض 2٪ احتياطاً، لأن الجدول لا يعرف تقارب الحروف */
export const phonePx = text => Math.min(PLATE_TEXT.maxEm, fitCircle(text, l => textWidth(l) * 1.02, PLATE_TEXT.radius).size) * PLATE_TEXT.pxPerCm;
