/* المقاطع الشفافة: فيديو H.264 نصفه العلوي الألوان (مضروبة في الشفافية) ونصفه السفلي القناع.
   ومقطع الطباخ واحد لكل المشاهد، ويضيئه هنا ضوء المشهد الذي يدخله.
   المقطع يتبع ساعة اللعبة: يقف معها ويسرع معها، ثم تبقى آخر صورة منه ويُحرَّر الفيديو لغيره. */

import { GlProgram, ImageSource, Mesh, Shader } from '../../vendor/pixi.min.mjs';
import { load } from '../core/net.js';
import { invert3, QUAD_VERT, quadGeometry, squareToQuad } from './layers.js';

/* ضوء المشهد على الطباخ، وهو نفسه grade في studio/chef.py: محو الزرقة التي صُوّر بها حيث لا أزرق في المشهد، ثم تعريض وتباين، ولون للمضاء وآخر للظل، وخفوت أسفل الثوب،
   ثم حافة مضيئة من وسط المشهد وأخرى مما خلفه. عرض الحافة واتجاهها من القناع منعّماً: متوسط 32 نقطة حول البكسل، أبعدها أولاً */
const SOFT = 9 / 464;                    /* نصف قطر التنعيم بنسبة إلى عرض المقطع */
const TAPS = [3, 2, 1, 0].flatMap(j => Array.from({ length: 8 }, (_, k) => {
  const r = Math.sqrt(-2 * Math.log(1 - (j + 0.5) / 4)), a = Math.PI * 2 * (k + 0.5 * (j % 2)) / 8;
  return `vec2(${(r * Math.cos(a)).toFixed(5)}, ${(r * Math.sin(a)).toFixed(5)})`;
}));
const LIGHT = `
uniform vec3 uKey, uShadow, uRim, uBack;
uniform vec4 uTone;
uniform vec2 uSoft;
const vec2 TAP[32] = vec2[32](${TAPS.join(', ')});
vec3 light(vec3 c, float a, vec2 uv) {
  vec3 lin = pow(clamp(c / max(a, 0.001), 0.0, 1.0), vec3(2.2));
  float skin = clamp((lin.r / max(lin.g, 0.001) - 1.0) * 1.6, 0.0, 1.0);
  lin = mix(lin, vec3(max(lin.r, lin.g * 0.985), lin.g, min(lin.b, lin.g * (1.0 - 0.38 * skin))), uTone.w);
  float Y = dot(lin, vec3(0.2126, 0.7152, 0.0722)), body = 0.22 + 0.78 * sqrt(Y);
  lin *= pow(Y / 0.5 + 0.001, uTone.y) * uTone.x * mix(uShadow, uKey, pow(min(1.0, Y / 0.6), 0.6));
  lin *= 1.0 - uTone.z * clamp(uv.y - 0.42, 0.0, 1.0) / 0.58;
  float A = 0.0;
  vec2 g = vec2(0.0);
  for (int i = 0; i < 32; i++) {
    float v = textureLod(uVid, clamp(uv + TAP[i] * uSoft, uPix, 1.0 - uPix) * vec2(1.0, 0.5) + vec2(0.0, 0.5), 0.0).g;
    A += v; g += v * TAP[i];
    if (i == 7 && A > 7.92 && a > 0.99) { A = 32.0; break; }      /* داخل الجسم لا حافة */
  }
  g /= length(g) + 0.0001;
  float band = pow(clamp((0.97 - A / 32.0) / 0.42, 0.0, 1.0), 1.3) * body;
  lin += band * (clamp(0.15 + 0.75 * g.x + 0.45 * g.y, 0.0, 1.0) * uRim + clamp(-g.x - 0.1, 0.0, 1.0) * uBack);
  return pow(mix(lin, 0.7 + 0.3 * tanh((lin - 0.7) / 0.3), step(0.7, lin)), vec3(1.0 / 2.2)) * a;
}`;

