/* مخطِّط الخلط: منطق خالص بلا رسم.
   1) لكل توزيع صحون تُحسب كل التبديلات الممكنة ومساراتها المنحنية، ويُستبعد ما فيه تصادم أو حجب زائد أو خروج عن الطاولة.
   2) تُبنى الجولة من التبديلات السليمة وحدها، ومنها ما يصلح أن يقع معاً.
   المسار نفسه الذي فُحص هنا هو الذي يُعرض على الشاشة (الدالة positionAt). */

import { BODIES, TABLE } from './layout.js';
import { minJerk } from './ease.js';

const STEPS = 40;                      /* نقاط المسار: متساوية البعد على طوله، وعندها يُفحص */
const SAFETY = 0.35;                   /* هامش إضافي يغطي ما بين النقاط */
const PEAK_SPEED = 400;                /* أعلى سرعة لحظية (سم/ث) كي تستطيع العين التتبع */
const PEAK_RATIO = 1.875;              /* ذروة منحنى minJerk نسبةً إلى متوسطه */
/* شكل القوس:
   رقم        جيب مرفوع إلى هذه القوة: 1 بيضوي، والأكبر ينطلق مستقيماً ثم ينحني
   [بدء، تمام] يدخل الممر مستقيماً ثم ينحرف جانباً: للتبديل بين الصفين حين تتقارب الصحون */
const SHAPES = [1, 1.5, 2, 3, [0.12, 0.40], [0.16, 0.42], [0.18, 0.38]];
const HS = [...Array.from({ length: 39 }, (_, i) => (i - 19) * 3), -16.5, -14.25, -13.5, 13.5, 14.25, 16.5].sort((a, b) => a - b);
/* ---------- شكل الجسم كما يراه اللاعب، لحساب الحجب ----------
   كل حلقة: نصف القطر والارتفاع عن الطاولة */
export const SILHOUETTES = {
  plate: [[13, 0.4], [12.4, 0.9], [8.6, 2.0], [7.6, 2.6]],
  /* مقطع الغطاء في studio/lid.py: الحافة، فالقبة، فالمقبض */
  dome: [[14.2, 0.3], [13.42, 1.1], [13.34, 2.5], [12.73, 5.0], [11.35, 7.5], [9.39, 9.5], [6.94, 11.0], [4.39, 11.9], [1.6, 12.5], [0.8, 13.1], [0.75, 13.6], [1.3, 14.1], [1.98, 14.8], [1.7, 15.4]],
};

/* يُكمل حساباً مقسّماً إلى آخره */
const drain = it => { let r; do r = it.next(); while (!r.done); return r.value; };

const VIEW = { sin: Math.sin(20.5 * Math.PI / 180), cos: Math.cos(20.5 * Math.PI / 180) };   /* أقل زاوية نظر، عند الصف الخلفي */
const occCache = new Map();

function* occlusion(shape) {
  const rings = SILHOUETTES[shape];
  const inside = (X, Y) => rings.some(([r, z]) => (X / r) ** 2 + ((Y - z * VIEW.cos) / (r * VIEW.sin)) ** 2 <= 1);
  const pts = [];
  for (let X = -15; X <= 15; X += 0.75) for (let Y = -6; Y <= 18; Y += 0.75) if (inside(X, Y)) pts.push([X, Y]);
  const w = 17, h = 34, data = new Float32Array(w * h);
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      const sx = i * 2, sy = j * 2 * VIEW.sin;
      let n = 0;
      for (const [X, Y] of pts) if (inside(X + sx, Y + sy)) n++;
      data[i * h + j] = n / pts.length;
    }
    yield;
  }
  const t = { w, h, data };
  occCache.set(shape, t);
  return t;
}

