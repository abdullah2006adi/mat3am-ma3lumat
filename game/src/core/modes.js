/* الوضعان الإضافيان: «متدرج» يوزع المستويات على الأسئلة، و«مخصص» يبني مستوى مما اختاره اللاعب. منطق خالص بلا رسم. */

/* مستوى كل سؤال من n سؤالاً. ما بقي بعد القسمة يُعطى لأكبر كسر، وعند التساوي للأسهل: خمسة أسئلة ← 2 و2 و1 */
export function gradualSteps(n, share) {
  const ids = Object.keys(share), sum = ids.reduce((s, k) => s + share[k], 0);
  const exact = ids.map(k => n * share[k] / sum), got = exact.map(v => Math.floor(v + 1e-9));
  const rest = ids.map((_, i) => i).sort((a, b) => { const d = (exact[b] - got[b]) - (exact[a] - got[a]); return Math.abs(d) > 1e-9 ? d : a - b; });
  for (let left = n - got.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) got[rest[i]]++;
  return ids.flatMap((id, i) => Array(got[i]).fill(id));
}

/* اختيار محفوظ أو مرسل: ما ليس في القوائم يعود إلى أوله */
export function customPick(cfg, raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, f = cfg.first, one = k => (cfg[k].includes(r[k]) ? r[k] : f[k]);
  return { plates: one('plates'), correct: one('correct'), speed: Object.hasOwn(cfg.speed, r.speed) ? r.speed : f.speed, shuffle: one('shuffle') };
}

/* الاختيار ← مستوى بصيغة LEVELS نفسها */
export function customLevel(cfg, pick) {
  const { swap, together, feints, motionBlur } = cfg.speed[pick.speed];
  return { name: cfg.name, plates: pick.plates, correct: pick.correct, wrong: pick.plates - pick.correct, look: cfg.look[pick.plates], shuffle: pick.shuffle, swap, together, feints, motionBlur };
}
