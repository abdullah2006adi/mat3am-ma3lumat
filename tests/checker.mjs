/* اختبار فاحص الأسئلة: ما يجب رفضه، وما يجب التنبيه عليه، وما يجب ألا يعترض عليه. */
import { readFileSync } from 'node:fs';
import { checkQuestions, normalize } from '../game/src/core/questions-check.js';
import { SCENE_ORDER } from '../game/settings.js';

let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const C = ['أ ب', 'ج د', 'هـ و', 'ز ح'], W = ['خطأ١', 'خطأ٢', 'خطأ٣', 'خطأ٤', 'خطأ٥'];
const run = (correct, wrong) => checkQuestions({ questions: [{ text: 'سؤال', correct, wrong }] }, { scenes: SCENE_ORDER });
const verdict = (text, side) => {
  const r = side === 'wrong' ? run(C, [...W, text]) : run([...C.slice(0, 3), text], [...W, 'خطأ٦']);
  return r.errors.length ? 'error' : r.warnings.length ? 'warn' : 'ok';
};
const expect = (want, side, texts) => { for (const t of texts) { const v = verdict(t, side); ok(v === want, `«${t}» على صحن ${side === 'wrong' ? 'خاطئ' : 'صحيح'}: النتيجة ${v} والمتوقع ${want}`); } };

/* يُرفض على الصحن الخاطئ */
expect('error', 'wrong', ['الله', 'عبد الله', 'عبدالله', 'التوكل على الله', 'لله', 'بالله', 'الحمد لله', 'الرَّحْمٰن', 'عبد الرحمن', 'عبد العزيز', 'القدوس', 'رب العالمين', 'ذو الجلال والإكرام',
  'موسى', 'مُوسَى', 'عيسى عليه السلام', 'محمد', 'إبراهيم', 'ابراهيم', 'قوم لوط', 'سورة يوسف', 'النبي صالح', 'ذو الكفل', 'النبي سليمان']);
/* يحتاج إلى حكم */
expect('warn', 'wrong', ['السلام', 'الكبير', 'الأحد', 'يوسف بن تاشفين', 'محمد الفاتح', 'صالح']);
/* كلام عادي لا اعتراض عليه */
expect('ok', 'wrong', ['ربيع الأول', 'جمادى الأولى', 'بر الوالدين', 'رفع اليدين', 'اللهو', 'العمل الصالح', 'صلة الرحم', 'الأذان', 'سورة النور', 'رب الأسرة', 'المؤمنون', 'هودج', 'الربا', 'الملكة']);
/* الآيات والأحاديث مرفوضة على كل الصحون */
for (const s of ['correct', 'wrong']) expect('error', s, ['﴿قل هو الله أحد﴾', 'قال تعالى كذا', 'قال رسول الله ﷺ كذا', 'الحمد لله رب العالمين', 'متفق عليه']);
/* لفظ الجلالة في جواب صحيح جائز بحسب القاعدة */
expect('ok', 'correct', ['الإيمان بالله', 'ذكر الله', 'توحيد الله']);
expect('warn', 'correct', ['أن تقول خيراً أو تصمت عن الكلام', 'الاستسقاءاتالطويلة', 'القرنبيط الأبيض المسلوق جيداً', 'الكهرومغناطيسية']);
expect('ok', 'correct', ['التسبيح بعد الصلاة', 'التمر الهندي البارد', 'النوم المستغرق']);
/* الجواب الأطول من الحد لا يصل إلى اللعبة، إلا إن لم يبق غيره */
const long = 'القرنبيط الأبيض المسلوق جيداً', other = 'المشمش الدمشقي المجفف اللذيذ';
ok(!run([...C, long], [...W, 'خطأ٦']).valid[0].correct.includes(long), 'الجواب الطويل يُستبعد');
ok(run([long], [other, long + ' جداً']).valid[0].correct.length === 1, 'سؤال كل أجوبته طويلة يبقى صالحاً');

/* أخطاء البنية */
ok(run(C, ['خطأ١', 'خطأ١', 'خ', 'ح', 'ج', 'ث']).errors.some(e => e.message.includes('مكرر')), 'تكرار الجواب');
ok(run(C, ['أ ب', ...W]).errors.some(e => e.message.includes('معاً')), 'جواب في القائمتين');
ok(run(['الأذان', 'ب', 'ج', 'د'], ['الاذان', ...W]).errors.length > 0, 'التكرار يُكشف مع اختلاف الهمزة');
ok(run([], W).errors.length > 0 && run([], W).valid.length === 0, 'قائمة فارغة');
ok(run(C.slice(0, 2), W.slice(0, 3)).warnings.length >= 2 && run(C.slice(0, 2), W.slice(0, 3)).valid.length === 1, 'أجوبة قليلة: تنبيه لا رفض');
ok(checkQuestions({}).errors.length === 1 && checkQuestions(null).errors.length === 1 && checkQuestions({ questions: [null, 5, 'x'] }).errors.length === 3, 'ملف تالف لا يُسقط اللعبة');
ok(normalize('مُوسَىٰ') === normalize('موسى') && normalize('الصـــلاة') === normalize('الصلاة'), 'التوحيد');

/* ملف الأسئلة الحقيقي */
const r = checkQuestions(JSON.parse(readFileSync(new URL('../game/questions.json', import.meta.url), 'utf8')), { scenes: SCENE_ORDER });
for (const e of [...r.errors, ...r.warnings]) console.log('  •', e.q, e.message);
ok(!r.errors.length && r.valid.length === 5, 'ملف الأسئلة سليم');
console.log(`${bad ? '✗' : '✓'} فاحص الأسئلة: ${n} حالة، ${bad} خطأ`);
process.exit(bad ? 1 : 0);
