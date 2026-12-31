/* فاحص الأسئلة: يستعمله الفاحص المستقل (npm run check) واللعبة نفسها قبل البدء.
   خطأ   = يُرفض السؤال ولا يظهر في اللعبة.
   تنبيه = يعمل السؤال، لكن فيه ما يحتاج إلى حكم صاحب اللعبة. */

import { PLATE_TEXT, phonePx } from './fit.js';

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670]/g;
const QURAN_MARKS = /[\u06D6-\u06ED\uFD3E\uFD3F\uFDFD]/;

/* توحيد الكتابة للمقارنة فقط */
export function normalize(text) {
  return String(text).normalize('NFKC')
    .replace(MARKS, '').replace(/[\u06D6-\u06ED]/g, '').replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A0-9a-zA-Z\u0660-\u0669]+/g, ' ').trim();
}

const words = t => normalize(t).split(' ').filter(Boolean);
const list = s => s.split('،').map(x => normalize(x));

/* أسماء لا تكاد تُستعمل لغير الله تعالى */
const NAMES_STRONG = new Set(list('الرحمن،الرحيم،القدوس،المهيمن،الجبار،المتكبر،الخالق،البارئ،الغفار،القهار،الوهاب،الرزاق،الغفور،القيوم،الصمد،السميع،العليم،ربنا،ربي،الرب،الاله،الإله'));
const PHRASES_STRONG = list('رب العالمين،رب العزة،رب الناس،رب الفلق،ذو الجلال والإكرام،مالك الملك،مالك يوم الدين،أحكم الحاكمين،أرحم الراحمين');
/* أسماء حسنى هي أيضاً كلمات شائعة، فلا يُحكم عليها آلياً إلا إن جاءت وحدها */
const NAMES_COMMON = new Set(list('الملك،السلام،المؤمن،العزيز،المصور،الفتاح،القابض،الباسط،الخافض،الرافع،المعز،المذل،البصير،الحكم،العدل،اللطيف،الخبير،الحليم،العظيم،الشكور،العلي،الكبير،الحفيظ،المقيت،الحسيب،الجليل،الكريم،الرقيب،المجيب،الواسع،الحكيم،الودود،المجيد،الباعث،الشهيد،الحق،الوكيل،القوي،المتين،الولي،الحميد،المحصي،المبدئ،المعيد،المحيي،المميت،الحي،الواجد،الماجد،الواحد،الأحد،القادر،المقتدر،المقدم،المؤخر،الأول،الآخر،الظاهر،الباطن،الوالي،المتعالي،البر،التواب،المنتقم،العفو،الرؤوف،المقسط،الجامع،الغني،المغني،المانع،الضار،النافع،النور،الهادي،البديع،الباقي،الوارث،الرشيد،الصبور،الأعلى،الأكرم،المولى،النصير،القريب،المبين،الشافي،الستير'));

const PROPHETS = new Set(list('آدم،إدريس،نوح،هود،إبراهيم،لوط،إسماعيل،إسحاق،إسحق،يعقوب،يوسف،أيوب،شعيب،موسى،هارون،داود،داوود،سليمان،إلياس،اليسع،يونس،زكريا،يحيى،عيسى،المسيح،محمد،أحمد،المصطفى'));
const PROPHET_PHRASES = list('ذو الكفل،ذو النون،ذا الكفل،ذا النون،النبي صالح،نبي الله صالح،سيدنا صالح،قوم صالح،ناقة صالح');
/* كلمة قبل الاسم أو بعده تدل على أن المقصود النبي نفسه */
const PROPHET_CONTEXT = new Set(list('النبي،نبي،سيدنا،الرسول،رسول،قصة،قوم،سورة،أصحاب،عصا،سفينة،صحف،ملة،أمة،شريعة،عليه'));

const SCRIPTURE_PHRASES = list('قال الله،قال تعالى،قوله تعالى،يقول الله،يقول تعالى،قال رسول الله،قال النبي،عن النبي،رواه،أخرجه،متفق عليه،صلى الله عليه وسلم،بسم الله الرحمن الرحيم،أعوذ بالله،الحمد لله رب العالمين،قل هو الله أحد،إنا أعطيناك الكوثر،إياك نعبد وإياك نستعين،اهدنا الصراط المستقيم،قل أعوذ برب،لم يلد ولم يولد');

