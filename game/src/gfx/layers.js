/* رسّامو الطبقات المصوَّرة:
   RefMesh   مجسم الصحن المبسّط تُلبَس عليه لقطات Unreal بالإسقاط، للوقوف والقلب والتقديم. الكتابة بين اللون واللمعان.
   ProjQuad  لقطة تُنقل من موضعها إلى موضع آخر على المستوى نفسه بمنظور صحيح، للصحن المقلوب والظل والانعكاس، ومعها ضبابية الحركة.
   LoopQuad  مقطع قصير متصل: نار أو بخار أو ماء. */

import { Geometry, GlProgram, Mesh, Shader, State, Texture } from '../../vendor/pixi.min.mjs';
import { plateGeometry, PLATE_VERTEX_HEAD } from './plate.js';
import { POSE } from '../app/pose.js';

export const MAX_REF = 5;
const N = MAX_REF;
const arr = (n, type, size) => ({ value: new Float32Array(n * size), type, size });
const f3 = v => ({ value: new Float32Array(v), type: 'vec3<f32>' });
/* ضوء الحافة حين يمر المؤشر: ناعم، ويشتد نحو الحافة، ولا يمحو تفاصيل الصحن. r نصف القطر (سم) */
const RIM = '(0.07 + 0.63 * smoothstep(8.5, 13.0, r))';
export const FOOT = 2.62;                                  /* عمق حلقة القدم خلف مستوى الحافة (سم) */

/* ---------- المجسم ---------- */
/* هل يحجب جدار الصحن القريب نقطة من باطنه؟ p موضعها على وجهه، وd عمقها، وL اتجاه الكاميرا منها بمحاور الصحن.
   الدوائر من المقطع الجانبي: شفة القاع، ووسط الحافة، وطرفها */
const BLOCKED = `
float blocked(vec2 p, float d, vec3 L, float soft) {
  if (L.z <= 0.0) return 0.0;
  float h = 0.0, r = length(p);
  vec2 K[3]; K[0] = vec2(8.95, 1.02); K[1] = vec2(10.5, 0.50); K[2] = vec2(12.8, 0.0);
  for (int k = 0; k < 3; k++) if (d > K[k].y + 0.06 && r < K[k].x - 0.12) h = max(h, smoothstep(K[k].x + 0.02, K[k].x + 0.02 + 2.0 * soft, length(p + L.xy * ((d - K[k].y) / L.z))));
  return h;
}`;

const MESH_VERT = PLATE_VERTEX_HEAD + BLOCKED + `
uniform vec3 uRC[${N}], uRE[${N}], uRU[${N}], uRN[${N}];   /* موضع الصحن واتجاهه في كل لقطة */
uniform float uRM[${N}];                                   /* -1 إن كانت اللقطة معكوسة */
uniform float uPush;
out vec2 vLocal;
out vec3 vN, vV, vL;
out float vPart, vDepth;
out vec3 vR0, vR1, vR2, vR3, vR4;                          /* موضع النقطة في كل لقطة: (س×ع، ص×ع، ع) */
out float vF0, vF1, vF2, vF3, vF4;                         /* مواجهتها للكاميرا فيها */
void ref(int i, vec3 q, vec3 n, out vec3 s, out float f) {
  float m = uRM[i];
  vec3 p = uRC[i] + m * q.x * uRE[i] + q.y * uRU[i] + q.z * uRN[i];
  vec3 k = m * n.x * uRE[i] + n.y * uRU[i] + n.z * uRN[i];
  vec3 c = toScreen(p);
  s = vec3(c.xy * c.z, c.z);
  vec3 v = vec3(0.0, -uDist, uCam.w) - p;
  f = dot(normalize(k), normalize(v));
  if (aPart < 0.5) f *= 1.0 - blocked(aPosition, aDepth, vec3(m * dot(v, uRE[i]), dot(v, uRU[i]), dot(v, uRN[i])), 0.5);
}
void main() {
  /* يُدفع السطح إلى الخارج قليلاً كي تأتي الحافة الناعمة من الصورة لا من المجسم */
  vec3 q = vec3(aPosition, -aDepth) + aNormal * uPush;
  vec3 p = uC + q.x * uE + q.y * uU + q.z * uN;
  vLocal = aPosition; vPart = aPart; vDepth = aDepth;
  vN = aNormal.x * uE + aNormal.y * uU + aNormal.z * uN;
  vV = vec3(0.0, -uDist, uCam.w) - p;
  vL = vec3(dot(vV, uE), dot(vV, uU), dot(vV, uN));
  ref(0, q, aNormal, vR0, vF0); ref(1, q, aNormal, vR1, vF1); ref(2, q, aNormal, vR2, vF2); ref(3, q, aNormal, vR3, vF3); ref(4, q, aNormal, vR4, vF4);
  gl_Position = toClip(toScreen(p));
}`;

