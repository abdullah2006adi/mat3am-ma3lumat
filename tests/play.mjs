/* لعب فعلي كامل في Chrome: node tests/play.mjs [مستوى أو نمط] [مشهد]   مثل: play.mjs all theatre
   المستويات الثلاثة × (بلا أخطاء، وثلاثة أخطاء في كل سؤال، ومزيج، وضغط عشوائي) تجري متوازية في صفحات مستقلة.
   الزمن يُدفع يدوياً بخطوات إطار واحد، فتُختبر كل حركة ولا يُنتظر الزمن الحقيقي. */
import { launch, open, ready, serve, SOFT } from './lib.mjs';

const [only0 = '', scene = ''] = process.argv.slice(2), only = only0 === 'all' ? '' : only0, srv = await serve(), browser = await launch();
const MODES = { perfect: 'بلا أخطاء', fail: 'ثلاثة أخطاء في كل سؤال', mix: 'مزيج', fuzz: 'ضغط عشوائي سريع' };

async function game(level, mode, i) {
  const { page, ctx, errors } = await open(browser, srv.url, mode === 'fuzz' ? 'phone' : 'laptop', `seed=${mode}${i}&level=${level}${scene ? '&scene=' + scene : ''}`);
  const bad = [];
  try {
    await ready(page);
    await page.evaluate(() => { __game.manual = true; });
    await page.evaluate(() => document.querySelector('[data-act=start]').click());
    const r = await page.evaluate(async ([mode]) => {
      const g = __game, out = { problems: [], rounds: [], states: {}, texts: 0 }, seen = new Set();
      const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(12345);
      const canvas = document.getElementById('stage');
      const tap = (x, y) => canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerType: 'touch', bubbles: true, button: 0 }));
      const texts = new Map();      /* هل بقي كل نص مع صحنه؟ */
      let round = null, wrongs = 0, frames = 0, prev = null, last = g.machine.state;
      const lying = new Map();      /* كم إطاراً بقيت بطاقتان متراكبتين، أو بطاقة تحت الطباخ؟ التراكب العابر أثناء الحركة مقبول */
      const long = (key, on, what) => { const n = on ? (lying.get(key) || 0) + 1 : 0; lying.set(key, n); if (n === 30) out.problems.push(what); };
      const cards = () => {
        const st = g.stage, C = [...st.views].filter(([, w]) => w.card && w.card.alpha > 0.5).map(([a, w]) => { const c = w.card, k = c.scale.x; return { id: a.id, t: a.ink.text, x: c.x, y: c.y, w: c.w * k / 2, h: c.h * k / 2 }; });
        for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const a = C[i], b = C[j]; long(a.id + '-' + b.id, Math.abs(a.x - b.x) < a.w + b.w - 3 && Math.abs(a.y - b.y) < a.h + b.h - 3, `بطاقتان متراكبتان: ${a.t} / ${b.t}`); }
        for (const a of C) { long('g' + a.id, !!st.guest && st.guest.side * a.x + a.w > st.guest.x + 3, 'بطاقة تحت الطباخ: ' + a.t); long('e' + a.id, Math.abs(a.x) + a.w > st.view.hw, 'بطاقة خارج الشاشة: ' + a.t); }
        out.cards = Math.max(out.cards || 0, C.length);
      };
      const visit = () => {
        const m = g.match; if (!m) return;
        const st = g.machine.state; out.states[st] = (out.states[st] || 0) + 1;
        if (m.round !== round && st !== 'sceneIn') { round = m.round; wrongs = 0; texts.clear(); round.plates.forEach(p => texts.set(p.id, p.text)); prev = null; lying.clear(); }
        if (!round || st === 'sceneIn') return;
        const P = g.S.plates;
        if (P.length !== round.plates.length) return;
        cards();
        P.forEach((a, k) => { if (a.ink.text !== texts.get(k)) out.problems.push('نص انتقل إلى صحن آخر: ' + a.ink.text); });
        /* لا يظهر حرف والصحن مقلوب أو مكسور أو فيه طعام */
        for (const a of P) {
          if (a.inkAlpha > 0.01 && a.flip > 0.985 && (st === 'shuffle' || st === 'pick')) out.problems.push('كتابة ظاهرة أثناء ' + st);
          if (a.broken && a.inkAlpha > 0) out.problems.push('كتابة على صحن ينكسر');
          if (a.hero && a.hero.pour > 0 && a.inkAlpha > 0) out.problems.push('كتابة تحت الطعام');
        }
        /* لا قفزة ولا تلامس أثناء الخلط. الأغطية أعرض من الصحون وصفاها أبعد، فمسارها في الزمن نفسه أطول */
        if (st === 'shuffle') {
          const far = g.skin.cover ? 9.3 : 7.2, near = g.skin.cover ? 28.4 : 26;
          const now = P.map(a => [a.x, a.y]);
          if (prev && last === 'shuffle') now.forEach((p, k) => { const d = Math.hypot(p[0] - prev[k][0], p[1] - prev[k][1]); if (d > far) out.problems.push('قفزة ' + d.toFixed(1) + ' سم في إطار'); });
          for (let a = 0; a < now.length; a++) for (let b = a + 1; b < now.length; b++) if (Math.hypot(now[a][0] - now[b][0], now[a][1] - now[b][1]) < near) out.problems.push('تلامس صحنين');
          prev = now;
        }
        last = st;
      };
      for (let n = 0; n < 60 * 400; n++) {
        const st = g.machine.state;
        if (st === 'result') break;
        if (mode === 'fuzz') {
          for (let k = 0; k < 3; k++) if (rnd() < 0.35) tap(rnd() * innerWidth, rnd() * innerHeight);
          if (n % 90 === 0) for (const key of ['Enter', 'ArrowLeft', ' ', 'ArrowUp']) dispatchEvent(new KeyboardEvent('keydown', { key }));
          if (n % 977 === 0) { document.getElementById('pauseBtn').click(); if (!g.clock.paused) out.problems.push('الإيقاف لم يعمل'); const t = g.clock.now; g.step(0.05); if (g.clock.now !== t) out.problems.push('الزمن تحرك أثناء الإيقاف'); if (!g.S.hideInk) out.problems.push('الأجوبة ظاهرة أثناء الإيقاف'); document.querySelector('[data-act=resume]').click(); }
        } else if (st === 'pick' && g.input.resolve && g.match) {
          const R = g.match.round, ok = R.plates.find(p => p.correct && p.state === 'hidden'), no = R.plates.find(p => !p.correct && p.state === 'hidden');
          let t = ok;
          if (mode === 'fail') t = no; else if (mode === 'mix' && wrongs < 2 && rnd() < 0.5) { t = no; wrongs++; }
          /* يضغط على وسط الصحن كما يراه اللاعب، لا على رقمه */
          const a = g.S.plates[t.id], q = g.stage.cam.project(a.x, a.y, 1.5), v = g.stage.view;
          const hit = g.stage.pick(q.x, q.y, false);
          if (hit !== a) out.problems.push('الضغط على وسط الصحن أصاب غيره');
          tap(v.w / 2 + q.x * v.s, v.h / 2 + q.y * v.s);
        }
        while (g.skin.loading) await new Promise(f => setTimeout(f, 10));   /* الشبكة لا تتقدم بدفع الزمن يدوياً */
        g.step(1 / 60, n % g.every === 0); await null; await null; await null; await null; await null; await null;
        visit(); frames++;
        if (out.problems.length > 8) break;
      }
      const m = g.match, sum = m.summary();
      out.frames = frames; out.score = m.score; out.max = m.max; out.shown = document.getElementById('resScore').textContent; out.state = g.machine.state;
      for (const R of m.rounds) {
        if (R.found !== R.plates.filter(p => p.state === 'served').length) out.problems.push('النقاط لا تطابق الصحون');
        if (R.mistakes > 3) out.problems.push('أكثر من ثلاثة أخطاء');
        if (!(R.found === R.need || R.mistakes === 3)) out.problems.push('جولة انتهت قبل أوانها');
      }
      out.listed = document.querySelectorAll('#resList li').length; out.scenes = sum.questions.map(q => q.scene);
      return out;
    }, [mode]);
    bad.push(...new Set(r.problems));
    if (r.state !== 'result') bad.push('لم تصل إلى النتيجة: ' + r.state);
    const L = { easy: 10, medium: 15, hard: 20 }[level];
    if (r.max !== L) bad.push(`أعلى نتيجة ${r.max} والمتوقع ${L}`);
    if (mode === 'perfect' && r.score !== L) bad.push('اللعب بلا أخطاء لم يعطِ العلامة الكاملة: ' + r.score);
    if (mode === 'fail' && r.score !== 0) bad.push('نقاط مع خطأ دائم: ' + r.score);
    if (String(r.score) !== r.shown) bad.push('النتيجة المعروضة ' + r.shown + ' والصحيحة ' + r.score);
    if (r.listed !== 5) bad.push('مراجعة الأسئلة ناقصة');
    bad.push(...new Set(errors));
    console.log(`${bad.length ? '✗' : '✓'} ${level.padEnd(6)} ${MODES[mode]}: ${r.score}/${r.max}، ${r.frames} إطاراً، ${Object.keys(r.states).length} حالات`);
    for (const b of bad.slice(0, 8)) console.log('   ', b);
  } catch (e) { bad.push(e); console.log(`✗ ${level} ${mode}:`, e.message); } finally { await ctx.close(); }
  return bad.length;
}

const jobs = [];
for (const level of ['easy', 'medium', 'hard']) for (const mode of Object.keys(MODES)) if (!only || only.includes(mode) || only.includes(level)) jobs.push([level, mode]);
let failed = 0;
try {
  const queue = [...jobs.entries()];
  await Promise.all(Array.from({ length: SOFT ? 4 : 6 }, async () => { for (let j; (j = queue.shift());) if (await game(j[1][0], j[1][1], j[0])) failed++; }));
} finally { await browser.close(); srv.stop(); }
console.log(failed ? `فشل ${failed} من ${jobs.length}` : `نجحت كل المباريات (${jobs.length})`);
process.exit(failed ? 1 : 0);
