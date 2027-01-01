/* الربط بمنصة «استعداد»: اللعبة داخل إطار في الدرس، وتتكلم بمفردات المنصة نفسها.

   الدرس يرسل بعد أن تقول اللعبة {iste:'ready'}:
     {iste:'init', questions:[...], level:'easy', name:'اسم آخر', count:5, state:{...}}
       questions  بصيغة questions.json نفسها. إن غابت استعملت اللعبة ملفها
       level      اختياري: يثبّت المستوى ويخفي الاختيار: easy أو medium أو hard أو gradual أو custom
       custom     مع المستوى custom:  {plates:8, correct:3, speed:'medium', shuffle:10}
   واللعبة ترسل عند النهاية:
     {iste:'submit', data:{auto, written, scores, extra, obj:[{label, ok}]}}
       auto   النقاط          scores.max  أعلى نتيجة
       obj    سطر لكل سؤال: ok حين وُجدت أجوبته كلها
     {iste:'home'} حين يضغط اللاعب «رجوع إلى الدرس»
   والدرس يستطيع أن يرسل {iste:'stop'} لإيقاف الصوت والحركة. */

export class Host {
  constructor() {
    this.embedded = window.parent !== window;
    this.init = null; this.onStop = null; this.waiters = [];
    if (!this.embedded) return;
    addEventListener('message', e => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || typeof m !== 'object' || typeof m.iste !== 'string') return;
      if (m.iste === 'init') { this.init = m; for (const f of this.waiters.splice(0)) f(m); }
      else if (m.iste === 'stop') this.onStop?.();
    });
  }

  post(m) { if (this.embedded) try { window.parent.postMessage(m, '*'); } catch { /* الإطار أُزيل */ } }

  /* ينتظر أسئلة الدرس قليلاً، فإن لم تصل فاللعبة تعمل بملفها */
  async hello(ms = 1500) {
    if (!this.embedded) return null;
    this.post({ iste: 'ready', game: 'suhoon' });
    if (this.init) return this.init;
    return Promise.race([new Promise(r => this.waiters.push(r)), new Promise(r => setTimeout(() => r(null), ms))]);
  }

  submit(sum) {
    this.post({
      iste: 'submit',
      data: {
        auto: sum.score, written: '',
        scores: { max: sum.max, level: sum.level },
        extra: Object.fromEntries(sum.questions.map((q, i) => [`سؤال ${i + 1}`, `${q.text}: ${q.found} من ${q.need}، والأخطاء ${q.mistakes}`])),
        obj: sum.questions.map(q => ({ label: q.text, ok: q.found === q.need })),
      },
    });
  }

  home() { this.post({ iste: 'home' }); }
}
