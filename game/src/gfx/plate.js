/* مجسم الصحن المبسّط: سطح دوّار من المقطع نفسه الذي صُنع به الصحن في الاستوديو.
   تُسقطه البطاقة الرسومية بالكاميرا الموحدة، فتتبعه الكتابة والظل والانعكاس بدقة تامة. */

import { Geometry, GlProgram, Mesh, Shader, Texture } from '../../vendor/pixi.min.mjs';
import { PROFILE, POSE } from '../app/pose.js';

let shared = null;

/* ترتيب الرسم من الأبعد إلى الأقرب، وهو يختلف بحسب ما تراه الكاميرا.
   قفا الصحن: الوجه، ثم الحافة، ثم المنحدر الخلفي، ثم القاعدة، ثم حلقة القدم. ووجهه: العكس، فلا يظهر من القفا إلا ما برز خلف الحافة */
export function plateGeometry(seesFace = false, seg = 72) {
  if (shared) return shared[+seesFace];
  const chain = [...PROFILE.face, ...PROFILE.edge, ...PROFILE.slope, ...PROFILE.foot, ...PROFILE.base];
  const nF = PROFILE.face.length, nE = PROFILE.edge.length, nS = PROFILE.slope.length, nK = PROFILE.foot.length;
  const pos = [], depth = [], nor = [], part = [];
  chain.forEach(([r, d], i) => {
    const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
    let tr = b[0] - a[0], th = -(b[1] - a[1]);
    if (r === 0) { tr = i ? -1 : 1; th = 0; }
    const l = Math.hypot(tr, th), nr = -th / l, nh = tr / l;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t);
      pos.push(r * c, r * q); depth.push(d); nor.push(nr * c, nr * q, nh); part.push(i < nF ? 0 : i < nF + nE ? 1 : 2);
    }
  });
  const band = (idx, i0, i1) => {
    for (let i = i0; i < i1; i++) for (let s = 0; s < seg; s++) {
      const a = i * (seg + 1) + s, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  };
  const e0 = nF - 1, s0 = nF + nE - 1, k0 = s0 + nS, b0 = k0 + nK;
  const back = [[0, e0], [e0, s0], [s0, k0], [b0, chain.length - 1], [k0, b0]], face = [[k0, b0], [b0, chain.length - 1], [s0, k0], [e0, s0], [0, e0]];
  shared = [back, face].map(order => {
    const idx = [];
    for (const [i0, i1] of order) band(idx, i0, i1);
    return new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array(pos), format: 'float32x2' },
        aDepth: { buffer: new Float32Array(depth), format: 'float32' },
        aNormal: { buffer: new Float32Array(nor), format: 'float32x3' },
        aPart: { buffer: new Float32Array(part), format: 'float32' },
      },
      indexBuffer: new Uint32Array(idx),
    });
  });
  return shared[+seesFace];
}

export const PLATE_VERTEX_HEAD = `#version 300 es
in vec2 aPosition;
in float aDepth;
in vec3 aNormal;
in float aPart;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uCam;      /* البعد البؤري، جيب الميل، جيب تمامه، ارتفاع الكاميرا */
uniform float uDist;
uniform vec3 uC, uE, uU, uN;
uniform float uMir;     /* 1 الصحن، و-1 صورته في الطاولة */

/* من الفراغ إلى الشاشة: x وy بوحدات اللعبة، وz العمق */
vec3 toScreen(vec3 p) {
  float dy = p.y + uDist, dz = p.z - uCam.w, w = dy * uCam.z - dz * uCam.y;
  return vec3(uCam.x * p.x / w, -uCam.x * (dy * uCam.y + dz * uCam.z) / w, w);
}
vec4 toClip(vec3 s) {
  vec2 q = (uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(s.xy, 1.0)).xy;
  float w = s.z / 300.0;
  return vec4(q * w, 0.0, w);
}
`;

