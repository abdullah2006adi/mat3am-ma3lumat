/* جدول الأسئلة: قراءته من إكسل (xlsx) أو CSV، وكتابته ملف إكسل. بلا مكتبات.
   الترتيب: عمود «السؤال»، ثم أعمدة «إجابة صحيحة»، ثم أعمدة «إجابة غير صحيحة». ويُفهم غيره بقدر الإمكان. */

import { normalize } from './questions-check.js';

const MAX_FILE = 15e6, MAX_PART = 60e6, CORRECT = 4;      /* بلا عناوين: أول أربع خانات بعد السؤال صحيحة */

/* ---------- من صفوف إلى أسئلة ---------- */
function kindOf(cell) {
  const n = normalize(cell);
  if (!n || n.length > 40 || /رقم|^م$|number|^no$/i.test(n)) return null;
  if (/غير|خاط|خطا|wrong|incorrect|false/i.test(n)) return 'wrong';
  if (/صح|صواب|correct|right|true/i.test(n)) return 'correct';
  return /سوال|اسيله|question/i.test(n) ? 'text' : null;
}

const clean = v => String(v ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\u00a0/g, ' ').trim();

/* يعيد { questions, guessed }. guessed: لا صف عناوين، فالصحيح والخاطئ عُرفا من ترتيب الخانات */
export function tableToQuestions(table) {
  let rows = table.map(r => Array.from(r, clean)).filter(r => r.some(Boolean));
  let kinds = null;
  for (let i = 0; i < Math.min(rows.length, 10) && !kinds; i++) {
    const k = rows[i].map(kindOf);
    if (!k.includes('text') || !k.some(x => x === 'correct' || x === 'wrong')) continue;
    /* عنوان مدموج فوق عدة أعمدة: الخانات الفارغة بعده تتبعه. وعمود السؤال واحد */
    let last = null, seen = false;
    kinds = rows[i].map((c, j) => { if (c) last = k[j]; if (last !== 'text') return last; if (seen) return null; seen = true; return 'text'; });
    kinds.tail = last === 'text' ? null : last;
    rows = rows.slice(i + 1);
  }
  const guessed = !kinds && rows.length > 0;
  let below = false;
  if (guessed) {
    /* عمود ترقيم في أول الجدول */
    if (rows.length > 1 && rows.every(r => !r[0] || /^[\d٠-٩]+[.)-]?$/.test(r[0]))) rows = rows.map(r => r.slice(1));
    const width = Math.max(...rows.map(r => r.length));
    below = rows.some((r, i) => i && !r[0]);      /* الأجوبة غير الصحيحة في الصف الذي تحت السؤال */
    kinds = Array.from({ length: width }, (_, j) => (!j ? 'text' : below || (width <= 3 ? j === 1 : j <= CORRECT) ? 'correct' : 'wrong'));
  }
  if (!kinds) return { questions: [], guessed: false };

  const single = k => kinds.filter(x => x === k).length === 1 && !below, at = kinds.indexOf('text'), out = [];
  let q = null;
  for (const r of rows) {
    const text = (r[at] || '').replace(/\s+/g, ' ');
    if (text) out.push(q = { text, correct: [], wrong: [] });
    if (!q) continue;
    r.forEach((cell, j) => {
      let k = j < kinds.length ? kinds[j] : kinds.tail;
      if (!cell || !k || k === 'text') return;
      if (below) k = text ? 'correct' : 'wrong';
      for (const part of cell.split(single(k) ? /[\n\r;؛|،]+|,(?!\d)/ : /[\n\r;؛|]+/)) {
        const a = part.trim().replace(/\s+/g, ' ');
        if (a && !q[k].some(b => normalize(b) === normalize(a))) q[k].push(a);
      }
    });
  }
  return { questions: out.filter(x => x.correct.length || x.wrong.length), guessed };
}

/* ---------- نص مفصول: CSV، أو خلايا منسوخة من إكسل ---------- */
export function parseText(text) {
  const t = text.replace(/^\ufeff/, ''), head = t.slice(0, 4000), n = c => head.split(c).length;
  const sep = n('\t') > 1 ? '\t' : n(';') > n(',') ? ';' : ',', rows = [[]]; let cell = '', quoted = false;
  const end = () => { rows.at(-1).push(cell); cell = ''; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) end();
    else if (c === '\n') { end(); rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  end();
  return rows;
}

function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1256').decode(buf); }      /* CSV من إكسل العربي */
}

/* ---------- ملف إكسل ---------- */
function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), files = new Map(); let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('الملف تالف أو لم يكتمل تنزيله.');
  for (let i = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i--;) {
    const name = v.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + name)), { packed: v.getUint16(p + 10, true) === 8, size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async name => {
    const f = files.get(name); if (!f) return null;
    if (f.full > MAX_PART) throw new Error('الملف كبير جداً.');
    const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), data = u.subarray(from, from + f.size);
    if (f.packed && typeof DecompressionStream === 'undefined') throw new Error('هذا المتصفح قديم ولا يفتح ملفات إكسل. حدّثه، أو انسخ الخلايا من إكسل والصقها في خانة السؤال.');
    const text = f.packed ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(data);
    return new DOMParser().parseFromString(text, 'application/xml');
  };
}