/* الجزء المحجوب من صحن خلفه صحن آخر أمامه بمقدار dy وإلى جانبه بمقدار dx */
export function hiddenFraction(shape, dx, dy) {
  const t = occCache.get(shape) || drain(occlusion(shape));
  const i = Math.min(t.w - 1, Math.abs(dx) / 2), j = Math.min(t.h - 1, Math.abs(dy) / 2);
  const i0 = Math.floor(i), j0 = Math.floor(j), i1 = Math.min(t.w - 1, i0 + 1), j1 = Math.min(t.h - 1, j0 + 1);
  const a = i - i0, b = j - j0, d = t.data, H = t.h;
  return (d[i0 * H + j0] * (1 - a) + d[i1 * H + j0] * a) * (1 - b) + (d[i0 * H + j1] * (1 - a) + d[i1 * H + j1] * a) * b;
}

/* ---------- المسار ----------
   يُرسم القوس أولاً، ثم تُوزع عليه نقاط متساوية البعد، فتكون السرعة ناعمة على طوله ولا تقفز عند المنحنى.
   move: {xs, ys, len} وللخداع أيضاً {feint: true, turn: الجزء المقطوع من الطريق قبل العودة} */
const M = 96, COS = Float64Array.from({ length: M + 1 }, (_, i) => Math.cos(Math.PI * i / M));
const X = new Float64Array(M + 1), Y = new Float64Array(M + 1), S = new Float64Array(M + 1);
/* انحراف كل شكل عن الخط المستقيم على طول الطريق، ونهايته العظمى 1 في وسطه */
const SIDE = SHAPES.map(k => Float64Array.from({ length: M + 1 }, (_, i) => {
  if (typeof k === 'number') return Math.sin(Math.PI * i / M) ** k;
  const p = (1 - COS[i]) / 2, q = Math.min(p, 1 - p), v = Math.min(1, Math.max(0, (q - k[0]) / (k[1] - k[0])));
  return v * v * (3 - 2 * v);
}));

function curve(A, B, nx, ny, h, side) {
  for (let i = 0; i <= M; i++) {
    const c = COS[i], s = side[i] * h;
    X[i] = (A.x + B.x) / 2 + (A.x - B.x) / 2 * c + nx * s;
    Y[i] = (A.y + B.y) / 2 + (A.y - B.y) / 2 * c + ny * s;
  }
}

/* نقاط على القوس المحسوب في X وY، متساوية البعد على المقياس S */
function sample(A, B, h) {
  const xs = new Array(STEPS + 1), ys = new Array(STEPS + 1), len = S[M];
  for (let i = 0, j = 0; i <= STEPS; i++) {
    const want = len * i / STEPS;
    while (j < M - 1 && S[j + 1] < want) j++;
    const f = Math.min(1, Math.max(0, (want - S[j]) / (S[j + 1] - S[j] || 1)));
    xs[i] = X[j] + (X[j + 1] - X[j]) * f;
    ys[i] = Y[j] + (Y[j + 1] - Y[j]) * f;
  }
  xs[0] = A.x; ys[0] = A.y; xs[STEPS] = B.x; ys[STEPS] = B.y;
  return { xs, ys, len, h };
}

function trace(A, B, nx, ny, h, side) {
  curve(A, B, nx, ny, h, side);
  for (let i = 1; i <= M; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  return sample(A, B, h);
}

/* مساران بمقياس واحد يتبع أسرعهما: كل منهما عند الزاوية نفسها من قوسه، فيلتف حول صاحبه على بُعد ثابت تقريباً.
   يلزم حين تتلاصق الأعمدة: لو سار كل منهما بسرعته وحده لسبق صاحبُ القوس القصير فاقترب من الآخر */
function traceBoth(A, B, nx, ny, h1, h2, side) {
  const step = new Float64Array(M + 1);
  for (const [a, b, h] of [[A, B, h1], [B, A, h2]]) { curve(a, b, nx, ny, h, side); for (let i = 1; i <= M; i++) step[i] += Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]) ** 6; }
  for (let i = 1; i <= M; i++) S[i] = S[i - 1] + step[i] ** (1 / 6);
  curve(A, B, nx, ny, h1, side); const go = sample(A, B, h1);
  curve(B, A, nx, ny, h2, side); return [go, sample(B, A, h2)];
}

