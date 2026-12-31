/* الشبكة الضعيفة: يعيد المحاولة مرتين بعد مهلة قصيرة قبل أن يستسلم.
   واتصال معلّق يُقطع ويُعاد: حين ينتقل الجوال من شبكة إلى أخرى قد يبقى الطلب ينتظر إلى الأبد بلا خطأ. */

export const rest = ms => new Promise(f => setTimeout(f, ms));

export async function retry(job, waits = [500, 1800]) {
  for (const ms of waits) try { return await job(); } catch { await rest(ms); }
  return job();
}

/* الحكم على الشبكة كلها لا على طلب بعينه: المعلّق ألا يصل شيء من أي طلب طول هذه المدة.
   أما طلب ينتظر دوره والبقية تصل فليس معلّقاً، مهما أبطأت الشبكة */
const TEST = new URLSearchParams(globalThis.location?.search).has('test'), QUIET = TEST ? 5000 : 20000;
export const LATE = TEST ? 8000 : 25000;      /* أطول انتظار لمشهد جديد بين سؤالين */
const live = new Set();
let beat = 0, watch = 0;
const alive = () => { beat = performance.now(); };
function guard() {
  const stop = new AbortController();
  if (!live.size) alive();
  live.add(stop);
  watch ||= setInterval(() => {
    if (!live.size) { clearInterval(watch); watch = 0; }
    else if (performance.now() - beat > QUIET) { alive(); for (const s of live) s.abort(new Error('توقف الاتصال')); }
  }, 1000);
  return stop;
}

/* يحمّل الملف كاملاً. part تُستدعى بما وصل منه، من 0 إلى 1 */
export const load = (url, part, how) => retry(async () => {
  const stop = guard();
  try {
    const r = await fetch(url, { ...how, signal: stop.signal });
    alive();
    if (!r.ok) throw new Error(`${String(url).split('/').pop()}: ${r.status}`);
    const size = +r.headers.get('content-length') || 0, reader = r.body.getReader(), parts = [];
    for (let n = 0; ;) {
      const { done, value } = await reader.read();
      alive();
      if (done) break;
      parts.push(value); n += value.length;
      if (size) part?.(Math.min(1, n / size));
    }
    part?.(1);
    return new Blob(parts, { type: r.headers.get('content-type') || '' });
  } finally { live.delete(stop); }
});

export const loadJson = async (url, how) => JSON.parse(await (await load(url, null, how)).text());

/* ينتظر العمل، لكن لا أكثر من المهلة */
export const within = (ms, job) => Promise.race([Promise.resolve(job).catch(() => null), rest(ms)]);