const frag = lit => `#version 300 es
precision highp float;
in vec2 vS;
uniform sampler2D uVid;
uniform mat3 uH;
uniform vec2 uPix;
uniform float uFade, uShade;${lit ? '' : `
uniform mat3 uTint;                       /* ضوء الموضع الذي نُقل إليه المقطع: مضاعِف اللون وسط الصحن، ثم زيادته نحو يمينه، ثم نحو أعلاه */
uniform vec4 uAt;                         /* وسط الصحن في المقطع، ومقلوب نصف قطره */`}
out vec4 finalColor;${lit ? LIGHT : ''}
void main() {
  vec3 q = uH * vec3(vS, 1.0);
  vec2 uv = q.xy / q.z;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec2 p = clamp(uv, uPix, 1.0 - uPix) * vec2(1.0, 0.5);
  vec3 c = texture(uVid, p).rgb;
  float a = texture(uVid, p + vec2(0.0, 0.5)).g;
  /* تشويش الضغط في المساحة الشفافة يُمحى */
  float k = smoothstep(0.006, 0.028, max(a, max(c.r, max(c.g, c.b))));
  ${lit ? 'if (a > 0.004) c = light(c, a, clamp(uv, uPix, 1.0 - uPix));' : 'c *= uTint * vec3(1.0, clamp((uv - uAt.xy) * uAt.zw, -1.0, 1.0));'}
  finalColor = vec4(c * k * uShade, min(1.0, a * 1.008) * k) * uFade;
}`;
const v3 = v => ({ value: new Float32Array(v), type: 'vec3<f32>' });
const programs = {}, kept = new Map();   /* kept: مقاطع مشتركة بين المشاهد تبقى في الذاكرة */
let born = 0;

/* لا يعمل أكثر من مقطعين معاً، مراعاةً لقيود الآيفون */
export class ClipPool {
  constructor(max = 2) {
    this.urls = new Map();
    this.reels = Array.from({ length: max }, () => {
      const v = document.createElement('video');
      v.muted = v.defaultMuted = v.playsInline = true; v.preload = 'auto';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disableRemotePlayback = true;
      return { v, clip: null };
    });
    /* أول لمسة من اللاعب تأذن للآيفون بتشغيل المقاطع لاحقاً */
    this.bless = () => { for (const r of this.reels) if (!r.clip) r.v.load(); };
    addEventListener('pointerdown', this.bless, { once: true, capture: true });
  }

  /* يحمّل ملف المقطع كاملاً مرة واحدة */
  fetch({ url, shared }) {
    const urls = shared ? kept : this.urls;
    if (!urls.has(url)) {
      const get = load(url).then(b => URL.createObjectURL(b));
      get.catch(() => urls.delete(url));
      urls.set(url, get);
    }
    return urls.get(url);
  }

  take(clip) {
    /* إن انشغلا معاً يُترك أقدمهما على صورته الحالية */
    const r = this.reels.find(q => !q.clip) || this.reels.reduce((a, b) => (a.clip.born < b.clip.born ? a : b));
    r.clip?.freeze();
    r.clip = clip;
    return r;
  }

  destroy() {
    removeEventListener('pointerdown', this.bless, { capture: true });
    for (const r of this.reels) { r.clip?.freeze(); r.v.removeAttribute('src'); r.v.load(); }
    for (const p of this.urls.values()) p.then(u => URL.revokeObjectURL(u), () => {});
    this.reels = []; this.urls.clear();
  }
}

