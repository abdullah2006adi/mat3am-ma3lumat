/* رسّام الغطاء الفضي: مجسمه المبسّط تُلبَس عليه لقطات Unreal بالإسقاط، كالصحن.
   وفي الخلط السريع تتسع حوافه في اتجاه الحركة، وتُجمع نسخ متقاربة من لقطاته، فتخرج ضبابية الحركة من الصورة نفسها. */

import { Geometry, GlProgram, Mesh, Shader, State } from '../../vendor/pixi.min.mjs';
import { RINGS } from '../app/lid.js';
import { MAX_REF } from './layers.js';
import { PLATE_VERTEX_HEAD } from './plate.js';

const N = MAX_REF, TAPS = 12;
const arr = (n, type, size) => ({ value: new Float32Array(n * size), type, size: n });
const f3 = v => ({ value: new Float32Array(v), type: 'vec3<f32>' });
const list = f => Array.from({ length: N }, (_, i) => f(i)).join(' ');
let geometry = null, program = null;

/* من الأسفل إلى الأعلى: كل حلقة تُرسم فوق ما وراءها، فلا حاجة إلى مخزن عمق */
function lidGeometry(seg = 72) {
  if (geometry) return geometry;
  const pos = [], depth = [], nor = [], part = [], idx = [], n = RINGS.length;
  RINGS.forEach(([r, z], i) => {
    const a = RINGS[Math.max(0, i - 1)], b = RINGS[Math.min(n - 1, i + 1)], dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz);
    const nr = r === 0 ? 0 : dz / l, nz = r === 0 ? 1 : -dr / l;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t);
      pos.push(r * c, r * q); depth.push(-z); nor.push(nr * c, nr * q, nz); part.push(i / n);
    }
  });
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) {
    const a = i * (seg + 1) + s, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return geometry = new Geometry({
    attributes: {
      aPosition: { buffer: new Float32Array(pos), format: 'float32x2' }, aDepth: { buffer: new Float32Array(depth), format: 'float32' },
      aNormal: { buffer: new Float32Array(nor), format: 'float32x3' }, aPart: { buffer: new Float32Array(part), format: 'float32' },
    },
    indexBuffer: new Uint32Array(idx),
  });
}

const VERT = PLATE_VERTEX_HEAD + `
uniform vec3 uRC[${N}];                                    /* مركز قاعدة الغطاء في كل لقطة */
uniform float uRM[${N}];                                   /* -1 إن كانت اللقطة معكوسة */
uniform vec2 uVel;                                         /* ما يقطعه أثناء فتحة الغالق، بوحدات الشاشة */
uniform float uPush;
out vec3 vN, vV;
${list(i => `out vec3 vR${i}; out float vF${i};`)}         /* موضع النقطة في كل لقطة: (س×ع، ص×ع، ع)، ومواجهتها للكاميرا فيها */
void ref(int i, vec3 q, vec3 n, vec2 grow, float w, out vec3 s, out float f) {
  vec3 p = uRC[i] + vec3(uRM[i] * q.x, q.yz), k = vec3(uRM[i] * n.x, n.yz), c = toScreen(p);
  c.xy += vec2(uRM[i], 1.0) * grow * (w / c.z);
  s = vec3(c.xy * c.z, c.z);
  f = dot(normalize(k), normalize(vec3(0.0, -uDist, uCam.w) - p));
}
void main() {
  /* يُدفع السطح إلى الخارج قليلاً كي تأتي الحافة الناعمة من الصورة لا من المجسم */
  vec3 q = vec3(aPosition, -aDepth) + aNormal * uPush;
  vec3 p = uC + q.x * uE + q.y * uU + q.z * uN;
  vN = aNormal.x * uE + aNormal.y * uU + aNormal.z * uN;
  vV = vec3(0.0, -uDist, uCam.w) - p;
  vec3 s = toScreen(p);
  /* وفي الحركة السريعة تُمد الحواف نصف المسافة إلى كل جهة */
  vec2 grow = vec2(0.0);
  float L = length(uVel);
  if (L > 0.5) { vec2 d = toScreen(p + 0.05 * vN).xy - s.xy; grow = 0.5 * uVel * clamp(4.0 * dot(d, uVel) / (L * max(length(d), 1e-5)), -1.0, 1.0); }
  ${list(i => `ref(${i}, q, aNormal, grow, s.z, vR${i}, vF${i});`)}
  gl_Position = toClip(vec3(s.xy + grow, s.z));
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vN, vV;
${list(i => `in vec3 vR${i}; in float vF${i};`)}
uniform sampler2D uLid;
uniform vec4 uBT[${N}], uRect[${N}];                       /* من الشاشة إلى الأطلس: مقياس ثم إزاحة، وحدود اللقطة فيه */
uniform float uRW[${N}], uRG[${N}];                        /* وزن اللقطة، ونسبة حجمها إلى حجم الغطاء الآن مع جهتها */
uniform vec2 uVel;
uniform float uTaps, uHover, uFade;
uniform vec3 uRim;
out vec4 finalColor;
vec4 c = vec4(0.0);
float sum = 0.0, cover = 0.0;
void add(int i, vec3 R, float F, float n, float j) {
  if (uRW[i] <= 0.0) return;
  vec2 s = R.xy / R.z, v = uVel * vec2(uRG[i], abs(uRG[i]));
  vec4 t = vec4(0.0);
  for (int k = 0; k < ${TAPS}; k++) {
    if (float(k) >= n) break;
    vec2 uv = (s + v * ((float(k) + j) / n - 0.5)) * uBT[i].xy + uBT[i].zw, m = step(uRect[i].xy, uv) * step(uv, uRect[i].zw);
    t += m.x * m.y * texture(uLid, uv, -0.5);
  }
  t /= n;
  float w = uRW[i] * (0.02 + smoothstep(0.0, 0.22, F));
  c += w * t; sum += w; cover = max(cover, t.a * smoothstep(0.0, 0.25, w));
}
void main() {
  float n = max(uTaps, 1.0);
  float j = mix(0.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), smoothstep(0.7, 1.8, length(uVel) / n));      /* كما في layers.js */
  ${list(i => `add(${i}, vR${i}, vF${i}, n, j);`)}
  c /= sum;
  /* قد تقع حافة إحدى اللقطتين الممزوجتين داخل الغطاء: تغلب التي تراه كاملاً، وإلا ظهر خط شبه شفاف */
  if (cover > c.a) c *= cover / max(c.a, 1e-3);
  /* ضوء الحافة حين يمر المؤشر: على ما انحرف من القبة عن العين */
  float e = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
  c.rgb = mix(c.rgb, c.a * uRim, uHover * (0.05 + 0.60 * pow(e, 2.6)));
  finalColor = c * uFade;
}`;

