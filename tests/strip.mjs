/* شريط صور متتابعة للحظة بعينها، لفحص الحركة إطاراً إطاراً:
   node tests/strip.mjs enter|look|flip|shuffle|correct|again|wrong|wrong2|wrong3|praise|next <من> <الخطوة> <العدد> [level] [scene] [screen] [prefix] [seed]
   الأزمنة بالثواني منذ بداية اللحظة: enter الضغط على «ابدأ»، وwrong3 الخطأ الثالث وما بعده، وnext إسدال الستار على السؤال التالي. الناتج shots/<prefix>-<رقم>.png ثم تُجمع بـ sheet.py */
import { launch, open, ready, serve, SHOTS } from './lib.mjs';

const [what = 'correct', from = '0', by = '0.2', count = '12', level = 'hard', scene = 'theatre', screen = 'desktop', prefix = 'strip', seed = 'shots'] = process.argv.slice(2);
const srv = await serve(), browser = await launch();
let failed = 0;
try {
  const { page, errors } = await open(browser, srv.url, screen, `seed=${seed}&level=${level}&scene=${scene}`);
  await ready(page);
  await page.evaluate(() => { __game.manual = true; });
  await page.click('[data-act=start]');
  await page.waitForTimeout(150);
  const run = (sec, cond) => page.evaluate(([s, c]) => __game.run(s, c ? new Function('g', 'return ' + c).bind(null, __game) : null), [sec, cond || null]);
  const pick = () => run(60, 'g.machine.state === "pick"').then(() => run(0.5));
  const choose = id => page.evaluate(i => __game.choose(i), id);
  if (['look', 'flip', 'shuffle'].includes(what)) await run(30, `g.machine.state === "${what}"`);
  else if (what !== 'enter') {
    await pick();
    const ids = await page.evaluate(() => { const r = __game.match.round; return { ok: r.plates.filter(p => p.correct).map(p => p.id), no: r.plates.filter(p => !p.correct).map(p => p.id) }; });
    if (what === 'again') { await choose(ids.ok[0]); await run(0.3); await pick(); await choose(ids.ok[1]); }
    else if (what === 'praise' || what === 'next') { for (const id of ids.ok) { await run(60, 'g.machine.state === "pick"'); await choose(id); await run(0.3); } await run(30, `g.machine.state === "${what === 'next' ? 'sceneIn' : 'praise'}"`); }
    else if (what === 'wrong3') for (const id of ids.no.slice(0, 3)) { await run(60, 'g.machine.state === "pick"'); await choose(id); await run(0.05); }
    else if (what === 'wrong2') { await choose(ids.no[0]); await run(0.3); await pick(); await choose(ids.no[1]); }
    else await choose(what === 'wrong' ? ids.no[0] : ids.ok[0]);
  }
  await run(+from);
  for (let i = 0; i < +count; i++) {
    if (i) await run(+by);
    if (!await page.evaluate(() => __game.settle())) errors.push('مقطع لم يصل إلى صورته: ' + i);
    await page.screenshot({ path: `${SHOTS}${prefix}-${String(i).padStart(3, '0')}.png` });
  }
  console.log(`✓ ${count} صور`);
  if (errors.length) { failed = 1; console.log('أخطاء:\n' + [...new Set(errors)].join('\n')); }
} catch (e) { failed = 1; console.error(e); } finally { await browser.close(); srv.stop(); }
process.exit(failed);
