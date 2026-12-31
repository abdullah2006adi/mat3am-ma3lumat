/* لقطات لكل حالات اللعبة: node tests/shots.mjs [level] [scene] [screen] [prefix]
   الزمن يُدفع يدوياً، فاللقطات نفسها تتكرر كل مرة. */
import { launch, open, ready, serve, SHOTS } from './lib.mjs';

const [level = 'hard', scene = '', screen = 'desktop', prefix = 'p'] = process.argv.slice(2);
const srv = await serve(), browser = await launch();
let failed = 0;
try {
  const { page, errors } = await open(browser, srv.url, screen, `seed=shots&level=${level}${scene ? '&scene=' + scene : ''}`);
  await ready(page);
  const still = () => page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  const snap = async n => { await still(); if (!await page.evaluate(() => (__game.manual ? __game.settle() : true))) errors.push('مقطع لم يصل إلى صورته: ' + n); await page.screenshot({ path: `${SHOTS}${prefix}-${n}.png` }); console.log('✓', n); };
  const run = (sec, cond) => page.evaluate(([s, c]) => __game.run(s, c ? new Function('g', 'return ' + c).bind(null, __game) : null), [sec, cond || null]);
  await page.waitForTimeout(400);
  await snap('00-start');
  await page.evaluate(() => { __game.manual = true; });
  await page.click('[data-act=start]');
  await page.waitForTimeout(150);
  await run(20, 'g.machine.state === "look"'); await run(1.2);
  await snap('01-look');
  await run(20, 'g.machine.state === "flip"'); await run(0.42);
  await snap('02-flip');
  await run(20, 'g.machine.state === "shuffle"'); await run(1.25);
  await snap('03-shuffle');
  await run(30, 'g.machine.state === "pick"'); await run(0.85);
  await snap('04-pick');
  const ids = await page.evaluate(() => { const r = __game.match.round; return { ok: r.plates.filter(p => p.correct).map(p => p.id), no: r.plates.filter(p => !p.correct).map(p => p.id) }; });
  const choose = id => page.evaluate(i => __game.choose(i), id);
  await choose(ids.ok[0]); await run(1.0); await snap('05-correct');
  await run(0.75); await snap('06-card');
  await run(0.62); await snap('07-pour');
  await run(0.75); await snap('08-present');
  await run(10, 'g.machine.state === "pick"'); await run(0.5);
  await choose(ids.no[0]); await run(1.0); await snap('09-wrong');
  await run(0.75); await snap('10-break');
  await run(1.45); await snap('11-chef');
  await run(10, 'g.machine.state === "pick"'); await run(0.4);
  await choose(ids.no[1]); await run(3.0); await snap('12-angry');
  await run(10, 'g.machine.state === "pick"'); await choose(ids.no[2]);
  await run(12, 'g.machine.state === "reveal"'); await run(1.6); await snap('13-reveal');
  /* إلى النتيجة: بقية الأسئلة بلا أخطاء */
  for (let k = 0; k < 40; k++) {
    await run(60, 'g.machine.state === "pick" || g.machine.state === "result"');
    const next = await page.evaluate(() => (__game.machine.state === 'result' ? -1 : __game.match.round.plates.find(p => p.correct && p.state === 'hidden')?.id ?? -2));
    if (next === -1) break;
    if (next >= 0) await choose(next);
    await run(0.2);
  }
  await page.waitForTimeout(500);
  await snap('14-result');
  if (errors.length) { failed = 1; console.log('أخطاء:\n' + [...new Set(errors)].join('\n')); }
} catch (e) { failed = 1; console.error(e); } finally { await browser.close(); srv.stop(); }
process.exit(failed);