const MESH_FRAG = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec3 vN, vV, vL;
in float vPart, vDepth;
in vec3 vR0, vR1, vR2, vR3, vR4;
in float vF0, vF1, vF2, vF3, vF4;
uniform sampler2D uBody, uGloss, uInk;
const float CRISP = -0.5;                                   /* صورة الصحن أدق من شاشة 1080 بثلث فقط: بلا هذا تُمزج بنسخة نصف الدقة فتلين النقشة */
uniform vec4 uBT[${N}], uGT[${N}];                         /* من الشاشة إلى الأطلس: مقياس ثم إزاحة */
uniform float uRW[${N}];
uniform float uInkAlpha, uClear, uGlow, uHover, uFade, uShade;
uniform vec3 uInkCol, uRim;
out vec4 finalColor;` + BLOCKED + `
vec3 lin(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
void main() {
  vec3 Nn = normalize(vN), V = normalize(vV);
  float seen = vPart < 0.5 ? 1.0 - blocked(vLocal, vDepth, vL, clamp(0.05 * length(vL) / max(vL.z, 1e-3), 0.05, 1.2)) : 1.0;
  if (seen < 0.01) discard;
  vec4 body = vec4(0.0);
  vec3 gloss = vec3(0.0);
  float sum = 0.0, cover = 0.0;
#define REF(i, R, F) if (uRW[i] > 0.0) { vec2 s = R.xy / R.z; float w = uRW[i] * (0.02 + smoothstep(0.0, 0.22, F)); vec4 t = texture(uBody, s * uBT[i].xy + uBT[i].zw, CRISP); body += w * t; cover = max(cover, t.a * smoothstep(0.0, 0.25, w)); gloss += w * texture(uGloss, s * uGT[i].xy + uGT[i].zw).rgb; sum += w; }
  REF(0, vR0, vF0) REF(1, vR1, vF1) REF(2, vR2, vF2) REF(3, vR3, vF3) REF(4, vR4, vF4)
  body /= sum; gloss /= sum;
  /* قد تقع حافة إحدى اللقطتين الممزوجتين داخل الصحن: تغلب اللقطة التي تراه كاملاً، وإلا ظهر خط شبه شفاف */
  if (cover > body.a) body *= cover / max(body.a, 1e-3);
  vec3 c = body.rgb;
  if (uInkAlpha > 0.0 && vPart < 0.5) {
    vec2 uv = vec2(0.5 + vLocal.x / ${(2 * POSE.ink).toFixed(1)}, 0.5 - vLocal.y / ${(2 * POSE.ink).toFixed(1)});
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
      /* الحبر يمتص الضوء المنتشر، واللمعات الحادة تمر فوقه كاملة لأنه تحت الطلاء. تُخفف الغشاوة العامة وحدها كي لا يبهت النص */
      float t = texture(uInk, uv).a * uInkAlpha;
      vec3 g = lin(gloss), d = max(lin(c) - g, 0.0);
      c = pow(d * mix(vec3(1.0), uInkCol, t) + g - uClear * t * min(g, vec3(0.15)), vec3(1.0 / 2.2));
    }
  }
  float r = length(vLocal), edge = smoothstep(11.6, 13.0, r) * (0.35 + 0.65 * pow(1.0 - max(dot(Nn, V), 0.0), 1.5));
  c = mix(c, body.a * uRim, uHover * ${RIM});
  c += body.a * uGlow * (edge * 0.55 + 0.05) * vec3(1.0, 0.74, 0.34);
  finalColor = vec4(c * uShade, body.a) * (uFade * seen);
}`;

let meshProgram = null, quadProgram = null, quadGeo = null;

export class RefMesh extends Mesh {
  /* clear: كم يُخفف من الغشاوة فوق الحبر (0..1) */
  constructor(cam, { body, gloss, ink, rim, clear = 0.6 }) {
    meshProgram ||= GlProgram.from({ vertex: MESH_VERT, fragment: MESH_FRAG, name: 'plate-film' });
    /* ما أدار ظهره للكاميرا تستبعده البطاقة الرسومية مثلثاً مثلثاً، فيأتي حد الصحن من المجسم ناعماً. القطع داخل البكسل يتدرج */
    const state = State.for2d(); state.culling = true;
    super({
      geometry: plateGeometry(), state,
      shader: new Shader({
        glProgram: meshProgram,
        resources: {
          plate: {
            uCam: { value: new Float32Array([cam.f, cam.s, cam.c, cam.height]), type: 'vec4<f32>' },
            uDist: { value: cam.distance, type: 'f32' }, uPush: { value: 0.14, type: 'f32' },
            uC: f3([0, 0, 0]), uE: f3([1, 0, 0]), uU: f3([0, 0, 1]), uN: f3([0, -1, 0]),
            uRC: arr(3, 'vec3<f32>', N), uRE: arr(3, 'vec3<f32>', N), uRU: arr(3, 'vec3<f32>', N), uRN: arr(3, 'vec3<f32>', N), uRM: arr(1, 'f32', N),
            uBT: arr(4, 'vec4<f32>', N), uGT: arr(4, 'vec4<f32>', N), uRW: arr(1, 'f32', N),
            uInkAlpha: { value: 0, type: 'f32' }, uGlow: { value: 0, type: 'f32' }, uHover: { value: 0, type: 'f32' }, uFade: { value: 1, type: 'f32' }, uShade: { value: 1, type: 'f32' },
            uInkCol: f3(ink), uRim: f3(rim), uClear: { value: clear, type: 'f32' },
          },
          uBody: body.source, uGloss: gloss.source, uInk: Texture.EMPTY.source,
        },
      }),
    });
    this.eventMode = 'none';
  }

  get u() { return this.shader.resources.plate.uniforms; }
  setInk(texture) { this.shader.resources.uInk = texture.source; }

  setFrame(x, y, f) {
    const u = this.u;
    u.uC[0] = x + f.c[0]; u.uC[1] = y + f.c[1]; u.uC[2] = f.c[2];
    u.uE.set(f.e); u.uU.set(f.u); u.uN.set(f.n);
    this.geometry = plateGeometry(f.n[0] * -u.uC[0] + f.n[1] * (-u.uDist - u.uC[1]) + f.n[2] * (u.uCam[3] - u.uC[2]) > 0);      /* أيّ جهتيه تواجه الكاميرا؟ */
  }

  /* refs: [{pose, w, m}] */
  setRefs(refs) {
    const u = this.u;
    for (let i = 0; i < N; i++) {
      const r = refs[i];
      u.uRW[i] = r ? r.w : 0;
      if (!r) continue;
      const p = r.pose, f = p.frame;
      u.uRM[i] = r.m;
      u.uRC[i * 3] = p.x + f.c[0]; u.uRC[i * 3 + 1] = p.y + f.c[1]; u.uRC[i * 3 + 2] = f.c[2];
      u.uRE.set(f.e, i * 3); u.uRU.set(f.u, i * 3); u.uRN.set(f.n, i * 3);
      u.uBT.set(p.bodyUV, i * 4); u.uGT.set(p.glossUV || p.bodyUV, i * 4);
    }
  }
}

/* ---------- المستوى ---------- */
export const QUAD_VERT = `#version 300 es
in vec2 aPosition;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
uniform vec4 uBox;
out vec2 vS;
void main() {
  vS = mix(uBox.xy, uBox.zw, aPosition);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vS, 1.0)).xy, 0.0, 1.0);
}`;

const QUAD_FRAG = `#version 300 es
precision highp float;
in vec2 vS;
uniform sampler2D uAtlas;
uniform mat3 uH[${N}];
uniform vec4 uRect[${N}];
uniform float uRW[${N}];
uniform vec2 uVel;
uniform float uTaps, uFade, uHover, uShade, uAlpha, uHalo;      /* uShade وuAlpha: كم يبقى من ضوء الصورة ومن عتمتها. uHalo: صفر، أو نصف قطر ما تحيط به هالة المؤشر على الطاولة (سم) */
uniform vec3 uRim;
uniform mat3 uPlate, uFoot;               /* من الشاشة إلى مستوى حافة الصحن، وإلى مستوى حلقة قدمه (سم من مركزه) */
out vec4 finalColor;
vec4 tap(vec2 s) {
  vec4 c = vec4(0.0);
  for (int i = 0; i < ${N}; i++) {
    if (uRW[i] <= 0.0) continue;
    vec3 q = uH[i] * vec3(s, 1.0);
    vec2 uv = q.xy / q.z, m = step(uRect[i].xy, uv) * step(uv, uRect[i].zw);
    c += uRW[i] * m.x * m.y * texture(uAtlas, uv);
  }
  return c;
}
void main() {
  vec4 c = vec4(0.0);
  int n = int(uTaps);
  if (n < 2) c = tap(vS);
  else {
    /* إزاحة تختلف من بكسل لآخر تخفي تدرج النسخ إن تباعدت. وإن تقاربت فلا تدرج، والإزاحة تنقّط الخطوط الدقيقة */
    float j = mix(0.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), smoothstep(0.7, 1.8, length(uVel) / float(n)));
    for (int k = 0; k < 12; k++) { if (k >= n) break; c += tap(vS + uVel * ((float(k) + j) / float(n) - 0.5)); }
    c /= float(n);
  }
  c *= vec4(vec3(uShade), uAlpha);
  if (uHover > 0.002) {
    vec3 q = uPlate * vec3(vS, 1.0);
    vec2 P = q.xy / q.z;
    float r = length(P);
    /* على الصحن ضوء حافة، وعلى الطاولة حوله هالة خفيفة تتلاشى خلال أربعة سنتيمترات ونصف */
    if (uHalo > 0.5) c.rgb += uHover * uRim * pow(max(1.0 - (r > uHalo ? (r - uHalo) / 4.5 : (uHalo - r) / 2.0), 0.0), 2.4);
    else {
      /* النقطة على ظهر الصحن لا على مستوى حافته: يُقدَّر عمقها من مقطعه، فيطابق الضوء ضوء المجسم حين يبدأ القلب */
      vec3 k = uFoot * vec3(vS, 1.0);
      vec2 K = k.xy / k.z;
      for (int i = 0; i < 5; i++) { float n = max(10.2 - r, 0.0); r = 0.5 * r + 0.5 * length(mix(P, K, clamp((0.45 + 0.24 * (12.8 - r) + 0.28 * n * n) / ${FOOT.toFixed(2)}, 0.0, 1.0))); }
      r *= smoothstep(8.15, 8.45, length(K));
      c.rgb = mix(c.rgb, c.a * uRim, uHover * ${RIM});
    }
  }
  finalColor = c * uFade;
}`;

export const quadGeometry = () => quadGeo ||= new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) });

export class ProjQuad extends Mesh {
  constructor(atlas, rim, halo = 0) {
    quadProgram ||= GlProgram.from({ vertex: QUAD_VERT, fragment: QUAD_FRAG, name: 'plate-quad' });
    super({
      geometry: quadGeometry(),
      shader: new Shader({
        glProgram: quadProgram,
        resources: {
          quad: {
            uBox: { value: new Float32Array(4), type: 'vec4<f32>' }, uH: arr(9, 'mat3x3<f32>', N), uRect: arr(4, 'vec4<f32>', N), uRW: arr(1, 'f32', N),
            uVel: { value: new Float32Array(2), type: 'vec2<f32>' }, uTaps: { value: 1, type: 'f32' }, uFade: { value: 1, type: 'f32' }, uHover: { value: 0, type: 'f32' }, uShade: { value: 1, type: 'f32' }, uAlpha: { value: 1, type: 'f32' }, uRim: f3(rim), uHalo: { value: halo, type: 'f32' }, uPlate: { value: new Float32Array(9), type: 'mat3x3<f32>' }, uFoot: { value: new Float32Array(9), type: 'mat3x3<f32>' },
          },
          uAtlas: atlas.source,
        },
      }),
    });
    this.eventMode = 'none';
  }

  get u() { return this.shader.resources.quad.uniforms; }
}

/* ---------- المقطع المتصل ---------- */
/* نار وبخار وماء، إطاراتها كلها في صورة واحدة. يُمزج كل إطار بتاليه هنا فتبقى الحركة ناعمة على أي سرعة عرض، ثم يُضاف الناتج إلى ما تحته:
   add للبخار والماء، وscreen للنار: تتشبع حيث تتراكب ألسنتها كما في الكاميرا، فلا يخضرّ لونها ولا يبيضّ */
const LOOP_FRAG = `#version 300 es
precision highp float;
in vec2 vS;
uniform sampler2D uAtlas;
uniform vec4 uAt;                         /* موضع الإطارين في الصورة */
uniform vec2 uPixel;
uniform float uMix;
out vec4 finalColor;
void main() { finalColor = mix(texture(uAtlas, (uAt.xy + vS) * uPixel), texture(uAtlas, (uAt.zw + vS) * uPixel), uMix); }`;
let loopProgram = null;

export class LoopQuad extends Mesh {
  constructor(t, { cols, n, fps, blend = 'add' }) {
    loopProgram ||= GlProgram.from({ vertex: QUAD_VERT, fragment: LOOP_FRAG, name: 'film-loop' });
    const w = t.width / cols, h = t.height / Math.ceil(n / cols);
    super({
      geometry: quadGeometry(),
      shader: new Shader({
        glProgram: loopProgram,
        resources: {
          loop: {
            uBox: { value: new Float32Array([0, 0, w, h]), type: 'vec4<f32>' }, uAt: { value: new Float32Array(4), type: 'vec4<f32>' },
            uPixel: { value: new Float32Array([1 / t.width, 1 / t.height]), type: 'vec2<f32>' }, uMix: { value: 0, type: 'f32' },
          },
          uAtlas: t.source,
        },
      }),
    });
    this.n = n; this.fps = fps; this.at = i => [(i % cols) * w, Math.floor(i / cols) * h];
    this.blendMode = blend; this.eventMode = 'none';
  }

  update(t) {
    const f = t * this.fps, i = Math.floor(f), u = this.shader.resources.loop.uniforms;
    u.uAt.set(this.at(i % this.n)); u.uAt.set(this.at((i + 1) % this.n), 2); u.uMix = f - i;
  }
}
/* ---------- مصفوفات ---------- */
/* إسقاط مستوٍ: أصله c ومحوراه e وu ← الشاشة. عمودية الترتيب كما تريدها البطاقة الرسومية */
export function planeMatrix(cam, c, e, u) {
  const col = (v, o) => {
    const x = v[0], y = v[1] + (o ? cam.distance : 0), z = v[2] - (o ? cam.height : 0);
    return [cam.f * x, -cam.f * (y * cam.s + z * cam.c), y * cam.c - z * cam.s];
  };
  return [...col(e, 0), ...col(u, 0), ...col(c, 1)];
}

export function invert3(m, out = []) {
  const [a, b, c, d, e, f, g, h, i] = m;        /* أعمدة: (a b c) (d e f) (g h i) */
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C);
  out[0] = A * D; out[1] = (c * h - b * i) * D; out[2] = (b * f - c * e) * D;
  out[3] = B * D; out[4] = (a * i - c * g) * D; out[5] = (c * d - a * f) * D;
  out[6] = C * D; out[7] = (b * g - a * h) * D; out[8] = (a * e - b * d) * D;
  return out;
}

/* a × b، وكلاهما أعمدة */
export function mul3(a, b, out = []) {
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return out;
}

/* مصفوفة تنقل المربع من صفر إلى واحد إلى شكل رباعي: أركانه أعلى اليسار ثم مع عقارب الساعة */
export function squareToQuad(p) {
  const x0 = p[0], y0 = p[1], x1 = p[2], y1 = p[3], x2 = p[4], y2 = p[5], x3 = p[6], y3 = p[7];
  const ax = x1 - x2, bx = x3 - x2, cx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, cy = y0 - y1 + y2 - y3, D = ax * by - bx * ay;
  const g = (cx * by - bx * cy) / D, h = (ax * cy - cx * ay) / D;
  return [x1 - x0 + g * x1, y1 - y0 + g * y1, g, x3 - x0 + h * x3, y3 - y0 + h * y3, h, x0, y0, 1];
}

/* تحويل الشاشة إلى إحداثيات الأطلس: مقياس ثم إزاحة */
export const uvMatrix = t => [t[0], 0, 0, 0, t[1], 0, t[2], t[3], 1];
