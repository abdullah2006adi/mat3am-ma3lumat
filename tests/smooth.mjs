/* هل في الحركة قفزة أو وميض؟ node tests/smooth.mjs [level] [scene] [seed]
   يرسم كل إطار من آخر النظر حتى الاختيار، ويقيس تغيّر كل مربع من الصورة عن الإطار السابق.
   الحركة السليمة يتدرج فيها التغيّر، والإطار الذي يتغيّر أكثر بكثير من جيرانه مشبوه.
   ثم يُعاد كل إطار مشبوه مقسوماً على ثمانية أجزاء: الحركة السريعة يتوزع تغيّرها عليها، أما القفزة فتقع كلها في جزء واحد.
   تُقسم المدة على أربع صفحات تعمل معاً. */
import { launch, open, ready, serve } from './lib.mjs';

const [level = 'easy', scene = 'theatre', seed = 'smooth'] = process.argv.slice(2), PARTS = 4;
const browser = await launch(), srv = await serve(), errors = [];

/* marks: أرقام الإطارات التي تُقسم */
async function part(k, marks = []) {
  const { page, errors: bad } = await open(browser, srv.url, { width: 960, height: 540, dpr: 1 }, `seed=${seed}&level=${level}&scene=${scene}`);
  await ready(page);
  await page.evaluate(() => { __game.manual = true; document.querySelector('[data-act=start]').click(); });
  const r = await page.evaluate(async ([k, parts, marks]) => {
    const g = __game, W = 640, H = 360, T = 40, cv = new OffscreenCanvas(W, H), ctx = cv.getContext('2d', { willReadFrequently: true }), src = document.getElementById('stage'), nx = W / T, ny = H / T;
    const grab = () => { ctx.drawImage(src, 0, 0, W, H); const d = ctx.getImageData(0, 0, W, H).data, l = new Float32Array(W * H); for (let i = 0, j = 0; i < l.length; i++, j += 4) l[i] = 0.3 * d[j] + 0.59 * d[j + 1] + 0.11 * d[j + 2]; return l; };
    await g.run(10, () => !!g.match);                  /* تُسحب الأسئلة بعد أن يُسدل الستار */
    const L = g.match.level, n = L.correct + L.wrong, C = g.CFG.TIMING;
    const total = 0.25 + (n - 1) * C.flipWave + C.flip + 0.32 + C.settle + g.match.round.plan.duration + C.afterShuffle, t0 = total * k / parts, len = total / parts + 0.1;
    await g.run(60, () => g.machine.state === 'look'); await g.run(L.look - 0.25 + t0);
    await g.settle(); g.every = 1;
    const diff = (l, prev) => { const q = new Float32Array(nx * ny); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) q[((y / T) | 0) * nx + ((x / T) | 0)] += Math.abs(l[y * W + x] - prev[y * W + x]); for (let i = 0; i < q.length; i++) q[i] /= T * T; return q; };
    const D = [], S = [], N = [], sub = {};
    let prev = null, f = 0;
    for (let t = 0; t < len && g.machine.state !== 'pick'; t += 1 / 60, f++) {
      const cut = prev && marks.includes(f), n = cut ? 8 : 1;
      let l = prev;
      for (let j = 0; j < n; j++) {
        const was = l;
        g.step(1 / 60 / n); l = grab(); await null; await null; await null; await null;
        if (cut) { const q = diff(l, was), m = sub[f] ||= new Array(q.length).fill(0); q.forEach((v, c) => { m[c] = Math.max(m[c], v); }); }
      }
      if (prev) { D.push(diff(l, prev)); S.push(g.machine.state); N.push(t0 + t); }
      prev = l;
    }
    const spikes = [], by = {};
    for (let i = 0; i < D.length; i++) { let m = 0; for (const v of D[i]) m += v; (by[S[i]] ||= []).push(m / D[i].length); }
    for (let i = 2; i < D.length - 2; i++) for (let c = 0; c < D[i].length; c++) {
      const v = D[i][c], near = Math.max(D[i - 1][c], D[i + 1][c], D[i - 2][c], D[i + 2][c]);
      if (v > 3 && v > 2.2 * near + 1) spikes.push({ f: i + 1, c, t: +N[i].toFixed(3), state: S[i], x: (c % nx) * T * 3, y: ((c / nx) | 0) * T * 3, v: +v.toFixed(1), near: +near.toFixed(1) });
    }
    return { frames: D.length, by, spikes, sub };
  }, [k, PARTS, marks]);
  errors.push(...bad);
  return r;
}

const all = await Promise.all(Array.from({ length: PARTS }, async (_, k) => {
  const r = await part(k);
  r.suspects = r.spikes.length;
  if (r.spikes.length) {
    const { sub } = await part(k, [...new Set(r.spikes.map(s => s.f))]);
    r.spikes = r.spikes.map(s => ({ ...s, one: +sub[s.f][s.c].toFixed(1) })).filter(s => s.one > 0.45 * s.v);
  }
  return r;
})), by = {};
for (const r of all) for (const [s, v] of Object.entries(r.by)) (by[s] ||= []).push(...v);
for (const [s, v] of Object.entries(by)) console.log(`${s.padEnd(8)} ${v.length} إطاراً، متوسط التغير ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)}، وأقصاه ${Math.max(...v).toFixed(2)}`);
console.log(`  مربعات مشبوهة أُعيد فحصها مقسومة: ${all.reduce((a, r) => a + r.suspects, 0)}`);
const spikes = all.flatMap(r => r.spikes).sort((a, b) => b.v / (b.near + 1) - a.v / (a.near + 1));
console.log(spikes.length ? `✗ قفزات في ${new Set(spikes.map(s => s.t)).size} إطاراً (المربع بوحدات الشاشة 1920):` : '✓ لا قفزة ولا وميض');
for (const s of spikes.slice(0, 14)) console.log(`  ${s.t} ث، ${s.state}، عند ${s.x},${s.y}: ${s.v} وجيرانه ${s.near}، منها ${s.one} في جزء واحد`);
for (const e of [...new Set(errors)].slice(0, 5)) console.log('  ✗', e.slice(0, 220));
await browser.close(); srv.stop();
process.exit(spikes.length || errors.length ? 1 : 0);