/* الموضع بعد قطع الجزء f من طول المسار (منحنى Catmull-Rom ناعم بين النقاط) */
function along(path, f, out) {
  const v = Math.min(1, Math.max(0, f)) * STEPS, i = Math.min(STEPS - 1, Math.floor(v)), t = v - i;
  const a = Math.max(0, i - 1), d = Math.min(STEPS, i + 2), t2 = t * t, t3 = t2 * t;
  const w0 = (-t3 + 2 * t2 - t) / 2, w1 = (3 * t3 - 5 * t2 + 2) / 2, w2 = (-3 * t3 + 4 * t2 + t) / 2, w3 = (t3 - t2) / 2;
  out.x = path.xs[a] * w0 + path.xs[i] * w1 + path.xs[i + 1] * w2 + path.xs[d] * w3;
  out.y = path.ys[a] * w0 + path.ys[i] * w1 + path.ys[i + 1] * w2 + path.ys[d] * w3;
  return out;
}

/* الجزء المقطوع من الطريق عند الزمن u (من 0 إلى 1). الخداع ينطلق كأنه تبديل حقيقي ثم يعود من الطريق نفسه */
export function progressAt(move, u) {
  if (!move.feint) return minJerk(u);
  return move.turn * (u < 0.5 ? minJerk(u * 2) : 1 - minJerk(u * 2 - 1));
}

export function positionAt(move, u, out = { x: 0, y: 0 }) { return along(move, progressAt(move, u), out); }
/* ---------- كل التبديلات السليمة لتوزيع معيّن ---------- */
const planCache = new Map(), jobs = new Map();
const keyOf = (slots, o) => slots.map(s => s.x + ',' + s.y).join('|') + '/' + [o.clearance, o.maxHidden, o.shape].join('/');
const full = o => ({ clearance: 0.6, maxHidden: 1 / 3, shape: 'plate', ...o });
function jobOf(slots, o, key) {
  if (!jobs.has(key)) jobs.set(key, analysing(slots, o, key));
  return jobs.get(key);
}

/* الحساب ثقيل على الجوال، فيُنجز على دفعات قصيرة وشاشة البداية ظاهرة. من احتاجه قبل اكتماله أكمل ما بقي فوراً */
export function analyseLayout(slots, options) {
  const o = full(options), key = keyOf(slots, o);
  return planCache.get(key) || drain(jobOf(slots, o, key));
}

/* يعمل ms ملّي ثانية على الأكثر تقريباً، ويعيد true حين يكتمل */
export function warmLayout(slots, options, ms) {
  const o = full(options), key = keyOf(slots, o);
  if (planCache.has(key)) return true;
  const job = jobOf(slots, o, key), t0 = performance.now();
  do if (job.next().done) return true; while (performance.now() - t0 < ms);
  return false;
}