const VERT = PLATE_VERTEX_HEAD + `
out vec2 vLocal;
out vec3 vN;
out vec3 vV;
out float vPart;
void main() {
  vec3 p = uC + aPosition.x * uE + aPosition.y * uU - aDepth * uN;
  vec3 n = aNormal.x * uE + aNormal.y * uU + aNormal.z * uN;
  p.z *= uMir; n.z *= uMir;
  vLocal = aPosition; vN = n; vPart = aPart;
  vV = vec3(0.0, -uDist, uCam.w) - p;
  gl_Position = toClip(toScreen(p));
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec3 vN;
in vec3 vV;
in float vPart;
uniform sampler2D uInk;
uniform float uInkAlpha, uGlow, uFade, uHover;
uniform vec3 uBase, uRim, uInkCol;
out vec4 finalColor;
void main() {
  vec3 N = normalize(vN), V = normalize(vV);
  if (dot(N, V) < 0.0) discard;
  vec3 L = normalize(vec3(-0.4, -0.5, 0.77));
  float r = length(vLocal), d = 0.6 + 0.4 * max(dot(N, L), 0.0);
  float s = pow(max(dot(N, normalize(L + V)), 0.0), 50.0);
  vec3 c = uBase;
  if (vPart < 0.5) {
    float w = fwidth(r) + 0.02;
    float band = smoothstep(9.7 - w, 9.7 + w, r) * (1.0 - smoothstep(12.0 - w, 12.0 + w, r));
    float line = smoothstep(9.25 - w, 9.25, r) * (1.0 - smoothstep(9.36, 9.36 + w, r)) + smoothstep(12.3, 12.3 + w, r);
    c = mix(c, uRim, clamp(band * 0.55 + line, 0.0, 1.0));
    vec2 uv = vec2(0.5 + vLocal.x / ${(2 * POSE.ink).toFixed(1)}, 0.5 - vLocal.y / ${(2 * POSE.ink).toFixed(1)});
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) c = mix(c, uInkCol, texture(uInk, uv).a * uInkAlpha);
  } else if (vPart < 1.5) c = uRim;
  vec3 col = c * d + s * 0.3 + uHover * vec3(0.16, 0.14, 0.09) + uGlow * vec3(0.10, 0.075, 0.02);
  finalColor = vec4(col, 1.0) * uFade;
}`;

let program = null;

export class PlateMesh extends Mesh {
  constructor(cam, look, mirror = false) {
    program ||= GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'plate-simple' });
    const f3 = v => ({ value: new Float32Array(v), type: 'vec3<f32>' });
    super({
      geometry: plateGeometry(),
      shader: new Shader({
        glProgram: program,
        resources: {
          plate: {
            uCam: { value: new Float32Array([cam.f, cam.s, cam.c, cam.height]), type: 'vec4<f32>' },
            uDist: { value: cam.distance, type: 'f32' }, uMir: { value: mirror ? -1 : 1, type: 'f32' },
            uC: f3([0, 0, 0]), uE: f3([1, 0, 0]), uU: f3([0, 0, 1]), uN: f3([0, -1, 0]),
            uBase: f3(look.base), uRim: f3(look.rim), uInkCol: f3(look.ink),
            uInkAlpha: { value: 0, type: 'f32' }, uGlow: { value: 0, type: 'f32' }, uFade: { value: 1, type: 'f32' }, uHover: { value: 0, type: 'f32' },
          },
          uInk: Texture.EMPTY.source,
        },
      }),
    });
    this.cullable = false;
    this.eventMode = 'none';
  }

  get u() { return this.shader.resources.plate.uniforms; }
  setInk(texture) { this.shader.resources.uInk = texture.source; }

  setFrame(x, y, f) {
    const u = this.u;
    u.uC[0] = x + f.c[0]; u.uC[1] = y + f.c[1]; u.uC[2] = f.c[2];
    u.uE.set(f.e); u.uU.set(f.u); u.uN.set(f.n);
  }
}
