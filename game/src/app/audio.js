/* محرك الصوت: مسارات منفصلة للأجواء والمؤثرات، وتنويعات لا تتكرر مباشرة، وتوزيع يميناً ويساراً.
   الأصوات المسجلة تُحمّل من assets/audio. اسم الصوت قد يخص سطح طاولة (slide.wood) أو مشهداً (pour-theatre).
   إن لم يصل ملف بعد إعادة المحاولة فله بديل بسيط مولّد. */

import { SOUND } from '../../settings.js';
import { clamp } from '../core/ease.js';
import { load } from '../core/net.js';

/* سطح الطاولة في كل مشهد: يحدد صوت انزلاق الخزف واستقراره */
const SURFACE = { kitchen: 'wood', theatre: 'glass', library: 'wood', garden: 'marble', palace: 'velvet' };
/* المشهد الذي يخصه الصوت، أو null للأصوات المشتركة */
const sceneOf = n => Object.keys(SURFACE).find(s => n.endsWith('-' + s)) || null;
/* سطح الطاولة الذي يخصه الصوت، أو undefined */
const surfaceOf = n => n.split('.')[1];
/* نغمات الواجهة ثابتة الطبقة، وما سواها يتغير قليلاً كل مرة */
const TONES = new Set(['correct', 'complete', 'point', 'answers']);

export class Audio {
  constructor() {
    this.ctx = null; this.muted = false; this.bank = new Map(); this.last = new Map(); this.amb = null; this.ambId = null; this.scene = null; this.surface = 'glass';
    this.files = {}; this.loops = {}; this.dir = null; this.asked = new Map(); this.log = null;
    this.pending = [];
    try { this.muted = localStorage.getItem('suhoon.muted') === '1'; } catch { /* إطار بلا تخزين */ }
  }