function* analysing(slots, { clearance, maxHidden, shape }, key) {
  if (!occCache.has(shape)) yield* occlusion(shape);
  const { r: R, tight } = BODIES[shape], need = 2 * R + clearance + SAFETY;
  const lim = {
    x0: TABLE.minX + R + TABLE.edge, x1: TABLE.maxX - R - TABLE.edge,
    y0: TABLE.minY + R + TABLE.edge, y1: TABLE.maxY - R - TABLE.edge,
  };

  const okPair = (dx, dy) => dx * dx + dy * dy >= need * need && (Math.abs(dy) < 1 || hiddenFraction(shape, dx, dy) <= maxHidden);

  const single = (a, b, nx, ny, h, side) => {
    /* ذروة القوس أول ما يخرج عن الطاولة أو يصطدم، فتُفحص قبل حساب المسار كله */
    const px = (a.x + b.x) / 2 + nx * h, py = (a.y + b.y) / 2 + ny * h, e = 1e-6;
    if (px < lim.x0 - e || px > lim.x1 + e || py < lim.y0 - e || py > lim.y1 + e) return null;
    for (const o of slots) if (o !== a && o !== b && (px - o.x) ** 2 + (py - o.y) ** 2 < need * need - 1e-3) return null;
    return clearOf(trace(a, b, nx, ny, h, side), a, b);
  };

  /* المسار بعيد عن الصحون الساكنة وداخل الطاولة؟ */
  const clearOf = (mv, a, b) => {
    let clear = Infinity;
    for (let i = 0; i <= STEPS; i++) {
      const x = mv.xs[i], y = mv.ys[i];
      if (x < lim.x0 || x > lim.x1 || y < lim.y0 || y > lim.y1) return null;
      for (const o of slots) {
        if (o === a || o === b) continue;
        const dx = x - o.x, dy = y - o.y;
        if (!okPair(dx, dy)) return null;
        clear = Math.min(clear, Math.hypot(dx, dy));
      }
    }
    mv.clear = clear;
    return mv;
  };
  const swaps = [];
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const A = slots[i], B = slots[j], L = Math.hypot(B.x - A.x, B.y - A.y);
    const nx = -(B.y - A.y) / L, ny = (B.x - A.x) / L;
    const found = [];
    for (const joint of tight ? [false, true] : [false]) for (const [n, k] of SHAPES.entries()) {
      if (joint) { if (found.length && !found[0].joint) break; yield; }
      /* في المسارين المتزامنين يتحدد البعد بينهما من مجموع القوسين وحده، فيُفحص مرة لكل مجموع قبل حساب أي مسار */
      const around = new Map(), passes = d => {
        if (!around.has(d)) {
          let ok = true;
          for (let i = 0; i <= M && ok; i += 2) ok = okPair((A.x - B.x) * COS[i] + nx * SIDE[n][i] * d, (A.y - B.y) * COS[i] + ny * SIDE[n][i] * d);
          around.set(d, ok);
        }
        return around.get(d);
      };
      const go = [], back = [];
      for (const h of HS) {
        const g = single(A, B, nx, ny, h, SIDE[n]); if (g) go.push(g);
        const r = single(B, A, nx, ny, h, SIDE[n]); if (r) back.push(r);
      }
      for (let g of go) for (let r of back) {
        if (joint) {
          if (!passes(g.h - r.h)) continue;
          [g, r] = traceBoth(A, B, nx, ny, g.h, r.h, SIDE[n]);
          if (!clearOf(g, A, B) || !clearOf(r, B, A)) continue;
        }
        let ok = true, clear = Math.min(g.clear, r.clear);
        for (let t = 0; t <= STEPS && ok; t++) {
          const dx = g.xs[t] - r.xs[t], dy = g.ys[t] - r.ys[t];
          if (!okPair(dx, dy)) ok = false;
          else clear = Math.min(clear, Math.hypot(dx, dy));
        }
        if (!ok) continue;
        const len = Math.max(g.len, r.len);
        /* الأفضل: أقصر مسار، وأوسع فراغ، وأقل التواء */
        const cost = (g.len + r.len) / (2 * L) + 0.9 * Math.max(0, 1 - (clear - need) / 5) * 0.35 + (typeof k === 'number' ? (k - 1) * 0.04 : 0.1);
        found.push({ go: g, back: r, len, cost, joint });
      }
    }
    yield;
    if (!found.length) continue;
    found.sort((p, q) => p.cost - q.cost);
    /* بدائل متباعدة لتسهيل وقوع تبديلين معاً */
    const keep = [];
    for (const f of found) {
      if (keep.every(q => Math.abs(q.go.h - f.go.h) + Math.abs(q.back.h - f.back.h) >= 12)) keep.push(f);
      if (keep.length >= 5 || f.cost > found[0].cost * 1.9) break;
    }
    swaps.push({ i, j, dist: L, options: keep.map(({ go, back, len, cost }) => ({ go, back, len, cost })) });
  }

  /* حركات الخداع: بداية مسار تبديل حقيقي، والصحن الآخر ساكن في مكانه.
     at: مواضع الخداع عند أزمنة متساوية، لفحص اجتماعه مع تبديلات تجري معه */
  const feints = [], p = { x: 0, y: 0 };
  for (const s of swaps) for (const o of s.options.slice(0, 2)) for (const [who, other, path] of [[s.i, s.j, o.go], [s.j, s.i, o.back]]) {
    for (const turn of [0.42, 0.34, 0.27]) {
      const mv = { xs: path.xs, ys: path.ys, len: path.len, h: path.h, feint: true, turn }, q = slots[other], p0 = slots[who];
      let ok = true, far = 0;
      for (let t = 0; t <= STEPS && ok; t++) {
        along(mv, turn * t / STEPS, p);
        if (!okPair(p.x - q.x, p.y - q.y)) ok = false;
        far = Math.max(far, Math.hypot(p.x - p0.x, p.y - p0.y));
      }
      if (ok && far >= 7) { feints.push({ who, move: mv, far }); break; }
    }
  }
  const res = { slots, swaps, feints, okPair };
  planCache.set(key, res); jobs.delete(key);
  return res;
}

