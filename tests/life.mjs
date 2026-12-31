/* الظروف الصعبة: node tests/life.mjs [scene] [filter]
   تدوير الجهاز، والخروج إلى تطبيق آخر مع ضياع سياق الرسوم، وأخف درجة رسم، وإنترنت بطيء ومتقطع ومعلّق، ومشهد لا يصل، وانقطاع المقاطع كلها،
   وحفظ كتم الصوت، والتضمين داخل درس معزول، وأطول النصوص وأقصرها والتشكيل، ورابط بخيارات غريبة، وسرعة الاستجابة للمؤشر والضغط.
   كل فحص في صفحة مستقلة، وتجري معاً. */
import { context, launch, open, ready, serve, SHOTS, SOFT } from './lib.mjs';

const [scene = 'theatre', filter = ''] = process.argv.slice(2);
const browser = await launch(), srv = await serve();
const wait = ms => new Promise(f => setTimeout(f, ms));
let failed = 0;

/* حالة اللعبة كما يراها اللاعب */
const look = page => page.evaluate(() => ({
  state: __game.machine.state, paused: __game.clock.paused, hide: __game.S.hideInk, now: __game.clock.now, screen: document.body.dataset.screen,
  rotate: !document.getElementById('rotate').hidden, busy: document.getElementById('busy').classList.contains('on'), audio: __game.audio.ctx?.state,
}));
const until = (page, state) => page.evaluate(s => __game.run(60, () => __game.machine.state === s), state);
const manual = (page, on) => page.evaluate(v => { __game.manual = v; }, on);
/* ينتهي ظهور الشاشات واختفاؤها قبل المقارنة: زمنها حقيقي، لا زمن اللعبة */
const calm = page => page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => null))).then(() => null));
const start = async page => { await manual(page, true); await page.click('[data-act=start]'); await wait(120); };

/* لعبة من سؤالين في مشهدين، وroute يتحكم في وصول ملفات الثاني */
async function twoScenes(route) {
  const c = await context(browser, 'laptop'), p = await c.newPage(), errs = [], next = scene === 'palace' ? 'theatre' : 'palace';
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text()); });
  const q = (text, scene) => ({ text, scene, correct: ['التفاح', 'الموز', 'العنب'], wrong: ['الجزر', 'الخيار', 'البصل', 'الثوم', 'الكوسا'] });
  await p.route('**/two.json', r => r.fulfill({ json: { questions: [q('من الفواكه', scene), q('ما ينبت على الشجر', next)] } }));
  await p.route(`**/assets/${next}/**`, route);
  await p.goto(`${srv.url}?test=1&seed=life&level=easy&questions=two.json`); await ready(p); await start(p);
  return { p, c, errs };
}
const finish = async p => { for (let i = 0; i < 2; i++) { await until(p, 'pick'); await p.evaluate(async () => { __game.choose(__game.match.round.plates.find(x => x.correct && x.state === 'hidden').id); await __game.run(0.5); }); } };

