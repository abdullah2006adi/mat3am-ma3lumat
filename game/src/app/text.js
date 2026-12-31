/* الكتابة العربية: ترسمها لوحة المتصفح نفسها (فتتصل الحروف ويصح الاتجاه)، ثم تُستعمل صورةً في العرض. */

import { ImageSource, Texture } from '../../vendor/pixi.min.mjs';
import { POSE } from './pose.js';
import { ASC, DESC, LINE, PLATE_TEXT, fitCircle as fit, splits } from '../core/fit.js';
import { DIGITS } from '../../settings.js';

/* ImageSource لا CanvasSource: الثاني يعيد ضبط مقاس اللوحة عند أدنى فرق تقريب فيمحو ما رُسم فيها */
const AR = '٠١٢٣٤٥٦٧٨٩';
export const num = v => (DIGITS === 'arabic' ? String(v).replace(/[0-9]/g, d => AR[+d]) : String(v));

const scratch = document.createElement('canvas').getContext('2d');
const setup = (ctx, font) => { ctx.font = font; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; };

/* يقيس بالخط نفسه لا بالجدول */
function fitCircle(text, family, weight, r) {
  setup(scratch, `${weight} 100px ${family}`);
  return fit(text, l => scratch.measureText(l).width / 100, r);
}

/* صور الكتابة لصحون سؤال واحد بحجم خط موحّد.
   المربع المرسوم يقابل POSE.ink على الصحن، والقياس الداخلي بالسنتيمتر */
export function makeInk(texts, { family, weight = 700, px = 384, radius = PLATE_TEXT.radius, maxEm = PLATE_TEXT.maxEm }) {
  const fits = texts.map(t => fitCircle(t, family, weight, radius));
  const em = Math.min(maxEm, ...fits.map(f => f.size)), k = px / (2 * POSE.ink);
  return texts.map((text, i) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const ctx = cv.getContext('2d');
    setup(ctx, `${weight} ${em * k}px ${family}`);
    ctx.fillStyle = '#fff';
    /* مع الحجم الموحد قد يكفي عدد أقل من الأسطر */
    let lines = fits[i].lines;
    for (const l of splits(text.trim().split(/\s+/), 3)) {
      const n = l.length;
      if (n >= lines.length) continue;
      const ok = l.every((t, j) => {
        const mid = (j - (n - 1) / 2) * LINE * em, e = Math.abs(mid) + 0.5 * em;
        return ctx.measureText(t).width / k / 2 <= Math.sqrt(Math.max(0, radius * radius - e * e));
      });
      if (ok) lines = l;
    }
    const n = lines.length;
    lines.forEach((l, j) => ctx.fillText(l, px / 2, px / 2 + ((j - (n - 1) / 2) * LINE + (ASC - DESC) / 2 + 0.06) * em * k));
    const tex = new Texture({ source: new ImageSource({ resource: cv, autoGenerateMipmaps: true, scaleMode: 'linear' }) });
    return { texture: tex, em, lines, text };
  });
}

/* صحن بلا كتابة */
export const BLANK = { texture: Texture.EMPTY, em: 0, lines: [], text: '' };
export const freeInk = plates => { for (const p of plates) if (p.ink !== BLANK) p.ink.texture.destroy(true); };

/* نص في الواجهة على سطر أو أكثر. لا يُعاد الرسم إلا إن تغيّر النص أو الدقة */
export class Label {
  constructor(opts) {
    this.o = { family: 'sans-serif', weight: 700, size: 40, fill: '#fff', maxWidth: 0, maxHeight: 0, maxLines: 1, lineHeight: 1.42, pad: 0.35, ...opts };
    this.key = ''; this.texture = Texture.EMPTY; this.w = this.h = 0; this.size = this.o.size; this.lines = 0;
  }

  set(text, res = 1, extra = null) {
    const key = text + '|' + res.toFixed(3) + '|' + (extra ? JSON.stringify(extra) : '');
    if (key === this.key) return false;
    this.key = key;
    if (this.texture !== Texture.EMPTY) this.texture.destroy(true);
    this.texture = Texture.EMPTY; this.w = this.h = 0;
    if (!text) return true;
    const o = extra ? { ...this.o, ...extra } : this.o;
    setup(scratch, `${o.weight} 100px ${o.family}`);
    const words = text.trim().split(/\s+/);
    let best = null;
    for (let n = 1; n <= Math.min(o.maxLines, words.length); n++) {
      let pick = null;
      for (const l of (n === 1 ? [[text.trim()]] : words.length > 14 ? greedy(words, n) : splits(words, n).filter(s => s.length === n))) {
        const w = Math.max(...l.map(t => scratch.measureText(t).width / 100));
        if (!pick || w < pick.w) pick = { l, w };
      }
      if (!pick) continue;
      const size = Math.min(o.size, o.maxWidth ? o.maxWidth / pick.w : Infinity, o.maxHeight ? o.maxHeight / (n * o.lineHeight) : Infinity);
      if (!best || size > best.size * 1.06) best = { ...pick, size };
    }
    const { l: lines, size } = best, w = best.w * size, pad = size * o.pad, lh = size * o.lineHeight;
    this.size = size; this.lines = lines.length;
    const W = Math.ceil((w + pad * 2) * res), H = Math.ceil((size * 1.75 + pad + lh * (lines.length - 1)) * res);
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, W); cv.height = Math.max(2, H);
    const ctx = cv.getContext('2d');
    setup(ctx, `${o.weight} ${size * res}px ${o.family}`);
    lines.forEach((t, i) => {
      const x = W / 2, y = H / 2 + (size * 0.27 + (i - (lines.length - 1) / 2) * lh) * res;
      ctx.shadowColor = 'transparent';
      if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = size * (o.shadowBlur ?? 0.12) * res; ctx.shadowOffsetY = size * (o.shadowY ?? 0.04) * res; }
      if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = size * (o.strokeWidth ?? 0.12) * res; ctx.strokeStyle = o.stroke; ctx.strokeText(t, x, y); ctx.shadowColor = 'transparent'; }
      if (Array.isArray(o.fill)) {
        const g = ctx.createLinearGradient(0, y - size * 0.75 * res, 0, y + size * 0.3 * res);
        o.fill.forEach((c, j) => g.addColorStop(j / (o.fill.length - 1), c));
        ctx.fillStyle = g;
      } else ctx.fillStyle = o.fill;
      ctx.fillText(t, x, y);
    });
    this.texture = new Texture({ source: new ImageSource({ resource: cv, resolution: res }) });
    this.w = W / res; this.h = H / res;
    return true;
  }
}

/* نص طويل جداً: توزيع متوازن بدل تجربة كل التقسيمات */
function greedy(words, n) {
  const total = scratch.measureText(words.join(' ')).width / n, out = [];
  for (const slack of [0.9, 1, 1.08, 1.16]) {
    const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (cur && lines.length < n - 1 && scratch.measureText(t).width > total * slack) { lines.push(cur); cur = w; } else cur = t;
    }
    lines.push(cur);
    if (lines.length === n) out.push(lines);
  }
  return out;
}
