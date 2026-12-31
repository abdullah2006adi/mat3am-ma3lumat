/* يسجل مقطعاً من اللعب بصوته كما يسمعه اللاعب:
   node tests/clip.mjs [level] [scene] [screen] [name] [seed] [fps] [limit]
   يرسم كل إطار في موعده مهما كان الجهاز بطيئاً، ويمزج الأصوات بمحرك اللعبة نفسه. الناتج shots/<name>.mp4
   ما يجري: شاشة البداية، ثم سؤال كامل فيه جواب صحيح، ثم خطأ، ثم بقية الصحيحة. */
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { launch, open, ready, serve, SHOTS } from './lib.mjs';

const [level = 'easy', scene = 'theatre', screen = 'desktop', name = 'clip', seed = 'clip', fps = '60', limit = '60'] = process.argv.slice(2);
const FPS = +fps, LIMIT = +limit, browser = await launch(), srv = await serve();
/* محرك صوت يمزج خارج الزمن الحقيقي، وساعته ساعة المقطع */
const before = page => page.addInitScript(max => {
  const off = new OfflineAudioContext(2, 48000 * max, 48000);
  window.__T = 0;
  const ctx = new Proxy(off, { get(o, k) { if (k === 'currentTime') return window.__T; if (k === 'state') return 'running'; const v = o[k]; return typeof v === 'function' ? v.bind(o) : v; } });
  window.AudioContext = window.webkitAudioContext = function () { return ctx; };
  window.__mix = async sec => {
    const b = await off.startRendering(), n = Math.min(b.length, Math.round(sec * 48000)), L = b.getChannelData(0), R = b.getChannelData(1), pcm = new Int16Array(n * 2);
    let peak = 0;
    for (let i = 0; i < n; i++) { const fade = Math.min(1, (n - i) / 24000), l = L[i] * fade, r = R[i] * fade; peak = Math.max(peak, Math.abs(l), Math.abs(r)); pcm[2 * i] = Math.max(-1, Math.min(1, l)) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, r)) * 32767; }
    const u = new Uint8Array(pcm.buffer); let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { peak, pcm: btoa(s) };
  };
}, LIMIT + 2);
const { page, errors } = await open(browser, srv.url, screen, `seed=${seed}&level=${level}&scene=${scene}`, before);
await ready(page);
await page.evaluate(() => { __game.manual = true; __game.every = 1; });
await page.mouse.move(5, 5); await page.mouse.down(); await page.mouse.up();      /* أول لمسة تفتح الصوت */
await page.evaluate(async () => { await new Promise(f => setTimeout(f, 700)); await __game.skin.current?.films; });

const tmp = SHOTS + name + '.video.mp4', wav = SHOTS + name + '.pcm';
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
const cdp = await page.context().newCDPSession(page);

/* ما يفعله اللاعب: يُستدعى قبل كل إطار ويعيد true حين ينتهي المقطع */
await page.evaluate(() => {
  const g = __game; let since = 0, state = '', picks = 0, end = 0;
  const at = a => { const v = g.stage.view, p = g.skin.current.cam.project(a.x, a.y, a.flip > 0.5 ? 2 : 10); return [p.x * v.s + v.w / 2, p.y * v.s + v.h / 2]; };
  window.__drive = dt => {
    const s = g.machine.state; if (s !== state) { state = s; since = 0; } else since += dt;
    if (s === 'start') { if (since > 1.6) document.querySelector('[data-act=start]').click(); return false; }
    if (s === 'pick' && !end) {
      const r = g.match.round, want = picks === 1 ? r.plates.filter(p => !p.correct && p.state === 'hidden').sort((a, b) => Math.abs(r.slots[a.slot].y - 0) - Math.abs(r.slots[b.slot].y - 0))[0] : r.plates.find(p => p.correct && p.state === 'hidden');
      if (want) { const a = g.S.plates[want.id]; const read = picks ? 0 : 0.4;      /* أول مرة يقرأ الدعوة إلى الاختيار */
        if (since > read + 0.35 && since < read + 0.75) g.input.hover(a); else if (since >= read + 0.75) { picks++; g.choose(want.id); } }
    }
    if (s === 'praise' && since > 1.05) end = 1;
    return !!end || s === 'sceneIn' && g.match?.index > 0;
  };
});
let n = 0;
for (; n < LIMIT * FPS; n++) {
  const done = await page.evaluate(async dt => {
    const g = __game, end = window.__drive(dt);
    while (g.skin.loading) await new Promise(f => setTimeout(f, 10));
    g.step(dt); window.__T += dt;
    for (let i = 0; i < 6; i++) await null;
    if (g.skin.current?.pool?.reels.some(q => q.clip && !q.clip.settled)) await g.settle();
    return end;
  }, 1 / FPS);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true });
  if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(f => ff.stdin.once('drain', f));
  if (done) break;
}
ff.stdin.end(); await new Promise(f => ff.once('close', f));
const { peak, pcm } = await page.evaluate(s => window.__mix(s), (n + 1) / FPS);
writeFileSync(wav, Buffer.from(pcm, 'base64'));
await new Promise(f => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', SHOTS + name + '.mp4'], { stdio: 'inherit' }).once('close', f));
rmSync(tmp); rmSync(wav);
console.log(`✓ shots/${name}.mp4: ${((n + 1) / FPS).toFixed(1)} ث، وذروة الصوت ${(20 * Math.log10(peak)).toFixed(1)} ديسيبل`);
for (const e of [...new Set(errors)].slice(0, 6)) console.log('  ✗', e.slice(0, 240));
await browser.close(); srv.stop();
process.exit(errors.length ? 1 : 0);
