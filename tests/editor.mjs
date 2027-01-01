/* شاشة «تعديل الأسئلة»: node tests/editor.mjs [مجلد فيه ملفات إكسل للتجربة]
   الفتح، والكتابة، وزر (+)، والحذف والتراجع، ورفض السؤال الناقص، والحفظ وبقاؤه بعد إعادة التحميل، واللعب به،
   والتصدير إلى إكسل ثم قراءته، واللصق من إكسل، واستعادة الأصل. وكل ملف في المجلد يجب أن يعطي السؤالين نفسيهما. */
import { readdirSync, readFileSync } from 'node:fs';
import { launch, open, ready, serve, SHOTS } from './lib.mjs';

const dir = process.argv[2], browser = await launch(), srv = await serve();
let bad = 0;
const t = (ok, what, info) => { console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) bad++; };
const plain = a => JSON.stringify(a.map(q => [q.text, q.correct, q.wrong]));
const WANT = [
  { text: 'من ألوان الطيف', correct: ['أحمر', 'أزرق', 'أخضر', 'بنفسجي'], wrong: ['أسود', 'أبيض', 'بني', 'رمادي', 'وردي', 'ذهبي'] },
  { text: 'من الأعداد الزوجية', correct: ['2', '4', '16', '100'], wrong: ['3', '5', '7', '9', '11', '13'] },
];

const { page, errors, ctx } = await open(browser, srv.url, 'laptop');
await ready(page);
const original = JSON.parse(readFileSync(new URL('../game/questions.json', import.meta.url), 'utf8')).questions;
const cards = () => page.evaluate(() => [...document.querySelectorAll('.card')].map(c => ({ text: c.querySelector('textarea').value, correct: [...c.querySelectorAll('.correct input')].map(i => i.value).filter(Boolean), wrong: [...c.querySelectorAll('.wrong input')].map(i => i.value).filter(Boolean) })));
const note = () => page.evaluate(() => (document.getElementById('editNote').hidden ? '' : document.querySelector('#editNote p').textContent));
const screen = () => page.evaluate(() => document.body.dataset.screen);
const notes = name => page.locator('#editNote button', { hasText: name });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('suhoon.questions'))?.questions || null);

/* ---------- الفتح والكتابة ---------- */
await page.screenshot({ path: SHOTS + 'edit-start.png' });
await page.click('#editBtn');
t(plain(await cards()) === plain(original), 'تُفتح القائمة وفيها أسئلة اللعبة', await cards());
await page.waitForTimeout(400); await page.screenshot({ path: SHOTS + 'edit-laptop.png' });
await page.click('.plus');
t((await cards()).length === original.length + 1 && await page.evaluate(() => document.activeElement === [...document.querySelectorAll('.card textarea')].at(-1)), 'زر (+) يضيف سؤالاً فارغاً والمؤشر في خانته');
await page.keyboard.type('من ألوان علم السعودية'); await page.keyboard.press('Enter');
for (const w of ['الأخضر', 'الأبيض']) { await page.keyboard.type(w); await page.keyboard.press('Enter'); }
t(JSON.stringify((await cards()).at(-1)) === JSON.stringify({ text: 'من ألوان علم السعودية', correct: ['الأخضر', 'الأبيض'], wrong: [] }), 'الكتابة وزر «إدخال» ينقل بين الخانات', (await cards()).at(-1));
await page.click('#editSave');
t(await screen() === 'edit' && /لم يُحفظ/.test(await note()) && !(await saved()), 'السؤال الناقص لا يُحفظ والسبب يظهر', await note());
await page.screenshot({ path: SHOTS + 'edit-bad.png' });
for (const w of ['الأحمر', 'الأزرق', 'الأسود', 'الأصفر', 'خطأ']) { await page.locator('.card').last().locator('.wrong .more').click(); await page.keyboard.type(w); }
t(JSON.stringify((await cards()).at(-1).wrong) === JSON.stringify(['الأحمر', 'الأزرق', 'الأسود', 'الأصفر', 'خطأ']), 'زر (+) في آخر السطر يضيف إجابة', (await cards()).at(-1));
await page.locator('.card').last().locator('.wrong input').last().fill(''); await page.keyboard.press('Tab'); await page.waitForTimeout(350);
t(await page.locator('.card').last().locator('.wrong input').count() === 4, 'مسح نص الإجابة يحذفها');
const wide = await page.evaluate(() => [...document.querySelectorAll('.chip input')].filter(i => i.scrollWidth > i.clientWidth + 1).map(i => i.value));
t(!wide.length, 'كل خانة تتسع لنصها كاملاً', wide);
await page.locator('.card').first().locator('.del').click();
t((await cards()).length === original.length && /حُذف/.test(await note()), 'زر الحذف', await note());
await notes('تراجع').click();
t(plain((await cards()).slice(0, original.length)) === plain(original), 'التراجع يعيد السؤال إلى مكانه', await cards());

