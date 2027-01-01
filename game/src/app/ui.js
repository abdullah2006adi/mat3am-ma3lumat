/* الشاشات: البداية، والإيقاف المؤقت، والنتيجة، والمصادر، وتدوير الجهاز. عناصر HTML فوق المسرح. */

import { CUSTOM, GAME_NAME, GRADUAL, LEVELS } from '../../settings.js';
import { num } from './text.js';

export const $ = (s, r = document) => r.querySelector(s);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const LICENSES = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.ar', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/deed.ar',
  'SIL OFL 1.1': 'https://openfontlicense.org', MIT: 'https://opensource.org/license/mit',
};
export const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${num(n)} ${few}` : `${num(n)} ${many}`);

const plates = n => count(n, 'صحن واحد', 'صحنان', 'صحون', 'صحناً'), right = n => count(n, 'جواب صحيح', 'جوابان صحيحان', 'أجوبة صحيحة', 'جواباً صحيحاً');

/* ينكسر السطر بعد الفاصلة وحدها */
const brief = (all, good) => [plates(all), right(good)].map(s => s.replaceAll(' ', '\u00a0')).join('، ');

export class UI {
  constructor({ audio, on }) {
    this.audio = audio; this.on = on; this.level = null;
    document.title = GAME_NAME;
    $('#gameName').textContent = GAME_NAME;
    for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { audio.unlock(); audio.play('click', { gain: 0.35 }); on[b.dataset.act]?.(); });
    const box = $('#levels');
    const modes = { gradual: { ...GRADUAL, about: 'من السهل إلى الصعب' }, custom: { ...CUSTOM, about: '' } };
    for (const [id, l] of Object.entries({ ...LEVELS, ...modes })) {
      const b = el('button', 'level'); b.type = 'button'; b.dataset.level = id; b.setAttribute('role', 'radio');
      b.append(el('strong', '', l.name), el('span', '', l.about ?? brief(l.correct + l.wrong, l.correct)));
      b.addEventListener('click', () => { audio.unlock(); audio.play('click', { gain: 0.35 }); this.setLevel(id); on.level?.(id); });
      box.append(b);
    }
    this.syncMute();
  }

  setLevel(id) {
    this.level = id;
    for (const b of document.querySelectorAll('.level')) b.setAttribute('aria-checked', String(b.dataset.level === id));
  }

  /* لوحة «مخصص»: صف أزرار لكل اختيار. pick المختار الآن، وchange تأخذ الاختيار الجديد */
  custom(pick, change) {
    const row = (key, title, items) => {
      const box = el('div', 'opts'), line = el('div', 'optrow'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', title);
      for (const [v, text] of items) {
        const b = el('button', 'opt', text); b.type = 'button'; b.dataset[key] = v; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(pick[key] === v));
        b.addEventListener('click', () => {
          this.audio.unlock(); this.audio.play('click', { gain: 0.35 });
          for (const o of box.children) o.setAttribute('aria-checked', String(o === b));
          pick = { ...pick, [key]: v }; change(pick);
        });
        box.append(b);
      }
      line.append(el('b', '', title), box); return line;
    };
    const numbers = list => list.map(v => [v, num(v)]);
    $('#customRows').replaceChildren(
      row('plates', 'عدد الصحون', numbers(CUSTOM.plates)), row('correct', 'الإجابات الصحيحة', numbers(CUSTOM.correct)),
      row('speed', 'سرعة اللخبطة', Object.entries(CUSTOM.speed).map(([v, s]) => [v, s.name])), row('shuffle', 'مدة اللخبطة بالثواني', numbers(CUSTOM.shuffle)));
  }
  /* few عدد الأسئلة التي لا تكفي إجاباتها ما اختاره */
  customAbout(pick, few) {
    $('.level[data-level=custom] span').textContent = brief(pick.plates, pick.correct);
    $('#customNote').textContent = few ? `يلزم لكل سؤال ${num(pick.correct)} صحيحة و${num(pick.plates - pick.correct)} غير صحيحة. ${count(few, 'سؤال واحد إجاباته', 'سؤالان إجاباتهما', 'أسئلة إجاباتها', 'سؤالاً إجاباتها')} أقل من ذلك، فسيظهر بالموجود منها.` : '';
  }

  lockLevel(on) { $('#levels').hidden = on; $('#changeLevel').hidden = on; }

  show(id) {
    for (const s of document.querySelectorAll('.screen')) { const on = s.id === id; s.classList.toggle('on', on); s.inert = !on; }
    document.body.dataset.screen = id || 'play';
    /* داخل درس آخر لا يُنقل التركيز قبل أن يلمس اللاعب اللعبة */
    if (id && (window.parent === window || navigator.userActivation?.hasBeenActive)) $('#' + id + ' .primary')?.focus({ preventScroll: true });
  }

  /* تأكيد قصير على زر «تعديل الأسئلة» بعد الحفظ */
  saved(text) { const b = $('#editBtn span'); this.label ||= b.textContent; b.textContent = text; clearTimeout(this.back); this.back = setTimeout(() => { b.textContent = this.label; }, 3500); }

  syncMute() { const b = $('#mute'), m = this.audio.muted; b.classList.toggle('off', m); b.setAttribute('aria-label', m ? 'تشغيل الصوت' : 'كتم الصوت'); b.setAttribute('aria-pressed', String(m)); }

  /* انتظار الشبكة بين سؤالين. لا يظهر إن كان أقصر من نصف ثانية */
  busy(on) { if (on !== this.waiting) { this.waiting = on; $('#busy').classList.toggle('on', on); } }

  progress(v) { $('#bar').style.setProperty('--p', v); }
  error(msg) { $('#errText').textContent = msg; this.show('error'); }
  rotate(on) { $('#rotate').hidden = !on; }

  /* v ما يشغله الطباخ من يمين شاشة النتيجة، من 0 إلى 1 */
  room(v) { $('#result').style.setProperty('--chef', v.toFixed(4)); }

  result(sum, { embedded }) {
    const r = sum.max ? sum.score / sum.max : 0;
    $('#resScore').textContent = num(sum.score); $('#resMax').textContent = num(sum.max);
    $('#resTitle').textContent = r >= 0.999 ? 'مائدة كاملة!' : r >= 0.7 ? 'أحسنت، عين يقظة!' : r >= 0.4 ? 'بداية طيبة، والتركيز يزيدك' : 'لا بأس، راجع الأجوبة ثم أعد المحاولة';
    const list = $('#resList'); list.replaceChildren();
    for (const [i, q] of sum.questions.entries()) {
      const li = el('li'), head = el('div', 'qhead');
      head.append(el('b', '', `${num(i + 1)}. ${q.text}`), el('i', '', `${num(q.found)} من ${num(q.need)}`));
      const ans = el('div', 'answers');
      for (const a of q.correct) ans.append(el('span', a.found ? 'ok' : 'miss', a.text));
      li.append(head, ans); list.append(li);
    }
    $('#toLesson').hidden = !embedded;
    this.show('result');
    list.scrollTop = 0;
  }

  credits(items) {
    const box = $('#credList'); box.replaceChildren();
    /* رخصة CC BY تشترط رابط المصدر ورابط الرخصة وبيان ما عُدّل. اللعبة لا تتصل بها، ولا تُفتح إلا بضغطة اللاعب */
    const link = (text, url) => Object.assign(el('a', '', text), { href: url, target: '_blank', rel: 'noopener noreferrer' });
    for (const c of items) {
      const li = el('li'), law = LICENSES[c.license];
      li.append(el('b', '', c.name), ' · ', Object.assign(el('bdi', '', c.author), { dir: /[\u0600-\u06ff]/.test(c.author) ? 'rtl' : 'ltr' }), ' · ', law ? link(c.license, law) : c.license);
      if (c.note) li.append(` · عُدّل: ${c.note}`);
      if (c.url) li.append(' · ', link('المصدر', c.url));
      box.append(li);
    }
  }
}