/* هل تجري حركات المجموعتين في الوقت نفسه دون تلامس؟ */
const PA = { x: 0, y: 0 }, PB = { x: 0, y: 0 };
function compatible(info, a, b) {
  for (const p of a) for (const q of b) {
    if (!p.feint && !q.feint) {      /* المنحنى الزمني واحد، فالنقاط المتقابلة متزامنة */
      for (let t = 0; t <= STEPS; t++) if (!info.okPair(p.xs[t] - q.xs[t], p.ys[t] - q.ys[t])) return false;
    } else for (let t = 0; t <= 60; t++) {
      positionAt(p, t / 60, PA); positionAt(q, t / 60, PB);
      if (!info.okPair(PA.x - PB.x, PA.y - PB.y)) return false;
    }
  }
  return true;
}
/* عدد التبديلات المتتابعة، وتوزيع السكون بينها بحيث تنتهي في الوقت المحدد تماماً */
export function beatTiming(total, swap, minGap) {
  const n = Math.max(1, Math.floor((total + minGap) / (swap + minGap)));
  const gap = n > 1 ? (total - n * swap) / (n - 1) : 0;
  return { n, gap, start: i => i * (swap + gap) };
}

/* ---------- خطة خلط كاملة ----------
   correct: أرقام الصحون الصحيحة. الصحن رقم i يبدأ في الخانة رقم i. */