/* ---------- الحفظ واللعب ---------- */
await page.click('#editSave');
t(await screen() === 'start' && (await saved())?.length === original.length + 1, 'يُحفظ ويعود إلى البداية', await screen());
await page.reload(); await ready(page); await page.click('#editBtn');
t((await cards()).at(-1).text === 'من ألوان علم السعودية', 'يبقى بعد إعادة فتح اللعبة');
while ((await cards()).length > 1) await page.locator('.card').first().locator('.del').click();
await page.click('#editSave'); await page.evaluate(() => { __game.manual = true; }); await page.click('[data-act=start]'); await page.waitForTimeout(200);
await page.evaluate(() => __game.run(60, () => __game.machine.state === 'look')); await page.evaluate(() => __game.run(1));
const play = await page.evaluate(() => ({ text: __game.match?.round.question.text, rounds: __game.match?.rounds.length, plates: __game.match?.round.plates.map(p => p.text) }));
t(play.text === 'من ألوان علم السعودية' && play.rounds === 1 && play.plates.includes('الأخضر') && play.plates.length === 6, 'اللعبة تعرض السؤال المكتوب على صحونها', play);
await page.waitForTimeout(300); await page.evaluate(() => __game.step(0)); await page.screenshot({ path: SHOTS + 'edit-play.png' });
await page.reload(); await ready(page); await page.click('#editBtn');

/* ---------- استعادة الأصل والتصدير ---------- */
await page.click('#editReset'); await page.waitForFunction(() => /الأصلية/.test(document.querySelector('#editNote p')?.textContent));
t(plain(await cards()) === plain(original), 'استعادة الأسئلة الأصلية');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#editExport')]), out = SHOTS + 'export.xlsx'; await dl.saveAs(out);
t(dl.suggestedFilename() === 'أسئلة مطعم المعلومات.xlsx', 'اسم الملف المُنزَّل', dl.suggestedFilename());
await page.setInputFiles('#editFile', out); await notes('استبدال').click();
t(plain(await cards()) === plain(original), 'ما يُصدَّر إلى إكسل يُقرأ كما هو', await cards());
await page.click('#editSave'); t((await saved()) === null, 'العودة إلى الأصل لا تحجب الأسئلة التي تُنشر لاحقاً');
await page.click('#editBtn');

