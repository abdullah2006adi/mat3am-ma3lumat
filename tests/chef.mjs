/* الطباخ أثناء اللعب بتعابيره الأربعة: node tests/chef.mjs [scene|all] [screen|all] [بادئة اللقطات]
   ثلاثة أخطاء في سؤال واحد (حزين، ثم غاضب، ثم خائب)، ثم سؤال بلا خطأ (فخور، من اليمين مرة ومن اليسار مرة).
   يقيس كل ستّ عُشر ثانية: من أي جهة دخل، وألا يغطي الصحن المكسور ولا نص السؤال، وأن تخلو الشاشة منه في أول المقطع وآخره. */
import { launch, open, ready, serve, SCREENS, SHOTS } from './lib.mjs';

const ALL = ['theatre', 'kitchen', 'library', 'garden', 'palace'];
const [scene = 'theatre', screen = 'desktop', prefix = 'chef'] = process.argv.slice(2);
const srv = await serve(), browser = await launch();
const PEAK = { sad: 1.9, angry: 1.5, disappointed: 1.5, proud: 2.0 };       /* أوضح لحظة في كل تعبير، بالثواني */
let bad = 0;

/* قناع الطباخ وحده بربع الدقة، ومستطيلا نص السؤال والصحن المكسور بالوحدات نفسها */
const probe = () => {
  const g = __game, st = g.stage, v = st.view, k = 0.25, W = Math.round(v.hw * 2 * k), H = Math.round(v.hh * 2 * k);
  const grab = () => { g.renderer.render({ container: st.root }); const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(g.renderer.canvas, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
  const kids = st.root.children, was = kids.map(c => c.renderable);
  kids.forEach(c => { c.renderable = c === st.chefLayer; });
  const a = grab(); st.chefLayer.renderable = false; const b = grab();
  kids.forEach((c, i) => { c.renderable = was[i]; });
  g.renderer.render({ container: st.root });
  const on = i => Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]) > 30;
  const box = (x0, y0, x1, y1) => { let n = 0; for (let y = Math.max(0, Math.round((y0 + v.hh) * k)); y < Math.min(H, (y1 + v.hh) * k); y++) for (let x = Math.max(0, Math.round((x0 + v.hw) * k)); x < Math.min(W, (x1 + v.hw) * k); x++) if (on(y * W + x)) n++; return n; };
  let left = 0, right = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(y * W + x)) { if (x < W / 2) left++; else right++; }
  const q = st.qText, tw = q.width / 2, th = q.height / 2, plates = g.S.plates.filter(p => p.broken || p.card), hit = {};
  const text = g.S.board.show > 0.5 ? box(q.x - tw, q.y - th, q.x + tw, q.y + th) : 0;
  const p = g.S.plates.find(q => q.broken && q.broken.t < 9 && q === window.__last), o = p && g.stage.cam.project(p.x, p.y, 0);
  const plate = o ? box(o.x - 13 * o.scale, o.y - 24 * o.scale, o.x + 13 * o.scale, o.y + 6 * o.scale) : 0;
  return { left, right, text, plate, t: g.S.chef?.t };
};

async function one(id, size) {
  const lines = [], check = (ok, text) => { lines.push(`  ${ok ? '✓' : '✗'} ${text}`); if (!ok) bad++; };
  const { page, ctx, errors } = await open(browser, srv.url, size, `seed=chef&level=hard&scene=${id}`);
  await ready(page);
  await page.evaluate(() => { __game.manual = true; });
  await page.click('[data-act=start]'); await page.waitForTimeout(150);
  await page.evaluate(() => { __game.every = 12; return __game.skin.current.later(2); });
  const until = cond => page.evaluate(c => __game.run(90, new Function('g', 'return ' + c).bind(null, __game)), cond);
  const watch = async (mood, side) => {
    if (!await until('!!g.S.chef')) { check(false, `${mood}: لم يدخل`); return; }
    const seen = []; let shot = false;
    const name = await page.evaluate(() => __game.S.chef.mood);
    for (;;) {
      await page.evaluate(() => __game.settle());
      const s = await page.evaluate(probe); seen.push(s);
      if (!shot && s.t >= PEAK[mood] - 0.03) { shot = true; await page.screenshot({ path: `${SHOTS}${prefix}-${id}-${size}-${mood}.png` }); }
      await page.evaluate(() => { __game.every = 1; return __game.run(0.0999, () => !__game.S.chef); });
      if (!await page.evaluate(() => !!__game.S.chef)) break;
    }
    const wrong = seen.filter(s => (side > 0 ? s.left : s.right) > 0).length, most = Math.max(...seen.map(s => (side > 0 ? s.right : s.left)));
    check(name === mood && most > 2000, `${mood}: دخل بتعبيره (${name})، وبقي ${seen.at(-1).t.toFixed(1)} ث`);
    check(wrong === 0, `${mood}: من الجهة ${side > 0 ? 'اليمنى' : 'اليسرى'} وحدها`);
    check(seen.every(s => s.plate === 0), `${mood}: لا يغطي الصحن المكسور (${Math.max(...seen.map(s => s.plate))})`);
    check(seen.every(s => s.text === 0), `${mood}: لا يبلغ نص السؤال (${Math.max(...seen.map(s => s.text))})`);
    /* يدخل ويخرج من طرف الشاشة: لا يظهر فجأة ولا يختفي فجأة */
    const step = Math.max(...seen.slice(0, 1).map(s => s.left + s.right)) / most;
    check(step < 0.02, `${mood}: أول ظهوره عند الطرف (${(step * 100).toFixed(1)}٪ من جسمه)`);
    await page.evaluate(() => { __game.every = 12; });
  };
  for (const [i, mood] of ['sad', 'angry', 'disappointed'].entries()) {
    await until('g.machine.state === "pick"');
    const side = await page.evaluate(i => {
      const g = __game, L = g.match.round.plates.filter(p => !p.correct && p.state === 'hidden').map(p => g.S.plates[p.id]).sort((a, b) => a.x - b.x), a = i === 1 ? L[0] : L.at(-1);
      window.__last = a; g.choose(a.id); return a.x > 0 ? -1 : 1;
    }, i);
    await watch(mood, side);
  }
  for (let k = 0; k < 12; k++) {
    await until('g.machine.state === "pick" || g.machine.state === "praise"');
    const done = await page.evaluate(() => { const g = __game; if (g.machine.state === 'praise') return true; g.choose(g.match.round.plates.find(p => p.correct && p.state === 'hidden').id); return false; });
    if (done) break;
    await page.evaluate(() => __game.run(0.2));
  }
  await watch('proud', await page.evaluate(() => (__game.match.index % 2 ? -1 : 1)));
  check(!errors.length, 'بلا أخطاء' + (errors.length ? ': ' + [...new Set(errors)].join(' | ').slice(0, 400) : ''));
  await ctx.close();
  console.log(`— ${id} ${size}\n${lines.join('\n')}`);
}

try {
  const jobs = (scene === 'all' ? ALL : scene.split(',')).flatMap(id => (screen === 'all' ? Object.keys(SCREENS) : screen.split(',')).map(size => [id, size]));
  const next = async () => { for (let j; (j = jobs.shift());) await one(...j).catch(e => { bad++; console.error(j.join(' '), e.message); }); };
  await Promise.all([next(), next(), next()]);
} catch (e) { bad++; console.error(e); } finally { await browser.close(); srv.stop(); }
console.log(bad ? `فشل ${bad}` : 'نجحت كل الفحوص');
process.exit(bad ? 1 : 0);