const hasPhrase = (norm, phrase) => (' ' + norm + ' ').includes(' ' + phrase + ' ');
const isAllah = w => /^(?:[وفبتكل]|ول|فل|وب|فب)?الله$/.test(w) || /^[وف]?لله$/.test(w) || /^(?:عبد|عبيد|ذكر|نصر|فضل|سيف)?الله$/.test(w) || w === 'اللهم';

/* الأجوبة كلها: لا آيات ولا أحاديث على الصحون */
function scripture(text, quran) {
  const n = normalize(text), w = words(text);
  if (QURAN_MARKS.test(text)) return ['error', 'فيه علامات المصحف أو أقواس الآيات. لا توضع الآيات على الصحون، وموضعها لوحة السؤال.'];
  const p = SCRIPTURE_PHRASES.find(x => hasPhrase(n, x));
  if (p) return ['error', `يظهر أنه آية أو حديث (وردت فيه عبارة «${p}»). موضعه لوحة السؤال لا الصحن.`];
  if (quran && w.length >= 3) {
    const hit = quran(w);
    if (hit && hit.words >= 4) return ['error', `يطابق نصاً قرآنياً (${hit.where}). لا توضع الآيات على الصحون.`];
    if (hit) return ['warn', `يوافق كلمات متتابعة من القرآن (${hit.where}). احكم أنت: أهو آية أم كلام عادي؟`];
  }
  const marks = (String(text).match(MARKS) || []).length;
  if (w.length >= 3 && marks / Math.max(1, n.replace(/ /g, '').length) > 0.45) return ['warn', 'نص مشكول بالكامل. إن كان آية أو حديثاً فانقله إلى لوحة السؤال.'];
  if (/[«"“].+\s.+\s.+[»"”]/.test(text)) return ['warn', 'نص منقول بين علامتي تنصيص. إن كان آية أو حديثاً فانقله إلى لوحة السؤال.'];
  if (w.length >= 6) return ['warn', 'جواب طويل. تأكد أنه ليس آية أو حديثاً، واختصره إن أمكن ليتسع له الصحن.'];
  return null;
}

/* الأجوبة الخاطئة: لا لفظ الجلالة ولا أسماء الله ولا أسماء الأنبياء، لأن الصحن الخاطئ ينكسر */
function sacredOnWrong(text) {
  const n = normalize(text), w = words(text), one = w.length === 1;
  if (w.some(isAllah) || /عبد الله|عبيد الله/.test(n)) return ['error', 'فيه لفظ الجلالة، ولا يوضع على صحن ينكسر.'];
  const ph = PHRASES_STRONG.find(x => hasPhrase(n, x));
  if (ph) return ['error', `فيه من أسماء الله تعالى أو صفاته «${ph}»، ولا يوضع على صحن ينكسر.`];
  const s = w.find(x => NAMES_STRONG.has(x) || NAMES_STRONG.has(x.replace(/^[وفبك](?=ال)/, '')));
  if (s) return ['error', `فيه اسم من أسماء الله تعالى «${s}»، ولا يوضع على صحن ينكسر.`];
  const ab = w.findIndex((x, i) => (x === 'عبد' || x === 'امه') && NAMES_COMMON.has(w[i + 1]));
  if (ab >= 0) return ['error', `فيه اسم من أسماء الله تعالى «${w[ab + 1]}» بعد كلمة «${w[ab]}»، ولا يوضع على صحن ينكسر.`];
  if (one && NAMES_COMMON.has(w[0])) return ['warn', `«${text}» كلمة شائعة، وهي أيضاً من أسماء الله تعالى. احكم أنت بحسب المقصود.`];

  const pp = PROPHET_PHRASES.find(x => hasPhrase(n, x));
  if (pp) return ['error', `فيه ذكر نبي «${pp}»، ولا يوضع على صحن ينكسر.`];
  const i = w.findIndex(x => PROPHETS.has(x));
  if (i >= 0) {
    if (one || PROPHET_CONTEXT.has(w[i - 1]) || PROPHET_CONTEXT.has(w[i + 1])) return ['error', `فيه اسم نبي «${w[i]}»، ولا يوضع على صحن ينكسر.`];
    return ['warn', `فيه الاسم «${w[i]}» وهو اسم نبي، ولعل المقصود شخص آخر. احكم أنت.`];
  }
  if (one && w[0] === 'صالح') return ['warn', '«صالح» اسم نبي وصفة عادية. احكم أنت بحسب المقصود.'];
  return null;
}