/* ---------- ملفات إكسل ---------- */
for (const f of dir ? readdirSync(dir).filter(f => /\.(xlsx|xls|csv)$/.test(f)) : []) {
  await page.evaluate(() => { document.getElementById('editNote').hidden = true; });
  await page.setInputFiles('#editFile', `${dir}/${f}`); await page.waitForFunction(() => { const n = document.getElementById('editNote'); return !n.hidden && !/يُقرأ/.test(n.textContent); });
  const say = await note();
  if (f === 'bad.xlsx') { t(/لم أجد|تالف|ليس ملف/.test(say), 'ملف ليس جدولاً: ' + say); continue; }
  if (f.endsWith('.xls')) { t(/صيغة قديمة/.test(say), 'الصيغة القديمة: رسالة واضحة', say); continue; }
  if (f === 'headers.xlsx') await page.screenshot({ path: SHOTS + 'edit-import.png' });
  await notes('استبدال').click(); const got = await cards();
  t(plain(got) === plain(WANT), `ملف ${f}`, got);
}
await page.evaluate(w => {
  const box = document.querySelector('.card textarea'), d = new DataTransfer(); d.setData('text/plain', w.map(q => [q.text, ...q.correct, ...q.wrong].join('\t')).join('\r\n') + '\r\n');
  box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
}, WANT);
await notes('استبدال').click(); t(plain(await cards()) === plain(WANT), 'لصق الصفوف من إكسل', await cards());
/* ---------- المشاركة: رابط من جهاز المعلم يُفتح على جوال الطالب ---------- */
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
await page.click('#editShare'); await notes('نسخ').click(); await page.waitForFunction(() => /نُسخ/.test(document.getElementById('editNote').textContent));
const link = await page.evaluate(() => navigator.clipboard.readText());
t(/^https:\/\/[\w./-]+\/#q=[\w-]+$/.test(link) && link === await page.locator('#editNote input').inputValue(), 'زر «مشاركة» ينسخ الرابط', link);
await page.screenshot({ path: SHOTS + 'edit-share.png' });
await page.locator('.card').first().locator('.wrong input').first().fill('بنفسجي');
t(!(await note()), 'تعديل القائمة يخفي الرابط القديم', await note());
await page.click('#editShare'); t(/لا يُشارك/.test(await note()), 'السؤال الذي فيه خطأ لا يُشارك', await note());
{
  const hash = link.slice(link.indexOf('#')), s = await open(browser, srv.url, 'phone', hash); await ready(s.page); await s.page.waitForTimeout(1200);
  const start = await s.page.evaluate(() => ({ edit: document.getElementById('editBtn').checkVisibility(), kept: localStorage.getItem('suhoon.questions') }));
  await s.page.screenshot({ path: SHOTS + 'edit-student.png' });
  await s.page.evaluate(() => { __game.manual = true; }); await s.page.click('[data-act=start]'); await s.page.waitForTimeout(200);
  await s.page.evaluate(() => __game.run(60, () => __game.machine.state === 'look'));
  const asked = await s.page.evaluate(() => __game.match.rounds.map(r => [r.question.text, r.question.correct, r.question.wrong]));
  t(JSON.stringify(asked) === plain(WANT), 'الطالب يلعب بأسئلة الرابط', asked);
  t(!start.edit && start.kept === null, 'زر التعديل لا يظهر للطالب، ولا تتغير أسئلة جهازه', start);
  await Promise.all([s.page.waitForNavigation(), s.page.evaluate(h => { location.hash = h; }, hash.slice(0, -9))]);      /* رابط آخر في الصفحة نفسها، وهو مقطوع */
  await s.page.waitForFunction(() => document.body.dataset.screen === 'error');
  t(/ناقص/.test(await s.page.textContent('#errText')), 'الرابط المقطوع: رسالة واضحة بدل أسئلة أخرى'); await s.page.waitForTimeout(400); await s.page.screenshot({ path: SHOTS + 'edit-cut.png' });
  errors.push(...s.errors.filter(e => !/رابط الأسئلة ناقص/.test(e))); await s.ctx.close();
}
await page.click('#editCancel'); const still = await screen(); await page.click('#editCancel');
t(still === 'edit' && await screen() === 'start' && (await saved()) === null, 'الخروج دون حفظ يحتاج إلى ضغطتين');
await ctx.close();

/* ---------- المقاسات ---------- */
for (const [name, s] of Object.entries({ phone: 'phone', small: 'small', upright: { width: 390, height: 844, dpr: 2, touch: true }, desktop: 'desktop' })) {
  const p = await open(browser, srv.url, s); await ready(p.page);
  await p.page.evaluate(() => document.getElementById('editBtn').click()); await p.page.waitForTimeout(450);
  const m = await p.page.evaluate(() => {
    const l = document.getElementById('editList'), b = l.getBoundingClientRect(), k = e => { const r = document.querySelector(e).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; };
    return { list: Math.round(b.height), side: l.scrollWidth - l.clientWidth, seen: ['#editSave', '#editCancel', '#editShare', '#editImport', '#editExport'].every(k), rotate: getComputedStyle(document.getElementById('rotate')).display };
  });
  t(m.list > 150 && m.side <= 0 && m.seen && m.rotate === 'none', `المقاس ${name}: القائمة ${m.list} بكسل`, m);
  await p.page.screenshot({ path: SHOTS + `edit-${name}.png` }); if (name !== 'upright') { await p.page.evaluate(() => document.getElementById('editCancel').click()); await p.page.waitForTimeout(450); await p.page.screenshot({ path: SHOTS + `edit-start-${name}.png` }); }
  errors.push(...p.errors); await p.ctx.close();
}
t(!errors.length, 'لا أخطاء في المتصفح', [...new Set(errors)].slice(0, 4));
await browser.close(); srv.stop();
console.log(bad ? `إخفاقات: ${bad}` : 'نجحت كل الفحوص'); process.exit(bad ? 1 : 0);
