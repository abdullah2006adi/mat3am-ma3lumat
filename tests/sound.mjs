/* يلعب سؤالين في الزمن الحقيقي ويسجّل ما يخرج إلى السماعة، ثم يتحقق منه. في الأول خطآن ثم كل الأجوبة، وفي الثاني ثلاثة أخطاء،
   فيُسمع الطباخ بتعابيره الأربعة:
   كل صوت مسجَّل لا مولَّد، ولا قمة تتجاوز الحد، والكسر ليس أعلى كثيراً من غيره، وزر الكتم يُسكت كل شيء.
   node tests/sound.mjs [المشهد] [المستوى]     التسجيل: shots/sound-<المشهد>.wav */
import { writeFileSync } from 'node:fs';
import { launch, open, ready, serve, SHOTS } from './lib.mjs';

const [scene = 'theatre', level = 'easy'] = process.argv.slice(2);
const srv = await serve(), browser = await launch(), fails = [];
const must = (ok, msg) => { console.log((ok ? '✓ ' : '✗ ') + msg); if (!ok) fails.push(msg); };
const db = v => 20 * Math.log10(v + 1e-9);

try {
  const { page, errors } = await open(browser, srv.url, 'desktop', `scene=${scene}&level=${level}&seed=sound`);
  await ready(page);
  await page.evaluate(async () => {
    const A = __game.audio;
    A.log = []; A.unlock();
    await A.ctx.resume();
    await Promise.all([...A.asked.values()]);
    /* مسجّل على مخرج اللعبة نفسه */
    const src = `class R extends AudioWorkletProcessor { process(i) { const a = i[0]; if (a.length) this.port.postMessage([a[0].slice(), (a[1] || a[0]).slice()]); return true; } } registerProcessor('rec', R);`;
    await A.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const n = new AudioWorkletNode(A.ctx, 'rec', { numberOfOutputs: 0 });
    globalThis.__rec = []; globalThis.__t0 = A.ctx.currentTime;
    n.port.onmessage = e => __rec.push(e.data);
    A.out.connect(n);
    __game.S.quick = true;
    document.querySelector('[data-act="start"]').click();
  });
  const until = (f, a, t = 45000) => page.waitForFunction(f, a, { timeout: t, polling: 50 });
  const state = s => until(x => __game.machine.state === x, s);
  await state('pick');
  const plates = () => page.evaluate(() => { const r = __game.match.round, L = r.plates.map(p => ({ id: p.id, ok: p.correct })); return { ok: L.filter(p => p.ok).map(p => p.id), no: L.filter(p => !p.ok).map(p => p.id) }; });
  const choose = async id => { await page.evaluate(i => __game.choose(i), id); await until(() => __game.machine.state !== 'pick'); };
  let ids = await plates();
  for (const id of ids.no.slice(0, 2)) { await choose(id); await state('pick'); }
  for (const id of ids.ok) { await choose(id); await until(() => ['pick', 'praise', 'sceneIn'].includes(__game.machine.state)); }
  await state('pick');
  ids = await plates();
  for (const id of ids.no.slice(0, 3)) { await choose(id); await until(() => ['pick', 'reveal'].includes(__game.machine.state)); }
  await page.waitForTimeout(1500);
  /* الكتم: يصمت المخرج كله خلال ربع ثانية */
  const quiet = await page.evaluate(async () => {
    __game.audio.setMuted(true);
    await new Promise(f => setTimeout(f, 450));
    const n = __rec.length; await new Promise(f => setTimeout(f, 700));
    let m = 0; for (const b of __rec.slice(n)) for (const c of b) for (const v of c) m = Math.max(m, Math.abs(v));
    __game.audio.setMuted(false);
    return m;
  });
  const { log, rate, len, loaded } = await page.evaluate(scene => {
    const A = __game.audio, n = __rec.length * 128, L = new Float32Array(n), R = new Float32Array(n);
    __rec.forEach((b, i) => { L.set(b[0], i * 128); R.set(b[1], i * 128); });
    globalThis.__wav = [L, R];
    return { log: A.log.map(e => ({ ...e, t: e.t - __t0 })), rate: A.ctx.sampleRate, len: n, loaded: Object.keys(A.files).filter(k => (A.needed(k) || A.needed(k, scene)) && !A.bank.has(k)) };
  }, scene);
  const grab = async i => { const s = await page.evaluate(k => { const b = new Uint8Array(__wav[k].buffer); let o = ''; for (let j = 0; j < b.length; j += 32768) o += String.fromCharCode(...b.subarray(j, j + 32768)); return btoa(o); }, i); const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, len); };
  const L = await grab(0), R = await grab(1);
  const w = Buffer.alloc(44 + len * 4);
  w.write('RIFF', 0); w.writeUInt32LE(36 + len * 4, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(rate, 24); w.writeUInt32LE(rate * 4, 28); w.writeUInt16LE(4, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(len * 4, 40);
  for (let i = 0; i < len; i++) { w.writeInt16LE(Math.max(-1, Math.min(1, L[i])) * 32767 | 0, 44 + i * 4); w.writeInt16LE(Math.max(-1, Math.min(1, R[i])) * 32767 | 0, 46 + i * 4); }
  writeFileSync(`${SHOTS}sound-${scene}.wav`, w);

  /* الشدة: أعلى 80 ملي ثانية بعد كل صوت */
  const near = (t, span) => { let best = 0, pk = 0; const h = Math.floor(0.08 * rate); for (let s = Math.max(0, Math.floor(t * rate)); s < Math.min(len - h, (t + span) * rate); s += h >> 1) { let q = 0; for (let i = s; i < s + h; i++) { const v = (L[i] ** 2 + R[i] ** 2) / 2; q += v; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); } best = Math.max(best, q / h); } return [db(Math.sqrt(best)), db(pk)]; };
  const by = {};
  for (const e of log) (by[e.name] ||= []).push(e);
  console.log(`\nسجل ${(len / rate).toFixed(1)} ث، ${log.length} صوتاً`);
  for (const [n, a] of Object.entries(by)) { const m = a.map(e => near(e.t, 0.6)); console.log(`${n.padEnd(12)} x${String(a.length).padEnd(3)} ${(a[0].key || 'مولَّد').padEnd(14)} أعلى شدة ${Math.max(...m.map(q => q[0])).toFixed(0)} dB، قمة ${Math.max(...m.map(q => q[1])).toFixed(1)} dB، أول مرة عند ${a[0].t.toFixed(2)} ث`); }
  console.log('');
  const missing = [...new Set(log.filter(e => !e.key).map(e => e.name))];
  must(!missing.length, 'كل صوت من تسجيل حقيقي' + (missing.length ? ': ' + missing.join('، ') : ''));
  for (const [m, n] of [['sad', 2], ['angry', 2], ['proud', 1], ['disappointed', 1]]) { const v = by['chef-' + m] || []; must(v.length === n && v.every(e => e.key === 'chef-' + m), `صوت الطباخ «${m}» من تسجيله (${v.length} من ${n})`); }
  must(!loaded.length, 'كل الملفات فُك ضغطها' + (loaded.length ? ': ' + loaded.join('، ') : ''));
  let pk = 0, amb = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const lookAt = by.answers[0].t; for (let i = Math.floor((lookAt + 1.2) * rate); i < (lookAt + 2) * rate; i++) amb += (L[i] ** 2 + R[i] ** 2) / 2;
  amb = db(Math.sqrt(amb / (0.8 * rate)));
  must(db(pk) < -1, `أعلى قمة ${db(pk).toFixed(1)} dB (الحد −1)`);
  must(amb > -52 && amb < -30, `الأجواء وحدها ${amb.toFixed(1)} dB (بين −52 و−30)`);
  const lo = n => Math.max(...by[n].map(e => near(e.t, 0.6)[0]));
  must(lo('break') - lo('settle') < 9, `الكسر أعلى من استقرار الصحن بـ${(lo('break') - lo('settle')).toFixed(1)} dB فقط (الحد 9)`);
  must(quiet < 1e-4, `الكتم: أعلى قيمة بعده ${quiet.toExponential(1)}`);
  must(!errors.length, 'لا أخطاء في وحدة التحكم' + (errors.length ? ':\n' + errors.join('\n') : ''));
} finally { await browser.close(); srv.stop(); }
if (fails.length) process.exitCode = 1;
