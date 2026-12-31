/* الطباخ في شاشة النتيجة: node tests/result.mjs [scene] [بادئة اللقطات] [sad|proud]
   مباراتان في كل مقاس: بنقطة واحدة، ثم بالعلامة الكاملة. يدخل بتعبير يناسب النقاط، ويبقى حياً في حلقة لا يظهر موضع وصلها، ولا تغطيه البطاقة ولا يغطيها على أي مقاس. */
import { launch, open, ready, serve, SCREENS, SHOTS } from './lib.mjs';

const [scene = 'theatre', prefix = 'result', only = ''] = process.argv.slice(2);
const MOODS = [['sad', 1, 'حزين حين تقل النقاط'], ['proud', 5, 'فخور بالعلامة الكاملة']].filter(m => !only || m[0] === only);
const srv = await serve(), browser = await launch();
let bad = 0;

/* يلعب حتى النتيجة: right عدد الأسئلة التي تُجاب كاملة، وما بعدها ثلاثة أخطاء */
async function finish(page, right) {
  await page.evaluate(() => { __game.manual = true; __game.every = 12; });
  await page.click('[data-act=start]');
  await page.evaluate(async right => {
    const g = __game;
    for (let k = 0; k < 90 && g.machine.state !== 'result'; k++) {
      await g.run(90, () => g.machine.state === 'pick' || g.machine.state === 'result');
      if (g.machine.state === 'result') break;
      const want = g.match.index < right, p = g.match.round.plates.find(q => q.correct === want && q.state === 'hidden');
      g.choose(p.id); await g.run(0.2);
    }
  }, right);
  await page.waitForFunction(() => document.body.dataset.screen === 'result');
  await page.evaluate(() => { __game.every = 1; });
}

const video = () => { const c = __game.skin.current.chefClip, v = c?.reel?.v; return { mood: __game.S.chef?.mood, t: __game.S.chef?.t, shown: !!c?.visible, at: v?.currentTime, loop: c?.def.loop, fps: c?.def.fps, paused: v?.paused }; };