  /* يُستدعى من أول لمسة: المتصفحات لا تسمح بالصوت قبلها */
  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = c.createGain(); this.fx = c.createGain(); this.ambBus = c.createGain(); this.duck = c.createGain();
      const lim = this.out = c.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.16;
      this.fx.connect(this.duck); this.ambBus.connect(this.duck); this.duck.connect(this.master); this.master.connect(lim); lim.connect(c.destination);
      this.ambBus.gain.value = SOUND.ambience;
      this.master.gain.value = this.muted ? 0 : SOUND.master;
      for (const f of this.pending.splice(0)) f();
    }
    if (this.ctx.state !== 'running' && !this.hushed) this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('suhoon.muted', m ? '1' : '0'); } catch { /* إطار بلا تخزين */ }
    if (this.ctx) this.ramp(this.master.gain, m ? 0 : SOUND.master, 0.12);
  }

  ramp(p, v, t) { const n = this.ctx.currentTime; p.cancelScheduledValues(n); p.setValueAtTime(p.value, n); p.linearRampToValueAtTime(v, n + t); }

  /* إيقاف مؤقت أو خروج إلى تطبيق آخر */
  hush(on) {
    this.hushed = on;
    if (!this.ctx) return;
    this.ramp(this.duck.gain, on ? 0 : 1, 0.15);
    if (on) setTimeout(() => { if (this.hushed) this.ctx.suspend?.().catch(() => {}); }, 260);
    else this.ctx.resume().catch(() => {});
  }

  /* ---------- التحميل ---------- */
  /* أيلزم هذا الصوت المشهدَ id؟ وبلا id: أهو مشترك بين المشاهد كلها؟ */
  needed(n, id) { return id ? sceneOf(n) === id || surfaceOf(n) === SURFACE[id] : !sceneOf(n) && !surfaceOf(n); }

  /* فهرس الأصوات: يحمّل المشترك منها فوراً، ويؤجل ما يخص المشاهد حتى يحين دورها */
  catalog(index, dir) {
    this.files = index.files; this.loops = index.loops || {}; this.dir = dir;
    return Promise.all(Object.keys(this.files).filter(n => this.needed(n)).map(n => this.load(n)));
  }

  /* أصوات مشهد بعينه، وأصوات سطح طاولته */
  prepare(id) { return Promise.all(Object.keys(this.files).filter(n => this.needed(n, id)).map(n => this.load(n))); }

  /* يحمّل صوتاً بكل تنويعاته مرة واحدة. فك الضغط ينتظر أول لمسة */
  load(name) {
    if (!this.asked.has(name)) this.asked.set(name, (async () => {
      const bufs = await Promise.all(this.files[name].map(async f => (await load(new URL(f, this.dir))).arrayBuffer()));
      if (!this.ctx) await new Promise(f => this.pending.push(f));
      this.bank.set(name, await Promise.all(bufs.map(b => this.ctx.decodeAudioData(b))));
    })().catch(e => { this.asked.delete(name); console.warn('[صوت]', e.message); }));
    return this.asked.get(name);
  }

  /* الأخص أولاً: ما سُجّل لسطح الطاولة، ثم للمشهد، ثم العام */
  pick(name) {
    const key = [name + '.' + this.surface, name + '-' + this.scene, name].find(k => this.bank.get(k)?.length);
    if (!key) return { buf: synth(this.ctx, name), key: null };
    const list = this.bank.get(key);
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.last.get(key)) i = (i + 1) % list.length;
    this.last.set(key, i);
    return { buf: list[i], key };
  }

  /* ---------- التشغيل ---------- */
  play(name, { gain = 0.6, pan = 0, rate = 1, delay = 0 } = {}) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const { buf, key } = this.pick(name);
    this.log?.push({ name, key, t: c.currentTime + delay, gain, pan });
    if (!buf) return;
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner?.();
    s.buffer = buf; s.playbackRate.value = rate * (TONES.has(name) ? 1 : 0.965 + Math.random() * 0.07);
    g.gain.value = gain * (name === 'break' ? SOUND.breaking / 0.55 : 1);
    s.connect(g);
    if (p) { p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(this.fx); } else g.connect(this.fx);
    s.start(c.currentTime + delay);
  }

  /* يكرر الصوت بين حدّيه المسجلين في الفهرس، ويعيد موضع بداية عشوائياً */
  loop(s, key) {
    const [a, b] = this.loops[key] || [0, s.buffer.duration];
    s.loop = true; s.loopStart = a; s.loopEnd = b;
    return a + Math.random() * (b - a);
  }

  /* صوت انزلاق مستمر تتبع شدته السرعة */
  slide() {
    const c = this.ctx;
    if (!c) return { set() {}, stop() {} };
    const { buf, key } = this.pick('slide'), s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner?.();
    this.log?.push({ name: 'slide', key, t: c.currentTime });
    s.buffer = buf; g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 900;
    s.connect(f); f.connect(g);
    if (p) { g.connect(p); p.connect(this.fx); } else g.connect(this.fx);
    s.start(0, this.loop(s, key));
    return {
      set: (v, pan) => { const n = c.currentTime, k = clamp(v); g.gain.setTargetAtTime(0.42 * k ** 1.3, n, 0.03); f.frequency.setTargetAtTime(700 + 5200 * k, n, 0.04); s.playbackRate.setTargetAtTime(0.86 + 0.3 * k, n, 0.05); p?.pan.setTargetAtTime(clamp(pan, -1, 1) * 0.7, n, 0.05); },
      stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.05); s.stop(c.currentTime + 0.4); },
    };
  }

  /* أجواء المشهد: تتداخل مع سابقتها، ثم تُحرَّر ذاكرة السابقة */
  async ambience(id) {
    this.ambId = this.scene = id; this.surface = SURFACE[id] || 'glass';
    if (this.amb && this.amb.id !== id) {
      const { s, g, key } = this.amb, n = this.ctx.currentTime;
      g.gain.setTargetAtTime(0, n, 0.4); s.stop(n + 2.4);
      this.amb = null; this.bank.delete(key); this.asked.delete(key);
    }
    await this.prepare(id);
    const key = 'ambience-' + id, list = this.bank.get(key);
    if (!list?.length || this.ambId !== id || this.amb) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = list[0]; g.gain.value = 0; g.gain.setTargetAtTime(1, c.currentTime, 0.7);
    s.connect(g); g.connect(this.ambBus); s.start(0, this.loop(s, key));
    this.amb = { id, s, g, key };
  }
}

