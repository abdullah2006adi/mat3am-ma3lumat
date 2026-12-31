/* أول الكسر: node tests/crack.mjs [scene|all] [level]
   في لحظة واحدة يحل مقطع الكسر محل الصحن الواقف. يجب ألا تُرى: المقطع يبدأ بالصحن سليماً، ثم يخرج الشق من موضع الصدمة وينتشر.
   يقيس في ثلاثة صحون (من اليسار ومن اليمين ومن الصف الآخر) كم تغيّر داخل الصحن في كل إطار منذ آخر صورة له وهو سليم:
   اللون بوسيط الفرق في كل قناة (لا تؤثر فيه الشقوق لأنها خطوط)، والشقوق بنسبة ما تغيّر كثيراً من وجه الصحن. */
import { launch, open, ready, serve } from './lib.mjs';

const ALL = ['theatre', 'kitchen', 'library', 'garden', 'palace'];
const [scene = 'all', level = 'hard'] = process.argv.slice(2);
const srv = await serve(), browser = await launch();
let bad = 0;

/* يتقدم إطاراً إطاراً حتى يبدأ كسر الصحن id، ثم يقيس أول عُشر ثانية ونصف منه */
const watch = async id => {
  const g = __game, p = g.S.plates[id], o = g.stage.cam.project(p.x, p.y, 0), v = g.stage.view, src = document.getElementById('stage'), k = src.width / (v.hw * 2);
  /* مربع داخل الصحن الواقف: لا تدخله البطاقة ولا الطاولة */
  const r = 9.4 * o.scale * k, cx = (o.x + v.hw) * k, cy = (o.y - 8.9 * 0.92 * o.scale + v.hh) * k, W = Math.round(r * 2), H = Math.round(r * 1.7);
  const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
  const grab = () => { x.drawImage(src, cx - W / 2, cy - H / 2, W, H, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
  g.every = 1; g.choose(id);
  let was = null;
  for (let i = 0; i < 900 && !p.broken; i++) { const near = p.card && p.card.rise > 0.9; if (near) await g.settle(); if (near) was = grab(); g.step(1 / 60); await null; await null; }
  if (!p.broken) return null;
  const out = [];
  for (let t = 0; t < 0.15; t += 1 / 60) {
    await g.settle();
    const now = grab(), D = [[], [], []]; let n = 0;
    for (let i = 0; i < now.length; i += 4) { let d = 0; for (let j = 0; j < 3; j++) { const e = now[i + j] - was[i + j]; D[j].push(e); d += Math.abs(e); } if (d > 90) n++; }
    out.push({ t: p.broken.t, colour: Math.max(...D.map(d => Math.abs(d.sort((a, b) => a - b)[d.length >> 1]))), part: n / D[0].length });
    g.step(1 / 60); await null; await null;
  }
  return out;
};

for (const id of scene === 'all' ? ALL : [scene]) {
  const { page, ctx, errors } = await open(browser, srv.url, 'desktop', `seed=crack&level=${level}&scene=${id}`);
  await ready(page);
  await page.evaluate(() => { __game.manual = true; });
  await page.click('[data-act=start]'); await page.waitForTimeout(700);
  await page.evaluate(() => { __game.every = 12; return __game.skin.current.later(2); });
  const pick = () => page.evaluate(() => __game.run(90, () => __game.machine.state === 'pick'));
  await pick();
  const ids = await page.evaluate(() => { const g = __game, L = g.match.round.plates.filter(p => !p.correct).map(p => g.S.plates[p.id]).sort((a, b) => a.x - b.x), a = L[0], b = L.at(-1); return [a, b, L.find(p => p !== a && p !== b && p.y !== a.y) || L[1]].map(p => p.id); });
  console.log(`— ${id}`);
  for (const [i, plate] of ids.entries()) {
    if (i) { await page.evaluate(() => { __game.every = 12; }); await pick(); await page.evaluate(() => __game.run(0.3)); }
    const at = await page.evaluate(n => { const p = __game.S.plates[n]; return `${p.x < 0 ? 'يسار' : 'يمين'}، الصف ${p.y > 30 ? 'الخلفي' : 'الأمامي'}`; }, plate), F = await page.evaluate(watch, plate);
    if (!F) { bad++; console.log(`  ✗ ${at}: لم يبدأ الكسر`); continue; }
    /* الشقوق خطوط تنتشر شيئاً فشيئاً، ثم تبدأ القطع تنفصل بعد ‎0.12‎ ث وهي ما زالت في مكانها */
    const steps = F.filter(f => f.t < 0.12).map((f, k) => f.part - (k ? F[k - 1].part : 0)), last = F.at(-1), colour = Math.max(...F.map(f => f.colour));
    const ok = colour <= 3 && F[0].part < 0.004 && last.part > 0.004 && last.part < 0.2 && Math.max(...steps) < 0.03;
    if (!ok) bad++;
    console.log(`  ${ok ? '✓' : '✗'} ${at}: فرق اللون بعد التبديل ${colour} من 255، والشقوق ${F.map(f => (f.part * 100).toFixed(1)).join(' ← ')}٪ من وجه الصحن`);
  }
  if (errors.length) { bad++; console.log('  أخطاء:\n  ' + [...new Set(errors)].join('\n  ')); }
  await ctx.close();
}
console.log(bad ? `✗ ${bad} مشكلة` : 'نجحت كل الفحوص');
await browser.close(); srv.stop(); process.exit(bad ? 1 : 0);
