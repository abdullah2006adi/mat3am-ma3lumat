/* الحجم والسرعة: node tests/speed.mjs [scene] [size|speed|pace|saver|cost]
   الحجم: ما يُحمَّل حتى شاشة البداية، ثم ما يزيد حتى نهاية أول سؤال. الحد 10 ميغابايت لكل منهما، والميغابايت مليون بايت كما يعدّها المتصفح.
   ملفات النص تُحسب مضغوطة كما يرسلها GitHub Pages، والصور والمقاطع والأصوات كما هي.
   السرعة: لعب بالزمن الحقيقي بسرعة شاشة هذا الجهاز، مع إبطاء المعالج لمحاكاة جهاز أضعف، وعدّ الإطارات المتأخرة في كل مرحلة.
   الخفض: هل تنزل الجودة وحدها على جهاز ضعيف، وتبقى كاملة إن كان المتصفح هو من يقف عند 30 إطاراً؟
   الكلفة: زمن المعالج وزمن كرت الشاشة لكل إطار، في كل درجة أداء. بها يُقدَّر حال كرت أضعف.
   القياس لا معنى له وكرت الشاشة مشغول ببرنامج آخر، ولا يغني عن جهاز حقيقي. */
import { gzipSync } from 'node:zlib';
import { context, launch, open, ready, serve } from './lib.mjs';

const [scene = 'theatre', only = ''] = process.argv.slice(2);
const browser = await launch(), srv = await serve();
const wait = ms => new Promise(f => setTimeout(f, ms)), MB = b => (b / 1e6).toFixed(2);
let failed = 0;
const say = (ok, t) => { console.log(`${ok ? '✓' : '✗'} ${t}`); if (!ok) failed++; };

async function size(screen) {
  const { page, ctx } = await open(browser, srv.url, screen, `seed=size&level=hard&scene=${scene}`), files = new Map();
  /* يُحسب الحجم من الخادم مباشرة: مقاطع الفيديو تُطلب كاملة مرة واحدة */
  page.on('request', r => files.set(r.url(), r.url()));
  await page.reload(); await ready(page); await wait(400);
  const weigh = async set => {
    let s = 0;
    for (const u of set) if (u.startsWith('http')) { const b = Buffer.from(await (await fetch(u)).arrayBuffer()); s += /\.(m?js|css|json|html)$|\/$/.test(new URL(u).pathname) ? gzipSync(b).length : b.length; }
    return s;
  };
  const first = [...files.keys()], a = await weigh(first);
  await page.evaluate(() => { __game.manual = true; document.querySelector('[data-act=start]').click(); });
  await wait(100); await page.evaluate(() => __game.run(60, () => __game.machine.state === 'pick')); await page.evaluate(() => __game.skin.current.films); await wait(300);
  const rest = [...files.keys()].filter(u => !first.includes(u)), b = await weigh(rest);
  say(a <= 1e7, `${screen}: التحميل الأول ${MB(a)} م.ب في ${first.length} ملفاً`);
  say(b <= 1e7, `${screen}: ما يزيد في المشهد ${MB(b)} م.ب في ${rest.length} ملفاً`);
  await ctx.close();
}