const TESTS = {
  async 'تدوير الجهاز'(t) {
    const { page, errors, ctx } = await open(browser, srv.url, 'phone', `seed=life&level=easy&scene=${scene}`);
    await ready(page); await start(page); await until(page, 'look'); await page.evaluate(() => __game.run(1)); await manual(page, false);
    await page.setViewportSize({ width: 390, height: 844 }); await wait(700);
    const a = await look(page);
    t(a.rotate && a.paused && a.hide, 'الوضع الرأسي يطلب التدوير ويوقف الوقت ويخفي الأجوبة', a);
    await page.screenshot({ path: SHOTS + `life-${scene}-rotate.png` });
    await page.setViewportSize({ width: 844, height: 390 }); await wait(700);
    const b = await look(page);
    t(!b.rotate && b.paused && b.screen === 'pause' && b.now === a.now, 'العودة أفقياً تُبقي الإيقاف حتى يضغط اللاعب «متابعة»', b);
    await page.click('[data-act=resume]'); await wait(500);
    const c = await look(page), size = await page.evaluate(() => { const k = document.getElementById('stage').getBoundingClientRect(); return [k.width, k.height]; });
    t(!c.paused && !c.hide && c.now > b.now && c.now - b.now < 1.5, 'اللعبة تكمل من حيث توقفت دون قفزة في الزمن', [b.now, c.now]);
    t(size[0] === 844 && size[1] === 390, 'اللوحة تملأ الشاشة بعد التدوير', size);
    return { errors, ctx };
  },

  async 'الخروج إلى تطبيق آخر'(t) {
    /* متصفح مستقل: ضياع سياق الرسوم قد يصيب بقية الصفحات */
    const own = await launch(), { page, errors } = await open(own, srv.url, 'phone', `seed=life&level=medium&scene=${scene}`), ctx = own;
    await ready(page); await start(page); await until(page, 'shuffle'); await page.evaluate(() => __game.run(1.5)); await manual(page, false); await wait(300);
    const hide = v => page.evaluate(h => { Object.defineProperty(document, 'hidden', { get: () => h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await hide(true); await wait(600);
    await calm(page);
    const a = await look(page);
    t(a.paused && a.audio === 'suspended', 'الوقت والصوت يقفان عند الخروج', a);
    await manual(page, true); await page.evaluate(() => __game.step(0)); await page.screenshot({ path: SHOTS + `life-${scene}-before.png` });
    /* الجوال قد يسحب ذاكرة الرسوم من التطبيق المخفي */
    const lost = await page.evaluate(async () => {
      const gl = __game.renderer.gl, x = gl.getExtension('WEBGL_lose_context'); if (!x) return 'لا يدعمه المتصفح';
      x.loseContext(); await new Promise(f => setTimeout(f, 300)); const was = gl.isContextLost(); x.restoreContext(); await new Promise(f => setTimeout(f, 500));
      return was && !gl.isContextLost();
    });
    t(lost === true, 'سياق الرسوم ضاع ثم عاد', lost);
    await hide(false); await wait(300); await calm(page); await page.evaluate(() => __game.step(0)); await page.screenshot({ path: SHOTS + `life-${scene}-after.png` });
    const diff = await page.evaluate(async ([a, b]) => {
      const load = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(422, 195), g = c.getContext('2d'); g.drawImage(i, 0, 0, 422, 195); return g.getImageData(0, 0, 422, 195).data; };
      const [x, y] = await Promise.all([load(a), load(b)]); let s = 0; for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]); return s / x.length;
    }, await Promise.all(['before', 'after'].map(async n => (await import('node:fs/promises')).readFile(`${SHOTS}life-${scene}-${n}.png`, 'base64'))));
    t(diff < 1.5, 'الصورة بعد عودة الرسوم مطابقة لما قبلها', diff.toFixed(2) + ' من 255');
    const b = await look(page);
    t(b.paused && b.screen === 'pause', 'تبقى متوقفة حتى يعود اللاعب ويضغط «متابعة»', b);
    await manual(page, false); await page.click('[data-act=resume]'); await wait(900);
    const c = await look(page), amb = await page.evaluate(() => !!__game.audio.amb && __game.audio.duck.gain.value > 0.9);
    t(!c.paused && c.now > b.now && c.audio === 'running' && amb, 'تستأنف بصوتها وأجوائها', { ...c, amb });
    return { errors: errors.filter(e => !/CONTEXT_LOST|context lost/i.test(e)), ctx };
  },

  async 'ضياع الرسوم بعد الكسر'(t) {
    const own = await launch(), { page, errors } = await open(own, srv.url, 'phone', `seed=life&level=hard&scene=${scene}`);
    await ready(page); await start(page); await until(page, 'pick');
    const wrong = () => page.evaluate(() => { __game.choose(__game.match.round.plates.find(x => !x.correct && x.state === 'hidden').id); return __game.run(0.3); });
    const shot = async n => { await page.evaluate(() => __game.settle()); await page.screenshot({ path: `${SHOTS}life-${scene}-${n}.png` }); };
    /* الكسر الأول يكتمل كما في اللعب، ثم يضيع سياق الرسوم والفيديو مشغول بغيره */
    await wrong(); await page.evaluate(() => __game.run(2.4)); await page.evaluate(() => __game.settle()); await until(page, 'pick'); await page.evaluate(() => __game.run(1.5)); await shot('shards');
    const done = await page.evaluate(async () => {
      const x = __game.renderer.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(f => setTimeout(f, 300)); x.restoreContext(); await new Promise(f => setTimeout(f, 500));
      return !__game.renderer.gl.isContextLost();
    });
    await shot('shards-back');
    const diff = await page.evaluate(async ([a, b]) => {
      const load = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(844, 390), g = c.getContext('2d'); g.drawImage(i, 0, 0, 844, 390); return g.getImageData(0, 0, 844, 390).data; };
      const [x, y] = await Promise.all([load(a), load(b)]); let m = 0;
      for (let ty = 0; ty < 390; ty += 30) for (let tx = 0; tx < 840; tx += 30) { let s = 0; for (let j = ty; j < ty + 30; j++) for (let i = tx; i < tx + 30; i++) s += Math.abs(x[(j * 844 + i) * 4] - y[(j * 844 + i) * 4]); m = Math.max(m, s / 900); }
      return m;
    }, await Promise.all(['shards', 'shards-back'].map(async n => (await import('node:fs/promises')).readFile(`${SHOTS}life-${scene}-${n}.png`, 'base64'))));
    t(done && diff < 3, `القطع المكسورة تعود كما كانت (أكبر فرق في مربع ${diff.toFixed(2)} من 255)`, diff);
    /* جهاز لا يلحق بالفيديو: خطآن آخران بلا انتظار. لا يبقى صحن مكسور واقفاً كأنه سليم */
    for (let i = 0; i < 2; i++) { await until(page, 'pick'); await wrong(); }
    await until(page, 'reveal'); await page.evaluate(() => __game.run(1));
    const [cut, bad] = await page.evaluate(() => { let c = 0, n = 0; for (const [a, w] of __game.stage.views) if (a.broken && w.view.clip?.cut) { c++; if (w.view.clip.last < 0.9 && w.view.clip.u.uFade > 0.01) n++; } return [c, n]; });
    await shot('shards-slow');
    t(bad === 0, `صحن لم يكتمل مقطع كسره يتلاشى ولا يبقى سليماً (${cut} مقاطع قُطعت)`, bad);
    return { errors: errors.filter(e => !/CONTEXT_LOST|context lost/i.test(e)), ctx: own };
  },

  async 'أخف درجة'(t) {
    /* الجوال الضعيف يرى الصورة نفسها: اللحظة الواحدة بالدرجة الكاملة، ثم بأخف درجة، ثم بالكاملة من جديد */
    const { page, errors, ctx } = await open(browser, srv.url, 'phone', `seed=life&level=hard&scene=${scene}`);
    await ready(page); await start(page);
    const shot = async q => { await page.evaluate(async v => { __game.setQuality(v); __game.step(0); await __game.settle(); }, q); return (await page.screenshot({ scale: 'css' })).toString('base64'); };
    /* أكبر فرق في مربع 30×30 بكسل، من 255، على الألوان الثلاثة */
    const far = (a, b) => page.evaluate(async s => {
      const load = async x => { const i = new Image(); i.src = 'data:image/png;base64,' + x; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return { d: g.getImageData(0, 0, i.width, i.height).data, w: i.width, h: i.height }; };
      const [x, y] = await Promise.all(s.map(load)); let m = 0;
      for (let ty = 0; ty + 30 <= x.h; ty += 30) for (let tx = 0; tx + 30 <= x.w; tx += 30) { let k = 0; for (let j = ty; j < ty + 30; j++) for (let i = tx; i < tx + 30; i++) for (let c = 0; c < 3; c++) k += Math.abs(x.d[(j * x.w + i) * 4 + c] - y.d[(j * x.w + i) * 4 + c]); m = Math.max(m, k / 2700); }
      return +m.toFixed(1);
    }, [a, b]);
    const choose = ok => page.evaluate(async o => { __game.choose(__game.match.round.plates.find(p => p.state === 'hidden' && p.correct === o).id); await __game.run(3); await __game.settle(); }, ok);
    for (const [name, go] of [['النظر', async () => { await until(page, 'look'); await page.evaluate(() => __game.run(1)); }], ['التقديم', async () => { await until(page, 'pick'); await choose(true); }], ['الطباخ', async () => { await until(page, 'pick'); await choose(false); }]]) {
      await go(); await calm(page); const [a, b, c] = [await shot(0), await shot(2), await shot(0)], [light, back] = [await far(a, b), await far(a, c)];
      t(light < 20 && back < 1.5, `${name}: الصورة نفسها (أكبر فرق ${light} من 255، وبعد العودة إلى الدرجة الكاملة ${back})`, [light, back]);
    }
    t(await page.evaluate(() => !__game.stage.ground.isCachedAsTexture), 'بعد العودة تتحرك أضواء الخلفية كل إطار');
    return { errors, ctx };
  },

  async 'إنترنت بطيء'(t) {
    const slow = await serve(['--slow', '4']);
    try {
      const t0 = Date.now(), ctx = await context(browser, 'phone'), page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => { const log = window.__bar = []; setInterval(() => { const v = +document.getElementById('bar')?.style.getPropertyValue('--p') || 0; if (!log.length || log.at(-1)[1] !== v) log.push([performance.now(), v]); }, 50); });
      await page.goto(`${slow.url}?test=1&seed=life&level=easy&scene=${scene}`, { waitUntil: 'commit' });
      await wait(1500);
      t(await page.evaluate(() => document.body?.dataset.screen === 'loading' && !!document.querySelector('#loading.on p')?.offsetWidth), 'شاشة التحميل ظاهرة أثناء الانتظار');
      await page.waitForFunction(() => globalThis.__game?.ready || document.body.dataset.screen === 'error', null, { timeout: 60000, polling: 100 });
      const first = (Date.now() - t0) / 1000;
      /* الشريط يمشي مع ما يصل: لا يتراجع، ولا يقف، ولا يقفز. عدد خطواته يتبع عدد ملفات المشهد، فلا يُحاسَب عليه */
      const bar = await page.evaluate(() => { let back = 0, stall = 0, jump = 0; for (let i = 1; i < __bar.length; i++) { if (__bar[i][1] < __bar[i - 1][1]) back++; if (i > 1) stall = Math.max(stall, __bar[i][0] - __bar[i - 1][0]); jump = Math.max(jump, __bar[i][1] - __bar[i - 1][1]); } return { back, stall: Math.round(stall), jump: +jump.toFixed(2), steps: __bar.length, end: __bar.at(-1)[1] }; });
      t(!bar.back && bar.stall < 2000 && bar.jump < 0.25 && bar.end > 0.99, `شريط التحميل يتقدم مع ما يصل (${bar.steps} خطوة، أكبرها ${Math.round(bar.jump * 100)}٪، وأطول وقوف ${(bar.stall / 1000).toFixed(1)} ث)`, bar);
      await page.click('[data-act=start]');
      let busy = false; const t1 = Date.now();
      while (Date.now() - t1 < 45000) { const s = await look(page); busy ||= s.busy; if (s.state === 'question' || s.state === 'look') break; await wait(200); }
      const s = await look(page);
      t(s.state === 'question' || s.state === 'look', `شاشة البداية بعد ${first.toFixed(1)} ث على 4 ميغابت، ثم السؤال بعد ${((Date.now() - t1) / 1000).toFixed(1)} ث من الضغط`, s);
      t(!s.busy, busy ? 'ظهر مؤشر الانتظار ثم اختفى' : 'لم يحتج إلى مؤشر انتظار', s);
      return { errors, ctx };
    } finally { slow.stop(); }
  },

  async 'إنترنت متقطع'(t) {
    const c = await context(browser, 'laptop'), p = await c.newPage(), errs = [], tried = new Map();
    p.on('pageerror', e => errs.push(e.message));
    /* يسقط أول طلب من كل ملف */
    await p.route(/\.(webp|mp4|json)$/, r => { const u = r.request().url(), n = (tried.get(u) || 0) + 1; tried.set(u, n); return n === 1 ? r.abort('connectionreset') : r.continue(); });
    await p.goto(`${srv.url}?test=1&seed=life&level=easy&scene=${scene}`); await ready(p);
    await start(p); const ok = await until(p, 'look');
    const clips = await p.evaluate(async () => { const s = __game.skin.current, r = [...await s.films, ...await s.later(2)]; return [r.filter(q => q.status === 'fulfilled').length, Object.keys(s.reels).length]; });
    t(ok && clips[0] === clips[1] && clips[1] > 0, `كل ملف سقط مرة ثم وصل (${tried.size} ملفاً، ${clips[1]} مقاطع)`, clips);
    return { errors: errs, ctx: c };
  },

  async 'اتصال معلّق'(t) {
    /* جوال ينتقل من شبكة إلى أخرى: طلبات لا يأتيها جواب ولا خطأ */
    const c = await context(browser, 'phone'), p = await c.newPage(), errs = [], seen = new Set(); let hung = 0;
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/\.(webp|mp4|json)$/, r => { const u = r.request().url(); if (seen.has(u)) return r.continue(); seen.add(u); if (seen.size % 3) return r.continue(); hung++; });
    const t0 = Date.now();
    await p.goto(`${srv.url}?test=1&seed=life&level=easy&scene=${scene}`);
    const ok = await p.waitForFunction(() => globalThis.__game?.ready || document.body.dataset.screen === 'error', null, { timeout: 60000, polling: 100 }).then(() => p.evaluate(() => !!__game.ready), () => false);
    t(ok && hung > 5, `${hung} طلباً لم يُجب، فقُطعت وأُعيدت، وظهرت شاشة البداية بعد ${((Date.now() - t0) / 1000).toFixed(0)} ث`, { ok, hung });
    return { errors: errs, ctx: c };
  },

  async 'مشهد لا يصل'(t) {
    /* انقطع النت بين سؤالين: يكمل اللاعب في المشهد الحاضر */
    const { p, c, errs } = await twoScenes(r => r.abort('internetdisconnected'));
    await finish(p); await until(p, 'look');
    const s = await p.evaluate(() => ({ at: __game.skin.current.id, index: __game.match.index, screen: document.body.dataset.screen, rows: [...new Set(__game.match.round.slots.map(x => x.y))], cover: !!__game.skin.cover }));
    await p.evaluate(() => __game.run(1)); await p.evaluate(() => __game.settle()); await p.screenshot({ path: SHOTS + `life-${scene}-stay.png` });
    t(s.at === scene && s.index === 1 && s.screen === 'play' && s.rows.includes(s.cover ? 72 : 60), 'السؤال التالي يجري في المشهد الحاضر، وصحونه على مقاسه', s);
    await finish(p); await p.evaluate(() => __game.run(60, () => __game.machine.state === 'result')); await wait(200);
    const end = await p.evaluate(() => [document.body.dataset.screen, document.getElementById('resScore').textContent]);
    t(end[0] === 'result' && +end[1] === 4, 'وتكتمل اللعبة بنقاطها', end);
    return { errors: errs, ctx: c };
  },

  async 'الخروج أثناء التحميل'(t) {
    /* مشهد متأخر، واللاعب يخرج إلى البداية وهو ينتظره، ثم يصل المشهد بعد خروجه */
    let open; const gate = new Promise(f => { open = f; }), { p, c, errs } = await twoScenes(async r => { await gate; await r.continue().catch(() => {}); });
    await finish(p); await p.evaluate(async () => { for (let i = 0; i < 3000 && !__game.skin.loading; i++) { __game.step(1 / 60); for (let k = 0; k < 8; k++) await null; } }); await manual(p, false); await wait(200);
    const waits = await p.evaluate(() => __game.skin.loading);
    await p.click('#pauseBtn'); await wait(100); await p.click('[data-act=quit]'); await wait(900);
    const a = await look(p); open(); await wait(1800);
    const b = await p.evaluate(() => ({ screen: document.body.dataset.screen, state: __game.machine.state, at: __game.skin.current.id, veil: __game.S.veil, plates: __game.S.plates.length, idle: __game.S.idle, board: __game.S.board.show }));
    t(waits && a.screen === 'start' && b.screen === 'start' && b.state === 'start' && b.at === scene && b.veil === 0 && b.plates >= 3 && b.idle === 1 && b.board === 0, 'شاشة البداية تبقى كما هي حين يصل المشهد متأخراً', { waits, a, b });
    await start(p); const again = await until(p, 'look');
    t(again, 'وتبدأ لعبة جديدة بعدها', again);
    return { errors: errs, ctx: c };
  },

  async 'انقطاع المقاطع كلها'(t) {
    const c = await context(browser, 'laptop'), p = await c.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/\.mp4$/, r => r.abort('internetdisconnected'));
    await p.goto(`${srv.url}?test=1&seed=life&level=easy&scene=${scene}`); await ready(p);
    await start(p); await until(p, 'pick');
    const pick = ok => p.evaluate(async o => { const q = __game.match.round.plates.find(x => x.correct === o && x.state === 'hidden'); __game.choose(q.id); await __game.run(1.7); }, ok);
    await pick(false); await p.screenshot({ path: SHOTS + `life-${scene}-noclip-break.png` }); await until(p, 'pick');
    await pick(true); await p.evaluate(() => __game.run(0.8)); await p.screenshot({ path: SHOTS + `life-${scene}-noclip-food.png` });
    const ok = await until(p, 'pick'), score = await p.evaluate(() => __game.S.hud.score);
    t(ok && score === 1, 'اللعبة تكمل والنقاط صحيحة ولو لم يصل أي مقطع', { ok, score });
    return { errors: errs, ctx: c };
  },

  async 'كتم الصوت'(t) {
    const { page, errors, ctx } = await open(browser, srv.url, 'laptop', `seed=life&level=easy&scene=${scene}`);
    await ready(page); await page.click('#mute'); await wait(300);
    const a = await page.evaluate(() => [__game.audio.muted, __game.audio.master.gain.value, document.getElementById('mute').classList.contains('off')]);
    t(a[0] && a[1] < 0.001 && a[2], 'الكتم يصل إلى الصفر والزر يبيّنه', a);
    await page.reload(); await ready(page);
    const b = await page.evaluate(() => { __game.audio.unlock(); return [__game.audio.muted, __game.audio.master.gain.value]; });
    t(b[0] && b[1] === 0, 'يُحفظ الكتم للمرة القادمة', b);
    await page.click('#mute');
    t(await page.waitForFunction(() => !__game.audio.muted && __game.audio.master.gain.value > 0.5, null, { timeout: 2000 }).then(() => true, () => false), 'يعود الصوت بضغطة');
    return { errors, ctx };
  },

  async 'داخل درس معزول'(t) {
    const ctx = await context(browser, { width: 1180, height: 820, dpr: 1 }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const q = { text: 'من الفواكه', correct: ['التفاح', 'الموز', 'العنب', 'التين'], wrong: ['الجزر', 'الخيار', 'البصل', 'الثوم', 'الكوسا', 'الملفوف'] };
    const lesson = `<style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe id=g allow="autoplay; fullscreen" src="${srv.url}?test=1&seed=life&scene=${scene}"></iframe><script>
      addEventListener('message',e=>{if(e.source!==g.contentWindow){return}parent.postMessage(e.data,'*');if(e.data&&e.data.iste==='ready')g.contentWindow.postMessage({iste:'init',level:'easy',name:'مائدة الدرس',count:1,questions:[${JSON.stringify(q)}]},'*')})</script>`;
    /* المنصة صفحة لها عنوان حقيقي: Chrome 159 ينهار إن وُضع إطار معزول داخل about:blank */
    await page.route('**/platform.html', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id=l sandbox="allow-scripts" allow="autoplay; fullscreen"></iframe>' }));
    await page.goto(srv.url + 'platform.html');
    await page.evaluate(h => { window.got = []; addEventListener('message', e => got.push(e.data)); document.getElementById('l').srcdoc = h; }, lesson);
    let game = null;
    for (let i = 0; i < 100 && !game; i++) { await wait(200); game = page.frames().find(f => f.url().startsWith(srv.url + '?')); if (game && !await game.evaluate(() => !!globalThis.__game?.ready || document.body?.dataset.screen === 'error').catch(() => false)) game = null; }
    if (!game) { t(false, 'اللعبة لم تبدأ داخل الدرس', errors.slice(0, 4)); return { errors: [], ctx }; }
    const s = await game.evaluate(() => ({ name: document.getElementById('gameName').textContent, hidden: document.getElementById('levels').hidden, screen: document.body.dataset.screen, err: document.getElementById('errText').textContent }));
    t(s.screen === 'start' && s.name === 'مائدة الدرس' && s.hidden, 'تعمل في إطار معزول، وتأخذ اسمها ومستواها وأسئلتها من الدرس', s);
    if (SOFT) await game.evaluate(() => { __game.every = 15; });
    await manual(game, true); await game.evaluate(() => document.querySelector('[data-act=start]').click()); await wait(120);
    for (let i = 0; i < 2; i++) { await until(game, 'pick'); await game.evaluate(async () => { __game.choose(__game.match.round.plates.find(x => x.correct && x.state === 'hidden').id); await __game.run(0.5); }); }
    await game.evaluate(() => __game.run(60, () => __game.machine.state === 'result')); await wait(200);
    const sub = await page.evaluate(() => got.find(m => m?.iste === 'submit'));
    t(sub?.data.auto === 2 && sub.data.obj.length === 1 && sub.data.obj[0].ok === true && sub.data.obj[0].label === 'من الفواكه', 'ترسل النتيجة إلى الدرس بصيغته', sub);
    await page.screenshot({ path: SHOTS + `life-${scene}-embed.png` });
    return { errors, ctx };
  },

  async 'الاستجابة'(t) {
    const { page, errors, ctx } = await open(browser, srv.url, 'desktop', `seed=life&level=easy&scene=${scene}`);
    await ready(page); await start(page); await until(page, 'shuffle');
    /* مؤشر واقف على خانة أثناء الخلط، ولا يتحرك بعد ذلك */
    const spot = await page.evaluate(() => { const g = __game, s = g.match.round.slots[0], v = g.stage.view, p = g.stage.cam.project(s.x, s.y, 2); return [p.x * v.s + v.w / 2, p.y * v.s + v.h / 2]; });
    await page.mouse.move(...spot);
    const early = await page.evaluate(() => __game.S.plates.some(p => p.hoverTo));
    await until(page, 'pick');
    const lit = await page.evaluate(() => { const a = __game.S.plates.find(p => p.hoverTo); for (let i = 0; i < 6; i++) __game.step(1 / 60); return a?.hover ?? 0; });
    t(!early && lit > 0.85, `المؤشر الواقف يضيء صحنه لحظة تتوقف الصحون (${Math.round(lit * 100)}% من الضوء خلال 100 ملّي ثانية)، ولا يضيئه أثناء الخلط`, { early, lit });
    await page.mouse.down(); await page.mouse.up(); await wait(50);
    const s = await look(page);
    t(s.state === 'correct' || s.state === 'wrong', 'الضغط يُقبل قبل أن تكتمل الدعوة إلى الاختيار', s);
    /* السطر الصغير تحت السؤال يظهر ويختفي بنعومة حتى مع ضغط مبكر */
    const jump = await page.evaluate(async () => {
      let m = 0, last = __game.S.board.subShow, since = 0, seen = 0;
      for (let i = 0; i < 60 * 25; i++) {
        await __game.run(1 / 60, null);
        const v = __game.S.board.subShow, st = __game.machine.state; m = Math.max(m, Math.abs(v - last)); last = v; if (v === 1) seen++;
        since = st === 'pick' ? since + 1 : 0;
        if (since === (seen ? 6 : 60)) __game.choose(__game.match.round.plates.find(x => x.state === 'hidden' && (seen || !x.correct)).id);
        if (st === 'sceneIn') break;
      }
      return [m, seen];
    });
    t(jump[0] < 0.2 && jump[1] > 0, 'السطر الصغير يظهر ويختفي بنعومة', jump);
    /* طفل يضغط على صحن خمس مرات في الثانية ليسرّع العرض: لا يُختار الصحن دون قصد، ثم تُقبل ضغطته المتأنية */
    const burst = await page.evaluate(async () => {
      const g = __game, canvas = document.getElementById('stage'); await g.run(60, () => g.machine.state === 'pick'); await g.run(1);
      const P = () => g.match.round.plates, [first, target] = P().filter(p => p.state === 'hidden' && !p.correct), a = g.S.plates[target.id], v = g.stage.view, q = g.stage.cam.project(a.x, a.y, 1.5);
      const tap = () => canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: v.w / 2 + q.x * v.s, clientY: v.h / 2 + q.y * v.s, pointerType: 'touch', bubbles: true, button: 0 }));
      g.choose(first.id); await g.run(0.6); await new Promise(f => setTimeout(f, 450));
      let after = 0;
      for (let i = 0; i < 60 && after < 3; i++) { tap(); await g.run(0.2); if (g.machine.state === 'pick') after++; else if (after) break; }
      const early = P()[target.id].state; await g.run(0.2); tap(); await g.run(0.1);
      return [after, early, P()[target.id].state];
    });
    t(burst[0] === 3 && burst[1] === 'hidden' && burst[2] !== 'hidden', 'الضغط المتتالي لتسريع العرض لا يختار صحناً، والضغطة التي بعده تُقبل', burst);
    return { errors, ctx };
  },

  async 'النصوص'(t) {
    const Q = { questions: [{
      text: 'أيُّ هذهِ الأصنافِ يُعَدُّ مِنَ الفواكهِ التي تُؤكَلُ طازجةً أو مجفّفةً في فصلِ الصيفِ؟', scene,
      /* آخر جواب في كل قائمة أطول من الحد، فلا يُعرض */
      correct: ['توت', 'التمر الهندي البارد', 'عِنَبٌ أَحْمَرُ', 'المشمش المجفف', 'المشمش الدمشقي المجفف اللذيذ'],
      wrong: ['خس', 'البطاطا المشوية بالفرن', 'جَزَرٌ', 'الكرنب البنفسجي', 'ثوم', 'القرنبيط المسلوق', 'القرنبيط الأبيض المسلوق جيداً'],
    }] };
    const ctxs = [], errors = [];
    for (const [screen, name] of [['small', 'صغير'], ['desktop', 'كبير']]) {
      const ctx = await context(browser, screen), page = await ctx.newPage();
      ctxs.push(ctx); page.on('pageerror', e => errors.push(e.message));
      await page.route('**/texts.json', r => r.fulfill({ json: Q }));
      await page.goto(`${srv.url}?test=1&seed=life&level=hard&scene=${scene}&questions=texts.json`); await ready(page); await start(page);
      await until(page, 'look'); await page.evaluate(() => __game.run(1.2)); await page.evaluate(() => __game.settle()); await page.screenshot({ path: `${SHOTS}life-text-${screen}.png` });
      const r = await page.evaluate(() => { const g = __game, c = g.stage.cam, v = g.stage.view, em = g.S.plates[0].ink.em, k = c.project(0, 60, 9).scale; return { em, px: em * k * v.s, lines: Math.max(...g.S.plates.map(p => p.ink.lines.length)), n: g.S.plates.length, long: g.S.plates.filter(p => /الدمشقي|الأبيض/.test(p.ink.text)).length }; });
      t(r.px >= (screen === 'small' ? 14 : 38) && r.lines <= 3 && r.n === 10 && !r.long, `شاشة ${name}: أطول الأجوبة في ${r.lines} أسطر، وارتفاع الخط في الصف الخلفي ${r.px.toFixed(1)} بكسل`, r);
    }
    return { errors, ctx: { close: () => Promise.all(ctxs.map(c => c.close())) } };
  },

  async 'رابط بخيارات غريبة'(t) {
    /* أسئلة من موقع آخر، ومشهد ومستوى لا وجود لهما: تتجاهلها اللعبة. وكل اتصال بموقع آخر تعدّه open خطأً */
    const { page, errors, ctx } = await open(browser, srv.url, 'small', `level=none&scene=none&questions=${encodeURIComponent('https://example.com/other.json')}`);
    await ready(page);
    const a = await page.evaluate(() => ({ scene: __game.skin.current.id, film: !!__game.skin.current.meta, level: document.querySelector('.level[aria-checked=true]')?.dataset.level }));
    t(a.film && a.level, 'مشهد مصوَّر ومستوى معروف', a);
    await start(page); await until(page, 'look');
    const b = await page.evaluate(async () => ({ text: __game.match.round.question.text, mine: (await (await fetch('questions.json')).json()).questions.map(q => q.text) }));
    t(b.mine.includes(b.text), 'السؤال من ملف اللعبة نفسها', b.text);
    return { errors, ctx };
  },
};

const queue = Object.entries(TESTS).filter(([n]) => n.includes(filter));
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let j; (j = queue.shift());) {
    const [name, fn] = j, lines = [], t0 = Date.now(); let bad = 0, out = null;
    const t = (ok, what, info) => { lines.push(`  ${ok ? '✓' : '✗'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) bad++; };
    try { out = await fn(t); const e = [...new Set(out?.errors || [])]; if (e.length) { bad++; lines.push(...e.slice(0, 5).map(x => '  ✗ ' + x.slice(0, 300))); } } catch (e) { bad++; lines.push('  ✗ ' + e.message.split('\n').slice(0, 3).join(' ')); } finally { await out?.ctx?.close?.().catch(() => {}); }
    console.log(`${bad ? '✗' : '✓'} ${name} (${((Date.now() - t0) / 1000).toFixed(0)} ث)\n${lines.join('\n')}`); failed += bad;
  }
}));
await browser.close(); srv.stop();
console.log(failed ? `إخفاقات: ${failed}` : 'نجحت كل الفحوص');
process.exit(failed ? 1 : 0);
