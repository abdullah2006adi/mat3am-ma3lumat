/* غبار الخزف الدقيق: نفخات ناعمة تتسع وتخبو فوق موضع الكسر. مؤثر خفيف لا يحجب الشظايا. */

import { Container, Sprite } from '../../vendor/pixi.min.mjs';
import { clamp, outCubic, ramp } from '../core/ease.js';
import { createRng } from '../core/rng.js';
import { softPuff } from './soft.js';

export class Dust extends Container {
  constructor(cam, x, y, seed, { n = 13, tint = 0xdfe4ee, strength = 0.2 } = {}) {
    super({ eventMode: 'none' });
    const rng = createRng('dust' + seed);
    this.cam = cam; this.o = {};
    this.p = Array.from({ length: n }, (_, i) => {
      const s = new Sprite(softPuff(i % 3)), a = rng.range(0, 6.283), r = rng.range(2, 11);
      s.anchor.set(0.5); s.tint = tint; s.rotation = rng.range(0, 6.283); this.addChild(s);
      return { s, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.7, z: rng.range(0.6, 5), vx: Math.cos(a) * rng.range(5, 17), vy: Math.sin(a) * rng.range(3, 9), vz: rng.range(2, 9), size: rng.range(4.5, 9.5), spin: rng.range(-0.5, 0.5), born: rng.range(0, 0.12), life: rng.range(0.75, 1.35), k: strength * rng.range(0.55, 1) };
    });
  }

  /* t بالثواني منذ ارتطام القطع بالطاولة */
  update(t) {
    for (const p of this.p) {
      const u = (t - p.born) / p.life, on = u > 0 && u < 1;
      p.s.visible = on;
      if (!on) continue;
      const e = outCubic(clamp(u * 1.3)), o = this.cam.project(p.x + p.vx * e, p.y + p.vy * e, Math.max(0.5, p.z + p.vz * e), this.o), d = p.size * (0.7 + 1.9 * e) * o.scale;
      p.s.position.set(o.x, o.y); p.s.scale.set(d / 64, d * 0.72 / 64); p.s.rotation += p.spin * 0.004;
      p.s.alpha = p.k * ramp(u, 0, 0.08) * (1 - u) ** 1.6;
    }
  }
}