async function speed(screen, slow, need, level = 'hard') {
  const { page, ctx, errors } = await open(browser, srv.url, screen, `seed=speed&level=${level}&scene=${scene}`);
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await ready(page);
  const r = await page.evaluate(async () => {
    const g = __game, T = {}, sleep = ms => new Promise(f => setTimeout(f, ms)); let last = 0, on = true, wrong = true;
    const loop = t => { if (!on) return; requestAnimationFrame(loop); if (last) { const a = g.S.plates.find(p => p.hero), k = g.machine.state === 'pick' || !a ? g.machine.state : 'تقديم'; (T[k] ||= []).push(t - last); } last = t; };
    document.querySelector('[data-act=start]').click(); requestAnimationFrame(loop);
    const t0 = performance.now();
    while (performance.now() - t0 < 75000 && g.machine.state !== 'result') {
      if (g.machine.state === 'pick' && g.input.resolve) { const P = g.match.round.plates, x = P.find(p => p.state === 'hidden' && p.correct !== wrong) || P.find(p => p.state === 'hidden'); wrong = !wrong; g.choose(x.id); if (g.match.round.found >= 2) break; }
      await sleep(120);
    }
    on = false;
    const out = {}; for (const [k, v] of Object.entries(T)) { v.sort((a, b) => a - b); const s = v.reduce((a, b) => a + b, 0); out[k] = { n: v.length, fps: 1000 * v.length / s, late: v.filter(x => x > 21).length / v.length, max: v[v.length - 1] }; }
    return { out, px: g.renderer.canvas.width + '×' + g.renderer.canvas.height };
  });
  console.log(`— ${screen}، معالج أبطأ ×${slow}، ${r.px} بكسل`);
  for (const [k, v] of Object.entries(r.out)) say(v.n < 20 || (v.fps >= need && v.fps < 260), `  ${k.padEnd(10)} ${v.fps.toFixed(1)} إطاراً في الثانية، وما فاته موعده ${(v.late * 100).toFixed(1)}٪، وأطولها ${v.max.toFixed(0)} م.ث`);
  for (const e of [...new Set(errors)].slice(0, 3)) say(false, e.slice(0, 200));
  await ctx.close();
}

/* الصفحة كما يفتحها اللاعب، بلا وضع الاختبار. الجهاز الضعيف: كل إطار ينتظر 45 م.ث */
async function pace() {
  const slow = () => { const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); while (performance.now() - a < 45); }); };
  const cap = () => { const raf = requestAnimationFrame.bind(window), q = []; let next = 0; const tick = t => { if (t >= next - 3) { next = Math.max(next + 1000 / 30, t); for (const f of q.splice(0)) f(t); } raf(tick); }; raf(tick); window.requestAnimationFrame = f => q.push(f); };
  for (const [name, init, good] of [
    ['جهاز ضعيف: ينزل إلى أخف درجة', slow, w => w.length === 2 && w[1][1] < 0.82 && w[1][0] < 4],
    ['سقف 30 من المتصفح: تعود الجودة كاملة', cap, w => w.at(-1)[1] === 1 && w.length > 1 && w.at(-1)[0] < 8],
    ['جهاز سريع: لا يتغير شيء', () => {}, w => w.length === 1],
  ]) {
    const ctx = await context(browser, 'phone'), page = await ctx.newPage(); await page.addInitScript(init);
    await page.goto(`${srv.url}?seed=pace&scene=${scene}`);
    await page.waitForFunction(() => document.body.dataset.screen === 'start', null, { timeout: 40000 });
    const w = [], t0 = Date.now(); let full = 0;
    while (Date.now() - t0 < 9000) { const s = await page.evaluate(() => document.getElementById('stage').width); full ||= s; if (s / full !== w.at(-1)?.[1]) w.push([(Date.now() - t0) / 1000, s / full]); await wait(80); }
    say(good(w), `${name} (${w.map(([t, k]) => `${t.toFixed(1)} ث: ${Math.round(k * 100)}٪ من العرض`).join('، ')})`);
    await ctx.close();
  }
}

/* توفير البطارية: كم مرة تُرسم الشاشة في الثانية؟ الجوال: كل إطاراته وهو يقيس نفسه، ثم 30 والمشهد ساكن، ثم كلها حين يبدأ اللعب. والكمبيوتر كلها دائماً */
async function saver(screen) {
  const ctx = await context(browser, screen), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, raf = requestAnimationFrame.bind(window), C = globalThis.__count = { all: 0, drawn: 0 }; let hit = false;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced']) { const f = P[k]; P[k] = function (...a) { hit = true; return f.apply(this, a); }; }
    const tick = () => { C.all++; if (hit) C.drawn++; hit = false; raf(tick); }; raf(tick);
  });
  await page.goto(`${srv.url}?seed=saver&level=easy&scene=${scene}`);
  await page.waitForFunction(() => document.body.dataset.screen === 'start', null, { timeout: 40000 });
  const rate = async sec => { const a = await page.evaluate(() => ({ ...__count, t: performance.now() })); await wait(sec * 1000); const b = await page.evaluate(() => ({ ...__count, t: performance.now() })), s = (b.t - a.t) / 1000; return { drawn: (b.drawn - a.drawn) / s, all: (b.all - a.all) / s }; };
  await wait(1000); const early = await rate(3); await wait(5500); const calm = await rate(3);
  await page.click('[data-act=start]'); await wait(1500); const play = await rate(3);
  await page.click('#pauseBtn'); await wait(1800); const held = await rate(2);
  const show = r => `${r.drawn.toFixed(0)}/${r.all.toFixed(0)}`, busy = r => r.drawn > Math.min(50, r.all * 0.9), slow = r => r.drawn > 24 && r.drawn < 36;
  say(!errors.length && busy(early) && busy(play) && (screen === 'desktop' ? busy(calm) && busy(held) : slow(calm) && slow(held)), `${screen}: رسوم الثانية من إطاراتها: أول شاشة البداية ${show(early)}، ثم ${show(calm)}، اللعب ${show(play)}، الإيقاف ${show(held)} ${errors.slice(0, 2)}`);
  await ctx.close();
}