const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
const textOf = node => all(node, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
const column = ref => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/* إكسل يخزّن التاريخ والنسبة رقماً، ونوعهما في تنسيق الخلية */
const formatOf = (id, code) => { const f = code.replace(/\[[^\]]*\]|"[^"]*"|\\./g, ''); return (id >= 14 && id <= 17) || id === 22 || /[yd]/i.test(f) ? 'date' : id === 9 || id === 10 || f.includes('%') ? 'percent' : ''; };
function number(s, format) {
  if (s === '' || !Number.isFinite(+s)) return s;
  const short = n => String(+n.toPrecision(12));
  if (format === 'date' && +s > 60) { const d = new Date(Math.round((+s - 25569) * 864e5)); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`; }
  return format === 'percent' ? short(+s * 100) + '%' : short(+s);
}

async function sheets(buf) {
  const part = unzip(buf), book = await part('xl/workbook.xml'), rels = await part('xl/_rels/workbook.xml.rels');
  if (!book || !rels) throw new Error('هذا ليس ملف إكسل.');
  const shared = await part('xl/sharedStrings.xml'), words = shared ? all(shared, 'si').map(textOf) : [], out = [];
  const styles = await part('xl/styles.xml'), codes = new Map(styles ? all(styles, 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode')]) : []);
  const formats = styles && all(styles, 'cellXfs')[0] ? [...all(styles, 'cellXfs')[0].children].map(f => { const id = f.getAttribute('numFmtId') || '0'; return formatOf(+id, codes.get(id) || ''); }) : [];
  const target = new Map(all(rels, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  for (const s of all(book, 'sheet')) {
    if (s.getAttribute('state')) continue;      /* ورقة مخفية */
    const path = target.get([...s.attributes].find(a => a.name.endsWith(':id'))?.value); if (!path) continue;
    const doc = await part(path.startsWith('/') ? path.slice(1) : 'xl/' + path); if (!doc) continue;
    out.push(all(doc, 'row').map(row => {
      const cells = []; let next = 0;
      for (const c of all(row, 'c')) {
        const ref = c.getAttribute('r'), j = ref ? column(ref) : next, type = c.getAttribute('t'), value = all(c, 'v')[0]?.textContent ?? ''; next = j + 1;
        cells[j] = type === 's' ? words[+value] : type === 'inlineStr' ? textOf(c) : type === 'e' ? '' : type === 'str' ? value : type === 'b' ? (value === '1' ? 'صح' : 'خطأ') : number(value, formats[+c.getAttribute('s')]);
      }
      return cells;
    }));
  }
  return out;
}

/* ملف اختاره المستخدم ← { questions, guessed }. والخطأ رسالة عربية تُعرض كما هي */
export async function readFile(file) {
  if (file.size > MAX_FILE) throw new Error('الملف كبير جداً.');
  const buf = await file.arrayBuffer(), sig = buf.byteLength >= 4 ? new DataView(buf).getUint32(0) : 0;
  if (sig === 0xd0cf11e0) throw new Error('هذا ملف إكسل بصيغة قديمة أو عليه كلمة مرور. افتحه في إكسل، ثم احفظه باسم جديد بصيغة xlsx بلا كلمة مرور.');
  const tables = sig === 0x504b0304 ? await sheets(buf) : [parseText(decode(buf))];
  for (const t of tables) { const r = tableToQuestions(t); if (r.questions.length) return r; }
  return { questions: [], guessed: false };
}

/* ---------- كتابة ملف إكسل ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function zip(files) {
  const parts = [], dir = []; let at = 0;
  const head = (sig, bytes) => { const d = new DataView(new ArrayBuffer(bytes)); d.setUint32(0, sig, true); return d; };
  for (const [path, text] of files) {
    const name = new TextEncoder().encode(path), data = new TextEncoder().encode(text), sum = crc(data);
    const a = head(0x04034b50, 30), b = head(0x02014b50, 46);
    for (const [d, o] of [[a, 4], [b, 6]]) { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint16(o + 8, 0x21, true); d.setUint32(o + 10, sum, true); d.setUint32(o + 14, data.length, true); d.setUint32(o + 18, data.length, true); d.setUint16(o + 22, name.length, true); }
    b.setUint16(4, 20, true); b.setUint32(42, at, true);
    parts.push(a.buffer, name, data); dir.push(b.buffer, name); at += 30 + name.length + data.length;
  }
  const end = head(0x06054b50, 22), size = dir.reduce((n, x) => n + x.byteLength, 0);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...dir, end.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const esc = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const letter = j => (j > 25 ? String.fromCharCode(64 + Math.floor(j / 26)) : '') + String.fromCharCode(65 + j % 26);

export function writeFile(questions) {
  const most = (k, n) => Math.max(n, ...questions.map(q => q[k].length)), c = most('correct', 4), w = most('wrong', 6), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  const fill = (a, n) => Array.from({ length: n }, (_, i) => a[i] || '');
  const rows = [['السؤال', ...fill([], c).map((_, i) => `إجابة صحيحة ${i + 1}`), ...fill([], w).map((_, i) => `إجابة غير صحيحة ${i + 1}`)], ...questions.map(q => [q.text, ...fill(q.correct, c), ...fill(q.wrong, w)])];
  const style = j => (!j ? 1 : j <= c ? 2 : 3);
  const body = rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => (v ? `<c r="${letter(j)}${i + 1}" t="inlineStr"${i ? '' : ` s="${style(j)}"`}><is><t xml:space="preserve">${esc(v)}</t></is></c>` : '')).join('')}</row>`).join('');
  const solid = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/></patternFill></fill>`;
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${O}"><sheets><sheet name="الأسئلة" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${solid('FFFFE699')}${solid('FFC6E0B4')}${solid('FFF8CBAD')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${[2, 3, 4].map(f => `<xf numFmtId="0" fontId="1" fillId="${f}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`).join('')}</cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${X}<worksheet xmlns="${M}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="${1 + c + w}" width="20" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`],
  ]);
}
