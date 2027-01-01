/* رابط المشاركة: الأسئلة نفسها مكتوبة في الرابط بعد علامة #، فلا خادم ولا حساب، والمتصفح لا يرسل ما بعدها إلى الموقع.
   كل حرف عربي يقابله حرف واحد في الرابط ليبقى قصيراً: نحو 120 حرفاً للسؤال. لا تغيّر ترتيب TABLE، فالروابط المرسلة تُقرأ به. */

const CODE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const TABLE = '\n\t\v ' + 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' + 'ءأإآؤئىة' + '0123456789' + '\u064e\u064f\u0650\u0651\u0652\u064b' + '،.():؟';
const QUESTION = '\n', PART = '\v', ANSWER = '\t', VERSION = '1';

/* «-» تبدّل بين العربي واللاتيني. و«_» في اللاتيني قبل حرف من الجدول (كالمسافة)، وفي العربي قبل رمز أي حرف آخر */
function pack(text) {
  let out = '', latin = false;
  const mode = v => { if (v !== latin) { out += '-'; latin = v; } };
  for (let k = 0; k < text.length; k++) {
    const c = text[k], i = TABLE.indexOf(c);
    if (/[A-Za-z]/.test(c)) { mode(true); out += c; }
    else if (latin && /\d/.test(c)) out += c;
    else if (i < 0) { mode(false); out += '_' + c.charCodeAt(0).toString(16).padStart(4, '0'); }
    else if (latin && !/[\u0621-\u0652]/.test(c)) out += '_' + CODE[i];
    else { mode(false); out += CODE[i]; }
  }
  return out;
}

function unpack(s) {
  let out = '', latin = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '-') latin = !latin;
    else if (c !== '_') out += latin ? c : TABLE[CODE.indexOf(c)];
    else if (latin) out += TABLE[CODE.indexOf(s[++k])];
    else { out += String.fromCharCode(parseInt(s.slice(k + 1, k + 5), 16)); k += 4; }
  }
  return out;
}

/* ثلاثة أحرف تكشف الرابط المقطوع أو المغيَّر */
function seal(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619) >>> 0;
  return CODE[h % 62] + CODE[Math.floor(h / 62) % 62] + CODE[Math.floor(h / 3844) % 62];
}

const clean = t => t.replace(/\s+/g, ' ').trim();

/* قائمة أسئلة ← ما يوضع في آخر الرابط */
export function toHash(questions) {
  const body = pack(questions.map(q => [clean(q.text), ...[q.correct, q.wrong].map(a => a.map(clean).join(ANSWER))].join(PART)).join(QUESTION));
  return `#q=${VERSION}${seal(body)}${body}`;
}

/* آخر الرابط ← قائمة أسئلة، أو null إن لم يكن رابط مشاركة. والرابط الناقص خطأ: لا تُعرض مكانه أسئلة أخرى دون علم اللاعب */
export function fromHash(hash) {
  const m = /[#&]q=([\w-]*)/.exec(hash);
  if (!m) return null;
  const body = m[1].slice(4);
  if (m[1][0] !== VERSION || !body || seal(body) !== m[1].slice(1, 4)) throw new Error('رابط الأسئلة ناقص أو تغيّر أثناء الإرسال. اطلب من صاحبه أن يرسله مرة أخرى.');
  return unpack(body).split(QUESTION).map(row => {
    const [text = '', correct = '', wrong = ''] = row.split(PART), list = s => s.split(ANSWER).filter(Boolean);
    return { text, correct: list(correct), wrong: list(wrong) };
  });
}