/* data: محتوى questions.json. options.scenes: أسماء المشاهد. options.quran: دالة مطابقة اختيارية */
export function checkQuestions(data, { scenes = [], quran = null, minCorrect = 4, minWrong = 6 } = {}) {
  const errors = [], warnings = [], valid = [], ids = new Set(), texts = new Set();
  const arr = Array.isArray(data) ? data : data && data.questions;
  if (!Array.isArray(arr)) return { errors: [{ q: '-', message: 'الملف لا يحوي قائمة أسئلة باسم questions.' }], warnings, valid };

  arr.forEach((q, i) => {
    const name = `السؤال ${i + 1}` + (q && q.text ? ` «${q.text}»` : '');
    let bad = false;
    const err = m => { errors.push({ q: name, index: i, message: m }); bad = true; };
    const warn = m => warnings.push({ q: name, index: i, message: m });
    const say = (r, where) => { if (r) (r[0] === 'error' ? err : warn)(`${where}: ${r[1]}`); };

    if (!q || typeof q !== 'object') return err('ليس سؤالاً صحيح الصيغة.');
    if (typeof q.text !== 'string' || !q.text.trim()) err('نص السؤال مفقود.');
    else if (texts.has(normalize(q.text))) warn('نص هذا السؤال مكرر في الملف.');
    else texts.add(normalize(q.text));
    if (q.id != null) { if (ids.has(q.id)) warn(`المعرّف «${q.id}» مكرر.`); ids.add(q.id); }
    if (q.scene != null && scenes.length && !scenes.includes(q.scene)) warn(`المشهد «${q.scene}» غير معروف، وستختار اللعبة مشهداً. المتاح: ${scenes.join('، ')}.`);

    const clean = {};
    for (const [key, label, min] of [['correct', 'الصحيحة', minCorrect], ['wrong', 'الخاطئة', minWrong]]) {
      const a = q[key];
      if (!Array.isArray(a) || !a.length) { err(`قائمة الأجوبة ${label} (${key}) مفقودة أو فارغة.`); clean[key] = []; continue; }
      if (a.some(x => typeof x !== 'string' || !x.trim())) err(`في الأجوبة ${label} جواب فارغ أو ليس نصاً.`);
      clean[key] = a.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().replace(/\s+/g, ' '));
      if (clean[key].length < min) warn(`الأجوبة ${label} ${clean[key].length} فقط، والمطلوب ${min} لكل المستويات. ستقل الصحون في بعضها.`);
    }

    const seen = new Map();
    for (const [key, label] of [['correct', 'صحيح'], ['wrong', 'خاطئ']]) for (const t of clean[key]) {
      const n = normalize(t);
      if (seen.has(n)) err(seen.get(n) === key ? `الجواب «${t}» مكرر.` : `الجواب «${t}» موجود في الصحيحة والخاطئة معاً.`);
      seen.set(n, key);
      say(scripture(t, quran), `الجواب ال${label} «${t}»`);
      if (key === 'wrong') say(sacredOnWrong(t), `الجواب الخاطئ «${t}»`);
    }
    /* لا يصغر الخط عن الحد على أصغر جوال: الجواب الأطول من ذلك لا يُعرض ما دام في السؤال غيره */
    const px = new Map([...clean.correct, ...clean.wrong].map(t => [t, phonePx(t)])), short = a => a.filter(t => px.get(t) >= PLATE_TEXT.minPx);
    const keep = { correct: short(clean.correct), wrong: short(clean.wrong) }, enough = keep.correct.length >= 1 && keep.wrong.length >= 1 && keep.correct.length + keep.wrong.length >= 3;
    for (const [t, v] of px) if (v < PLATE_TEXT.minPx) warn(`الجواب «${t}»: طويل، فحجمه على أصغر جوال ${v.toFixed(1)} بكسل والحد ${PLATE_TEXT.minPx}. ${enough ? 'لن تعرضه اللعبة حتى تختصره.' : 'اختصره ليُقرأ على الجوال.'}`);
    if (!bad && (clean.correct.length < 1 || clean.wrong.length < 1 || clean.correct.length + clean.wrong.length < 3)) err('الأجوبة أقل من أن يُلعب بها: يلزم جواب صحيح وثلاثة أجوبة في المجموع.');
    if (!bad) valid.push({ ...q, text: q.text.trim(), ...(enough ? keep : clean) });
  });
  return { errors, warnings, valid };
}
