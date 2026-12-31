/* غبار معلّق في شعاع الشمس: ذرات بطيئة لا تُرى إلا حيث يمر الضوء، وتلمع لحظة كلما دارت.
   beam: محور الشعاع على الشاشة [س0، ص0، س1، ص1] ونصف عرضه عند طرفيه، بوحدات اللعبة.
   الموضع دالة في الزمن وحده، فلا تقفز الذرات عند العودة من الإيقاف */

import { Container, Sprite } from '../../vendor/pixi.min.mjs';
import { clamp, lerp, ramp, smooth } from '../core/ease.js';
import { softDot } from './soft.js';

const TAU = Math.PI * 2, rnd = i => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const sway = (t, p) => (Math.sin(t + p * TAU) + Math.sin(t * 1.61 + p * 17) + Math.sin(t * 0.37 + p * 41)) / 3;

export class Motes extends Container {
  constructor({ beam, count = 110, tint = 0xffe3b4, gain = 0.95 }) {
    super({ eventMode: 'none' });
    const [x0, y0, x1, y1, w0, w1] = beam, len = Math.hypot(x1 - x0, y1 - y0);
    Object.assign(this, { x0, y0, w0, w1, len, dx: (x1 - x0) / len, dy: (y1 - y0) / len, gain });
    this.list = Array.from({ length: count }, (_, i) => {
      const s = new Sprite(softDot()), r = k => rnd(i * 7 + k), far = r(0) < 0.16;      /* قليل منها قريب من العدسة: أكبر وأبهت */
      s.anchor.set(0.5); s.blendMode = 'add'; s.tint = tint;
      s.scale.set((far ? 10 + 10 * r(1) : 3 + 4.4 * r(1) ** 2) / 64);
      this.addChild(s);
      return { s, u: r(2), v: r(3) * 2 - 1, su: (r(4) < 0.5 ? -1 : 1) * (0.008 + 0.02 * r(5)), p: r(6), turn: 0.5 + 1.6 * r(1), k: far ? 0.15 : 0.45 + 0.55 * r(5) };
    });
  }

  update(t) {
    for (const m of this.list) {
      const u = (((m.u + t * m.su) % 1) + 1) % 1, w = lerp(this.w0, this.w1, u), v = m.v + 0.22 * sway(t * 0.31, m.p);
      const a = u * this.len + 7 * sway(t * 0.83, m.p + 0.3), b = v * w + 7 * sway(t * 0.71, m.p + 0.6);
      m.s.position.set(this.x0 + this.dx * a - this.dy * b, this.y0 + this.dy * a + this.dx * b);
      const lit = smooth(clamp((1 - Math.abs(v)) * 1.8)) * ramp(u, 0, 0.14) * (1 - ramp(u, 0.86, 1));
      m.s.alpha = this.gain * m.k * lit * (0.34 + 0.66 * Math.max(0, Math.sin(t * m.turn + m.p * TAU)) ** 5);
    }
  }
}