export function planShuffle({ slots, correct, level, rng, fairness, shape = 'plate' }) {
  const info = analyseLayout(slots, { clearance: fairness.clearance, maxHidden: fairness.maxHidden, shape });
  const { n, gap, start } = beatTiming(level.shuffle, level.swap, fairness.gapBetweenSwaps);
  /* أطول مسار تلحقه العين في زمن التبديل. التوزيعات الصغيرة صحونها متباعدة، فإن لم يبق فيها تنوع كافٍ سُمح بكل السليم */
  const reach = PEAK_SPEED * level.swap / PEAK_RATIO;
  const within = r => info.swaps.map(s => ({ ...s, options: s.options.filter(o => o.len <= r) })).filter(s => s.options.length);
  let usable = within(reach);
  if (usable.length < Math.min(info.swaps.length, slots.length)) usable = within(reach * 1.35);
  if (usable.length < Math.min(info.swaps.length, 3)) usable = within(Infinity);
  if (!usable.length) throw new Error('لا يوجد تبديل سليم لهذا التوزيع');
  const isCorrect = new Set(correct);
  let minMoves = Math.min(fairness.minMovesForCorrect, n);

  for (let attempt = 0; attempt < 1600; attempt++) {
    /* خلط قصير وصحون صحيحة كثيرة (في الوضع المخصص): لا تتسع المدة لنصيبها كله، فيُكتفى بأقل منه */
    if (attempt && attempt % 400 === 0 && minMoves > 0) minMoves--;
    const at = slots.map((_, i) => i);           /* at[slot] = رقم الصحن */
    const moved = new Array(slots.length).fill(0);
    const beats = [];
    let last = new Set();

    for (let b = 0; b < n; b++) {
      const left = n - b;
      const want = level.together <= 1 ? 1 : pickCount(rng, level.together);
      const chosen = [], busy = new Set(), now = new Set();

      while (chosen.length < want) {
        const cand = [];
        for (const s of usable) {
          const id = s.i + '-' + s.j;
          if (busy.has(s.i) || busy.has(s.j) || last.has(id)) continue;
          let w = 1;
          for (const sl of [s.i, s.j]) {
            const p = at[sl];
            if (isCorrect.has(p)) { const miss = minMoves - moved[p]; w *= miss > 0 ? 2.2 + 6 * miss / left : 1.35; }
            else w *= 1 / (1 + 0.25 * moved[p]);
          }
          cand.push([s, id, w]);
        }
        let done = false;
        while (cand.length && !done) {
          let sum = 0; for (const c of cand) sum += c[2];
          let r = rng.next() * sum, k = 0;
          while (k < cand.length - 1 && (r -= cand[k][2]) > 0) k++;
          const [s, id] = cand[k];
          cand.splice(k, 1);
          const opts = s.options.filter(o => chosen.every(c => compatible(info, [o.go, o.back], [c.o.go, c.o.back])));
          if (!opts.length) continue;
          const o = opts[Math.min(opts.length - 1, Math.floor(rng.next() ** 1.7 * opts.length))];
          chosen.push({ s, o }); busy.add(s.i); busy.add(s.j); now.add(id);
          done = true;
        }
        if (!done) break;
      }
      if (!chosen.length) break;

      const moves = [];
      for (const { s, o } of chosen) {
        moves.push({ plate: at[s.i], from: s.i, to: s.j, xs: o.go.xs, ys: o.go.ys, len: o.go.len });
        moves.push({ plate: at[s.j], from: s.j, to: s.i, xs: o.back.xs, ys: o.back.ys, len: o.back.len });
      }
      if (level.feints && rng.chance(level.feints)) {
        const all = chosen.flatMap(c => [c.o.go, c.o.back]);
        const f = rng.shuffle(info.feints.filter(q => !busy.has(q.who) && q.move.len * q.move.turn * 2 <= reach)).find(q => compatible(info, [q.move], all));
        if (f) moves.push({ plate: at[f.who], from: f.who, to: f.who, ...f.move });
      }
      for (const { s } of chosen) {
        moved[at[s.i]]++; moved[at[s.j]]++;
        [at[s.i], at[s.j]] = [at[s.j], at[s.i]];
      }
      beats.push({ t: start(b), dur: level.swap, moves });
      last = now;
    }

    if (beats.length !== n) continue;
    if (correct.some(p => moved[p] < minMoves)) continue;
    /* لو عادت الصحون الصحيحة كلها إلى الخانات نفسها لصار الخلط بلا معنى */
    const home = new Set(correct);
    if (correct.length < slots.length && at.every((p, s) => home.has(s) === isCorrect.has(p))) continue;
    const slotOf = new Array(slots.length);
    at.forEach((p, s) => { slotOf[p] = s; });
    return { beats, slotOf, moved, minMoves, gap, duration: level.shuffle, attempts: attempt + 1 };
  }
  throw new Error('تعذّر بناء خلط عادل لهذا التوزيع');
}

function pickCount(rng, max) {
  const r = rng.next();
  if (max === 2) return r < 0.42 ? 1 : 2;
  return r < 0.2 ? 1 : r < 0.62 ? 2 : 3;
}

/* مواضع كل الصحون عند لحظة من الخلط: للعرض وللاختبار معاً */
export function shuffleState(plan, slots, time, out = []) {
  const pos = out.length ? out : slots.map(s => ({ x: s.x, y: s.y, move: null, u: 0 }));
  const at = slots.map((_, i) => i);
  for (const p of pos) { p.move = null; p.u = 0; }
  const place = () => at.forEach((slot, plate) => { pos[plate].x = slots[slot].x; pos[plate].y = slots[slot].y; });
  for (const b of plan.beats) {
    if (time >= b.t + b.dur) { for (const m of b.moves) at[m.plate] = m.to; continue; }
    place();
    if (time > b.t) {
      const u = (time - b.t) / b.dur;
      for (const m of b.moves) { positionAt(m, u, pos[m.plate]); pos[m.plate].move = m; pos[m.plate].u = u; }
    }
    return pos;
  }
  place();
  return pos;
}