export class LidMesh extends Mesh {
  constructor(cam, { atlas, rim }) {
    program ||= GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'lid-film' });
    const state = State.for2d(); state.culling = true;
    super({
      geometry: lidGeometry(), state,
      shader: new Shader({
        glProgram: program,
        resources: {
          lid: {
            uCam: { value: new Float32Array([cam.f, cam.s, cam.c, cam.height]), type: 'vec4<f32>' },
            uDist: { value: cam.distance, type: 'f32' }, uPush: { value: 0.14, type: 'f32' },
            uC: f3([0, 0, 0]), uE: f3([1, 0, 0]), uU: f3([0, 1, 0]), uN: f3([0, 0, 1]),
            uRC: arr(N, 'vec3<f32>', 3), uRM: arr(N, 'f32', 1), uRG: arr(N, 'f32', 1), uBT: arr(N, 'vec4<f32>', 4), uRect: arr(N, 'vec4<f32>', 4), uRW: arr(N, 'f32', 1),
            uVel: { value: new Float32Array(2), type: 'vec2<f32>' }, uTaps: { value: 1, type: 'f32' }, uHover: { value: 0, type: 'f32' }, uFade: { value: 1, type: 'f32' }, uRim: f3(rim),
          },
          uLid: atlas.source,
        },
      }),
    });
    this.cam = cam; this.eventMode = 'none';
  }

  get u() { return this.shader.resources.lid.uniforms; }

  /* refs: [{pose, w, m}]. vel: ما يقطعه على الشاشة أثناء فتحة الغالق. gap: المسافة بين نسخ الضبابية */
  set(x, y, f, refs, vel, gap) {
    const u = this.u, size = (a, b, c) => this.cam.project(a, b, c, o).scale, o = {}, L = Math.hypot(vel[0], vel[1]);
    u.uC[0] = x + f.c[0]; u.uC[1] = y + f.c[1]; u.uC[2] = f.c[2];
    u.uE.set(f.e); u.uU.set(f.u); u.uN.set(f.n);
    const now = size(u.uC[0], u.uC[1], u.uC[2]);
    u.uTaps = L > 1 ? Math.min(TAPS, Math.ceil(L / gap) + 3) : 1;
    u.uVel[0] = u.uTaps > 1 ? vel[0] : 0; u.uVel[1] = u.uTaps > 1 ? vel[1] : 0;
    for (let i = 0; i < N; i++) {
      const r = refs[i];
      u.uRW[i] = r ? r.w : 0;
      if (!r) continue;
      const p = r.pose;
      u.uRC.set(p.at, i * 3); u.uRM[i] = r.m; u.uRG[i] = r.m * size(...p.at) / now;
      u.uBT.set(p.lidUV, i * 4); u.uRect.set(p.lidRect, i * 4);
    }
  }
}