try {
  const one = async (screen, [mood, right, says]) => {
    const lines = [], check = (ok, text) => { lines.push(`  ${ok ? '✓' : '✗'} ${text}`); if (!ok) bad++; };
    const { page, ctx, errors } = await open(browser, srv.url, screen, `seed=res&level=easy&scene=${scene}`);
    await ready(page);
    await finish(page, right);
    /* من أجاب السؤال الأخير كاملاً يبقى الطباخ معه من لحظتها، ولا يخرج ثم يعود */
    const stayed = await page.evaluate(() => __game.S.chef?.t ?? 0);
    check(mood === 'proud' ? stayed > 2 : stayed < 1, mood === 'proud' ? `حاضر منذ آخر سؤال (${stayed.toFixed(1)} ث)` : `يدخل مع النتيجة (${stayed.toFixed(1)} ث)`);
    await page.waitForTimeout(400);                                   /* ظهور البطاقة */
    await page.evaluate(() => __game.run(0.3)); await page.evaluate(() => __game.settle());
    await page.screenshot({ path: `${SHOTS}${prefix}-${mood}-${screen}-in.png` });
    await page.evaluate(() => __game.run(2.2)); await page.evaluate(() => __game.settle());
    const a = await page.evaluate(video);
    check(a.mood === mood + '_idle' && a.shown, `الطباخ حاضر بتعبير ${says} (${a.mood})`);
    const box = await page.evaluate(() => {
      const p = document.querySelector('#result .panel').getBoundingClientRect(), m = document.getElementById('mute').getBoundingClientRect(), g = __game, v = g.stage.view;
      const x = innerWidth * (1 - g.skin.chefWidth(g.S.chef.mood));
      const cut = [...document.querySelectorAll('#result button:not([hidden]), #resList li, #resTitle')].filter(e => e.getBoundingClientRect().right > p.right + 1 || e.getBoundingClientRect().left < p.left - 1).length;
      return { left: p.left, right: p.right, width: p.width, chef: x, mute: m.right, muteBottom: m.bottom, top: p.top, cut, px: innerWidth / (2 * v.hw) };
    });
    check(box.right <= box.chef + 4, `البطاقة تنتهي عند ${box.right.toFixed(0)}، والطباخ يبدأ عند ${box.chef.toFixed(0)}`);
    check(box.left >= box.mute || box.top >= box.muteBottom, `البطاقة لا تغطي زر الصوت (${box.left.toFixed(0)} بعد ${box.mute.toFixed(0)})`);
    check(box.cut === 0, `كل ما في البطاقة داخلها، وعرضها ${box.width.toFixed(0)}`);
    await page.screenshot({ path: `${SHOTS}${prefix}-${mood}-${screen}.png` });
    if (screen === 'desktop') {
      /* الوصلة: آخر صورة في الحلقة وأول صورة فيها، بجانب فرق صورتين متتاليتين في وسطها */
      const clip = { x: Math.round(box.chef) + 4, y: 130, width: 1920 - Math.round(box.chef) - 8, height: 900 };
      const at = async t => { await page.evaluate(async t => { __game.S.chef.t = t; __game.step(0); await __game.settle(); }, t); return page.screenshot({ clip }); };
      const L = a.loop, F = 1 / a.fps, end = await at(L[1] - F * 0.5), start = await at(L[1] + F * 0.5), m0 = await at(3), m1 = await at(3 + F);
      const [seam, mid] = await page.evaluate(async list => {
        const px = async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
        const d = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
        const [p, q, r, s] = await Promise.all(list.map(px)); return [d(p, q), d(r, s)];
      }, [end, start, m0, m1].map(b => b.toString('base64')));
      check(seam < Math.max(1.1, mid * 1.5), `الوصلة لا تُرى: فرقها ${seam.toFixed(2)} من 255، وفرق صورتين متتاليتين وهو يرمش ${mid.toFixed(2)}`);
      /* بالزمن الحقيقي: يدور دون أن يقف */
      await page.evaluate(t => { __game.S.chef.t = t; __game.manual = false; }, a.loop[1] - 1.3);
      const seen = [];
      for (let i = 0; i < 24; i++) { await page.waitForTimeout(150); seen.push(await page.evaluate(video)); }
      const still = seen.slice(1).filter((v, i) => v.at === seen[i].at).length;
      check(seen.every(v => v.shown) && still <= 2, `يعمل بالزمن الحقيقي حول الوصلة (${still} من ${seen.length} قراءة بلا تقدم)`);
      check(seen.at(-1).at > L[0] && seen.at(-1).at < L[1], `عاد إلى أول الحلقة: ${seen.at(-1).at.toFixed(2)} ث`);
    }
    await page.evaluate(() => { __game.manual = false; });
    await page.click('#result [data-act=again]');
    await page.waitForFunction(() => __game.machine.state === 'look', null, { timeout: 15000 });
    check(await page.evaluate(() => !__game.S.chef), 'يغيب حين تبدأ مباراة جديدة');
    check(!errors.length, 'بلا أخطاء' + (errors.length ? ': ' + [...new Set(errors)].join(' | ') : ''));
    await ctx.close();
    console.log(`— ${screen} ${mood}\n${lines.join('\n')}`);
  };
  const jobs = Object.keys(SCREENS).flatMap(x => MOODS.map(m => [x, m]));
  const next = async () => { for (let j; (j = jobs.shift());) await one(...j).catch(e => { bad++; console.error(j[0], j[1][0], e.message); }); };
  await Promise.all([next(), next(), next()]);
} catch (e) { bad++; console.error(e); } finally { await browser.close(); srv.stop(); }
console.log(bad ? `فشل ${bad}` : 'نجحت كل الفحوص');
process.exit(bad ? 1 : 0);