/* زمن الإطار نفسه. المعالج: زمن الخطوة كاملة. الكرت: يُرسم الإطار أربعين مرة ثم تُقرأ نقطة واحدة، فلا تعود إلا وقد أتم الكرت رسمها كلها */
async function cost(screen, level = 'hard') {
  const { page, ctx, errors } = await open(browser, srv.url, screen, `seed=speed&level=${level}&scene=${scene}`);
  await ready(page);
  const rows = await page.evaluate(async () => {
    const g = __game, gl = g.renderer.gl, px = new Uint8Array(4), out = [];
    g.manual = true;
    const med = v => v.sort((a, b) => a - b)[v.length >> 1];
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const take = async (name, n = 24, K = 40) => {
      for (const q of [0, 1, 2]) {
        g.setQuality(q); const c = [], u = [];
        for (let i = 0; i < n; i++) {
          let a = performance.now(); g.step(1 / 240); c.push(performance.now() - a); sync();
          a = performance.now(); for (let k = 0; k < K; k++) g.renderer.render({ container: g.stage.root }); sync();
          if (i > 4) u.push((performance.now() - a) / K);
          await new Promise(f => setTimeout(f, 0));
        }
        out.push({ name, q, cpu: med(c), gpu: med(u), px: g.renderer.canvas.width + '×' + g.renderer.canvas.height });
      }
      g.setQuality(0);
    };
    document.querySelector('[data-act=start]').click(); await new Promise(f => setTimeout(f, 200));
    await g.run(30, () => g.machine.state === 'look'); await g.run(1); await take('نظر');
    await g.run(30, () => g.machine.state === 'shuffle'); await g.run(1.5); await take('خلط');
    await g.run(60, () => g.machine.state === 'pick'); await g.run(0.5);
    const P = g.match.round.plates;
    g.choose(P.find(p => p.correct).id); await g.run(2.4); await take('صب'); await g.run(20, () => g.machine.state === 'pick'); await g.run(0.5);
    g.choose(P.find(p => !p.correct).id); await g.run(3.0); await take('طباخ');
    return out;
  });
  console.log(`— ${screen}: زمن الإطار بالملّي ثانية (معالج / كرت)`);
  for (const n of [...new Set(rows.map(r => r.name))]) console.log('  ' + n.padEnd(6) + rows.filter(r => r.name === n).map(r => `درجة ${r.q} [${r.px}]: ${r.cpu.toFixed(2)} / ${r.gpu.toFixed(2)}`).join('   '));
  for (const e of [...new Set(errors)].slice(0, 3)) say(false, e.slice(0, 200));
  await ctx.close();
}

const all = !only;
if (all || only === 'size') { await size('desktop'); await size('phone'); }
if (all || only === 'speed') { await speed('desktop', 1, 58); await speed('ipad', 2, 58); await speed('phone', 4, 30); }
if (all || only === 'pace') await pace();
if (all || only === 'saver') await Promise.all([saver('phone'), saver('desktop')]);
if (all || only === 'cost') { await cost('desktop'); await cost('ipad'); await cost('phone'); }
await browser.close(); srv.stop();
process.exit(failed ? 1 : 0);
