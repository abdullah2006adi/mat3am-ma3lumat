/* الوضعان في المتصفح: الاختيار من شاشة البداية، ثم لعبة كاملة بلا أخطاء. node tests/modes-play.mjs [shots]
   shots: لقطات شاشة البداية ولوحة «مخصص» على كل مقاس في shots/ */
import { SHOTS, launch, open, ready, serve } from './lib.mjs';

const srv = await serve(), browser = await launch(), shots = process.argv[2] === 'shots';
let bad = 0;
const t = (ok, what, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); };
const answers = (w, n, i) => Array.from({ length: n }, (_, k) => `${w} ${k + 1}${'أبتثجحخدذر'[i]}`);
const list = (n, c, w) => JSON.stringify({ version: 1, questions: Array.from({ length: n }, (_, i) => ({ id: 'q' + i, text: `سؤال التجربة رقم ${i + 1}`, correct: answers('صواب', c, i), wrong: answers('خطأ', w, i) })) });
const saved = value => p => p.addInitScript(v => { if (!localStorage.getItem('suhoon.questions')) localStorage.setItem('suhoon.questions', v); }, value);

/* يلعب إلى النتيجة، ويسجل لكل سؤال مشهده وصحونه ومستواه وما قد يتراكب من بطاقات الأجوبة */
const play = page => page.evaluate(async () => {
  const g = __game, out = { rounds: [], lap: [] }; let round = null; const lying = new Map();
  g.manual = true; g.every = 20;
  document.querySelector('.screen.on [data-act=start]').click();
  for (let n = 0; n < 60 * 900 && g.machine.state !== 'result'; n++) {
    while (g.skin.loading) await new Promise(f => setTimeout(f, 10));
    const st = g.machine.state, m = g.match;
    if (m && st === 'pick') {
      if (m.round !== round) { round = m.round; lying.clear(); out.rounds.push({ scene: g.S.scene, plates: round.plates.length, need: round.need, look: round.level.look, swap: round.level.swap, time: round.plan.duration, text: round.question.text }); }
      const p = round.plates.find(q => q.correct && q.state === 'hidden');
      if (p && g.input.resolve) g.choose(p.id);
    }
    g.step(1 / 60, n % g.every === 0); for (let k = 0; k < 6; k++) await null;
    if (n % 10 === 0) {
      const C = [...g.stage.views].filter(([, w]) => w.card && w.card.alpha > 0.5).map(([a, w]) => ({ id: a.id, x: w.card.x, y: w.card.y, w: w.card.w * w.card.scale.x / 2, h: w.card.h * w.card.scale.x / 2 }));
      for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
        const a = C[i], b = C[j], k = a.id + '-' + b.id, on = Math.abs(a.x - b.x) < a.w + b.w - 3 && Math.abs(a.y - b.y) < a.h + b.h - 3;
        lying.set(k, on ? (lying.get(k) || 0) + 1 : 0); if (lying.get(k) === 3) out.lap.push(`${out.rounds.length}: ${k}`);
      }
    }
  }
  return { ...out, state: g.machine.state, score: g.match.score, max: g.match.max, listed: document.querySelectorAll('#resList li').length };
});

async function gradual() {
  const { page, ctx, errors } = await open(browser, srv.url, 'laptop', 'seed=modes', saved(list(10, 4, 6)));
  await ready(page); await page.click('.level[data-level=gradual]');
  const r = await play(page), order = ['kitchen', 'theatre', 'library', 'garden', 'palace'];
  t(r.state === 'result' && r.score === r.max && r.max === 4 * 2 + 4 * 3 + 2 * 4 && r.listed === 10, 'متدرج: عشرة أسئلة إلى النتيجة، والعلامة 28 من 28', r);
  t(r.rounds.every((q, i) => q.scene === order[i % 5]), 'متدرج: المشاهد من الأول إلى الخامس مرتين', r.rounds.map(q => q.scene));
  t(r.rounds.map(q => q.plates).join() === '6,6,6,6,8,8,8,8,10,10', 'متدرج: 4 سهلة ثم 4 متوسطة ثم 2 صعبة', r.rounds.map(q => q.plates));
  t(r.rounds.every((q, i) => q.text.endsWith(' ' + (i + 1))), 'متدرج: الأسئلة بترتيب القائمة');
  t(!r.lap.length && !errors.length, 'متدرج: لا خطأ ولا بطاقات متراكبة', [r.lap, errors]);
  await ctx.close();
}

async function custom() {
  const { page, ctx, errors } = await open(browser, srv.url, 'phone', 'seed=modes', saved(list(5, 5, 5)));
  await ready(page); await page.click('.level[data-level=custom]');
  const on = k => page.evaluate(key => document.querySelector(`.opt[data-${key}][aria-checked=true]`).dataset[key], k);
  t(await on('plates') === '8' && await on('correct') === '3', 'مخصص: يبدأ باختيار معقول');
  for (const s of ['[data-plates="10"]', '[data-correct="5"]', '[data-speed=fast]', '[data-shuffle="15"]']) await page.click('.opt' + s);
  t(await page.evaluate(() => document.querySelector('#customNote').textContent) === '', 'مخصص: لا تنبيه والإجابات تكفي');
  await page.reload(); await ready(page);
  const about = await page.evaluate(() => [document.querySelector('.level[aria-checked=true]').dataset.level, document.querySelector('.level[data-level=custom] span').textContent]);
  t(about[0] === 'custom' && about[1].startsWith('10') && about[1].includes('5'), 'مخصص: يبقى اختياره بعد إعادة الفتح', about);
  const r = await play(page);
  t(r.state === 'result' && r.score === 25 && r.max === 25, 'مخصص: لعبة كاملة، والعلامة 25 من 25', r);
  t(r.rounds.length === 5 && r.rounds.every(q => q.plates === 10 && q.need === 5 && q.time === 15 && q.swap === 0.38), 'مخصص: 10 صحون و5 صحيحة وسريعة و15 ثانية', r.rounds);
  t(!r.lap.length && !errors.length, 'مخصص: لا خطأ ولا بطاقات متراكبة', [r.lap, errors]);
  await ctx.close();
}

async function look(screen) {
  const { page, ctx } = await open(browser, srv.url, screen, 'seed=modes', saved(list(5, 4, 6)));
  await ready(page); await page.waitForTimeout(600);
  const out = () => page.evaluate(() => [...document.querySelectorAll('.screen.on :is(button,h1,h2,p,b,span)')].filter(e => e.offsetWidth && (() => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON'; })()).map(e => e.textContent.trim().slice(0, 30)));
  const a = await out(); await page.screenshot({ path: `${SHOTS}modes-${screen}-start.png` });
  await page.click('.level[data-level=custom]'); await page.click('.opt[data-plates="10"]'); await page.waitForTimeout(500);
  const b = await out(); await page.screenshot({ path: `${SHOTS}modes-${screen}-custom.png` });
  t(!a.length && !b.length, `${screen}: لا شيء خارج الشاشة`, [a, b]);
  await ctx.close();
}

try { await Promise.all(shots ? ['desktop', 'laptop', 'ipad', 'phone', 'small'].map(look) : [gradual(), custom()]); } catch (e) { bad++; console.log('✗', e.message); } finally { await browser.close(); srv.stop(); }
process.exit(bad ? 1 : 0);