export class Clip extends Mesh {
  /* def: {url, w, h, fps, frames, rect: [س، ص، عرض، ارتفاع]} والمستطيل على الشاشة بوحدات اللعبة. وlight ضوء المشهد على الطباخ.
     وloop: [من، إلى] بالثواني لمقطع يدخل ثم يبقى يدور: أول الحلقة وآخرها صورة واحدة.
     وtint: ضوء كل عمود على مقطع صُوّر في عمود واحد (studio/clips.py)، ويختار منه tint() */
  constructor(pool, def) {
    const G = def.light, name = G ? 'chef' : 'clip', program = programs[name] ||= GlProgram.from({ vertex: QUAD_VERT, fragment: frag(!!G), name });
    const blank = document.createElement('canvas'); blank.width = def.w; blank.height = def.h * 2;      /* يحل محل الفيديو قبل وصوله، وبعد انتهائه */
    const source = new ImageSource({ resource: blank, width: def.w, height: def.h * 2, alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', autoGarbageCollect: false });
    super({
      geometry: quadGeometry(),
      shader: new Shader({
        glProgram: program,
        resources: {
          clip: {
            uBox: { value: new Float32Array(4), type: 'vec4<f32>' }, uH: { value: new Float32Array(9), type: 'mat3x3<f32>' },
            uPix: { value: new Float32Array([0.5 / def.w, 0.5 / def.h]), type: 'vec2<f32>' }, uFade: { value: 1, type: 'f32' }, uShade: { value: 1, type: 'f32' },
            ...(!G && { uTint: { value: new Float32Array([1, 1, 1, 0, 0, 0, 0, 0, 0]), type: 'mat3x3<f32>' }, uAt: { value: new Float32Array(def.tint?.at || [0, 0, 0, 0]), type: 'vec4<f32>' } }),
            ...(G && { uKey: v3(G.key), uShadow: v3(G.shade), uRim: v3(G.rim), uBack: v3(G.warm), uTone: { value: new Float32Array([G.gain, G.contrast, G.fall, G.neutral || 0]), type: 'vec4<f32>' }, uSoft: { value: new Float32Array([SOFT, SOFT * def.w / def.h]), type: 'vec2<f32>' } }),
          },
          uVid: source,
        },
      }),
    });
    Object.assign(this, { pool, def, source, duration: def.frames / def.fps, shown: false, last: -1, reel: null, dead: false, seek: false, prev: 0, pace: 1, born: born++, settled: false, done: false, cut: false, still: blank });
    this.visible = false; this.eventMode = 'none';
    const [x, y, w, h] = def.rect;
    this.place([x, y, x + w, y, x + w, y + h, x, y + h]);
    pool.fetch(def).then(u => { if (!this.dead) this.open(u); }, e => { this.failed = e; console.warn('clip', e.message); });
  }

  get u() { return this.shader.resources.clip.uniforms; }

  /* أركان المقطع على الشاشة: أعلى اليسار ثم مع عقارب الساعة */
  place(p) {
    const b = this.u.uBox;
    b[0] = Math.min(p[0], p[2], p[4], p[6]); b[1] = Math.min(p[1], p[3], p[5], p[7]);
    b[2] = Math.max(p[0], p[2], p[4], p[6]); b[3] = Math.max(p[1], p[3], p[5], p[7]);
    this.u.uH.set(invert3(squareToQuad(p)));
  }

  open(src) {
    const r = this.reel = this.pool.take(this), v = r.v;
    this.source.resource = v;
    if (v.src !== src) v.src = src; else v.currentTime = 0;
    /* الآيفون لا يفك أول صورة قبل طلب التشغيل. وإن رُفض التشغيل عُرض المقطع صورةً صورة */
    v.play()?.then(() => { if (this.reel === r && !this.running) { v.pause(); if (v.currentTime > 0.02) v.currentTime = 0; } }, () => { this.seek = true; });
  }

  /* t زمن المقطع بالثواني، وdt زمن الشاشة منذ الإطار السابق */
  sync(t, dt, manual = false) {
    const r = this.reel, L = this.def.loop;
    if (!r) return;
    if (L && t >= L[1]) t = L[0] + (t - L[0]) % (L[1] - L[0]);
    const v = r.v, F = 1 / this.def.fps, want = Math.min(Math.max(0.25 * F, t), this.duration - 0.5 * F), over = !L && t >= this.duration - 0.75 * F;
    if (dt > 0 && t >= this.prev) this.pace += ((t - this.prev) / dt - this.pace) * 0.5;
    this.prev = t; this.running = t > 0 && !over;
    const still = manual || this.seek || over;
    if (still || !this.running || dt === 0) {
      if (!v.paused && (this.last >= 0 || manual)) v.pause();
      if (still && !v.seeking && v.readyState >= 1 && Math.abs(v.currentTime - want) > 0.5 * F) v.currentTime = want;
    } else {
      const lag = want - v.currentTime;
      if (Math.abs(lag) > 0.28) { if (!v.seeking) v.currentTime = want; }
      else v.playbackRate = Math.min(4, Math.max(0.25, this.pace * (1 + Math.max(-0.3, Math.min(0.4, lag * 3)))));
      if (v.paused) v.play()?.catch(() => {});      /* بعد القفز لا قبله: تشغيل مقطع انتهى يعيده إلى أوله */
    }
    this.settled = Math.abs(v.currentTime - want) <= 0.5 * F && !v.seeking && v.readyState >= 2;
    if (this.done) { this.freeze(); return; }
    if (v.readyState >= 2 && !v.seeking && v.currentTime !== this.last) {
      this.last = v.currentTime; this.shown = true;
      this.source.update();
      if (over && Math.abs(v.currentTime - want) < 1.5 * F) this.done = true;
    }
  }

  /* تبقى آخر صورة في ذاكرة الرسوم، ويعود الفيديو إلى غيره. ونسختها في لوحة تعيدها إن سحب الجوال تلك الذاكرة.
     cut: أُخذ منه الفيديو قبل أن يبلغ آخره */
  freeze() {
    const r = this.reel;
    if (!r) return;
    r.v.pause();
    if (!this.dead && this.shown) { this.still.getContext('2d').drawImage(r.v, 0, 0, this.still.width, this.still.height); this.source.resource = this.still; }
    this.cut = !this.done; r.clip = null; this.reel = null; this.settled = true;
  }

  destroy(o) { this.dead = true; this.freeze(); super.destroy(o); this.source.destroy(); }
}