/* ---------- بدائل مولّدة لملف لم يصل ---------- */
const made = new Map();
const REC = {
  flip: [0.22, (t, n) => n() * 0.5 * Math.exp(-t * 16) * Math.sin(Math.PI * Math.min(1, t / 0.1))],
  settle: [0.4, (t, n) => (Math.sin(t * 2300 * 6.28) * 0.35 + Math.sin(t * 3710 * 6.28) * 0.22 + n() * 0.35 * Math.exp(-t * 90)) * Math.exp(-t * 17)],
  clink: [0.3, t => (Math.sin(t * 2800 * 6.28) * 0.4 + Math.sin(t * 4630 * 6.28) * 0.25) * Math.exp(-t * 26)],
  slide: [2, (t, n) => n() * 0.35],
  break: [0.9, (t, n) => n() * Math.exp(-t * 11) * 0.8 + Math.sin(t * (3100 + 900 * Math.sin(t * 60)) * 6.28) * 0.25 * Math.exp(-t * 7)],
  lift: [0.16, (t, n) => n() * 0.3 * Math.exp(-t * 26)],
  whoosh: [0.5, (t, n) => n() * 0.3 * Math.sin(Math.PI * t / 0.5) ** 2],
  pour: [1.1, (t, n) => n() * 0.32 * Math.min(1, t * 8) * Math.min(1, (1.1 - t) * 5)],
  correct: [0.7, t => (Math.sin(t * 660 * 6.28) + Math.sin(t * 990 * 6.28) * (t > 0.1 ? 1 : 0)) * 0.3 * Math.exp(-t * 5)],
  wrong: [0.35, t => Math.sin(t * 190 * 6.28) * 0.4 * Math.exp(-t * 9)],
  point: [0.35, t => Math.sin(t * 1320 * 6.28) * 0.3 * Math.exp(-t * 10)],
  complete: [1, t => (Math.sin(t * 523 * 6.28) + Math.sin(t * 659 * 6.28) + Math.sin(t * 784 * 6.28)) * 0.17 * Math.exp(-t * 3.4)],
  tick: [0.07, t => Math.sin(t * 1500 * 6.28) * 0.5 * Math.exp(-t * 70)],
  answers: [0.5, (t, n) => n() * 0.12 * Math.sin(Math.PI * t / 0.5)],
  touch: [0.18, (t, n) => (n() * 0.25 + Math.sin(t * 120 * 6.28) * 0.5) * Math.exp(-t * 26)],
  board: [0.4, (t, n) => (n() * 0.3 + Math.sin(t * 140 * 6.28) * 0.5) * Math.exp(-t * 12)],
  hover: [0.05, t => Math.sin(t * 2100 * 6.28) * 0.3 * Math.exp(-t * 90)],
  click: [0.06, t => Math.sin(t * 900 * 6.28) * 0.5 * Math.exp(-t * 70)],
};
function synth(ctx, name) {
  if (made.has(name)) return made.get(name);
  const r = REC[name]; let b = null;
  if (r) {
    const [d, f] = r, n = Math.floor(d * ctx.sampleRate); b = ctx.createBuffer(1, n, ctx.sampleRate);
    const a = b.getChannelData(0); let lp = 0; const noise = () => { lp += (Math.random() * 2 - 1 - lp) * 0.6; return lp; };
    for (let i = 0; i < n; i++) a[i] = f(i / ctx.sampleRate, noise);
  }
  made.set(name, b);
  return b;
}
