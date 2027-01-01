/* شاشة «تعديل الأسئلة»: بطاقة لكل سؤال، فيها خانة السؤال وبجانبها الإجابات الصحيحة وتحتها غير الصحيحة.
   لا يُحفظ شيء حتى يضغط المستخدم «حفظ». */

import { LEVELS, QUESTIONS_PER_GAME, SCENE_ORDER } from '../../settings.js';
import { checkQuestions } from '../core/questions-check.js';
import { parseText, readFile, tableToQuestions, writeFile } from '../core/sheet.js';
import { toHash } from '../core/link.js';
import { $, count, el } from './ui.js';

const most = k => Math.max(...Object.values(LEVELS).map(l => l[k]));
const GROUPS = { correct: { title: 'الإجابات الصحيحة', hint: 'إجابة صحيحة', boxes: most('correct') }, wrong: { title: 'الإجابات غير الصحيحة', hint: 'إجابة غير صحيحة', boxes: most('wrong') } };
const MAX_BOXES = 16, LONG_LINK = 4000;      /* رابط أطول من ذلك قد تقطعه بعض تطبيقات المراسلة */
const FORMAT = 'اجعل في الصف الأول العناوين: «السؤال»، ثم «إجابة صحيحة» لكل عمود صحيح، ثم «إجابة غير صحيحة» لكل عمود غير صحيح.';
const howMany = n => count(n, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالاً');

export class Editor {
  /* load: يعيد الأسئلة الأصلية. save: يحفظ القائمة. close: يعود إلى البداية */
  constructor({ load, save, close }) {
    Object.assign(this, { load, save, close });
    this.list = $('#editList'); this.note = $('#editNote'); this.file = $('#editFile');
    this.plus = el('button', 'plus'); this.plus.type = 'button'; this.plus.append(el('b', '', '+'), 'إضافة سؤال');
    this.plus.addEventListener('click', () => { const c = this.add(); this.touch(); c.scrollIntoView({ block: 'center' }); $('textarea', c).focus(); });
    this.list.append(this.plus);
    $('#editHint').textContent = `تُحفظ التعديلات على هذا الجهاز وحده. وكل لعبة تعرض ${QUESTIONS_PER_GAME} أسئلة من القائمة.`;

    const on = (id, f) => $(id).addEventListener('click', f);
    on('#editSave', () => this.commit());
    on('#editCancel', () => this.cancel());
    on('#editReset', () => this.reset());
    on('#editImport', () => this.file.click());
    on('#editExport', () => this.export());
    on('#editShare', () => this.share());
    this.file.addEventListener('change', () => { const f = this.file.files[0]; this.file.value = ''; if (f) this.import(f); });
    this.list.addEventListener('input', e => { this.grow(e.target); this.touch(); });
    this.list.addEventListener('change', () => this.check());
    this.list.addEventListener('paste', e => this.paste(e));
    /* «إدخال» ينقل إلى الخانة التالية */
    this.list.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input,textarea')) return;
      e.preventDefault(); const f = [...this.list.querySelectorAll('input,textarea')]; (f[f.indexOf(e.target) + 1] || this.plus).focus();
    });
  }

  open(questions) { this.fill(questions); this.dirty = false; this.say(); this.list.scrollTop = 0; }

  get cards() { return [...this.list.querySelectorAll('.card')]; }
  fill(questions) { for (const c of this.cards) c.remove(); for (const q of questions) this.add(q); this.check(); }
  touch() { this.dirty = true; $('#editCancel').textContent = 'إلغاء'; this.sure = false; this.number(); if (this.sharing) this.say(); }      /* رابط ما قبل التعديل لا يبقى ظاهراً */

  /* ---------- البطاقة ---------- */
  add(q = {}, before = this.plus) {
    const card = el('article', 'card'), ask = el('label', 'ask'), box = el('textarea'), del = el('button', 'del', '✕');
    card.keep = Object.fromEntries(Object.entries(q).filter(([k]) => !['text', 'correct', 'wrong'].includes(k)));      /* المشهد والمعرّف إن وُجدا */
    box.rows = 2; box.value = q.text || ''; box.placeholder = 'اكتب السؤال هنا';
    del.type = 'button'; del.addEventListener('click', () => this.remove(card));
    ask.append(el('span', 'name'), box); card.append(del, ask);
    for (const [k, g] of Object.entries(GROUPS)) {
      const set = el('div', `group ${k}`), boxes = el('div', 'boxes'); set.dataset.kind = k;
      set.setAttribute('role', 'group'); set.setAttribute('aria-label', g.title);
      set.append(el('span', 'name', g.title), boxes); card.append(set);
      const values = q[k] || []; for (let i = 0; i < Math.min(MAX_BOXES, Math.max(g.boxes, values.length)); i++) this.box(boxes, k, values[i]);
    }
    card.append(Object.assign(el('ul', 'msgs'), { hidden: true }));
    this.list.insertBefore(card, before); this.number();
    return card;
  }

  box(boxes, kind, value = '') {
    const i = el('input'); i.type = 'text'; i.value = value; i.placeholder = GROUPS[kind].hint; i.autocomplete = 'off'; i.setAttribute('aria-label', `${GROUPS[kind].hint} ${boxes.children.length + 1}`);
    boxes.append(i); return i;
  }

  /* امتلأت الخانات كلها: تظهر خانة أخرى */
  grow(input) {
    const boxes = input.closest('.boxes');
    if (boxes && boxes.children.length < MAX_BOXES && [...boxes.children].every(x => x.value.trim())) this.box(boxes, boxes.parentNode.dataset.kind);
  }

  number() {
    const cards = this.cards;
    cards.forEach((c, i) => { $('.ask .name', c).textContent = `السؤال ${i + 1}`; $('.del', c).setAttribute('aria-label', `حذف السؤال ${i + 1}`); });
    $('#editCount').textContent = cards.length ? howMany(cards.length) : 'لا أسئلة بعد';
  }

  remove(card) {
    const next = card.nextSibling, n = this.cards.indexOf(card) + 1;
    card.remove(); this.touch(); this.check();
    this.say(`حُذف السؤال ${n}.`, [['تراجع', () => { this.list.insertBefore(card, next?.parentNode ? next : this.plus); this.number(); this.check(); this.say(); }]]);
  }

  read(card) {
    const q = { ...card.keep, text: $('textarea', card).value.replace(/\s+/g, ' ').trim() };
    for (const k of Object.keys(GROUPS)) q[k] = [...card.querySelectorAll(`.${k} input`)].map(i => i.value.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return q;
  }

  /* ---------- الفحص ---------- */
  check() {
    const rows = this.cards.map(card => ({ card, q: this.read(card) })), used = rows.filter(({ q }) => q.text || q.correct.length || q.wrong.length);
    const r = checkQuestions(used.map(x => x.q), { scenes: SCENE_ORDER, minCorrect: GROUPS.correct.boxes, minWrong: GROUPS.wrong.boxes });
    for (const { card } of rows) card.bad = null;
    used.forEach(({ card, q }, i) => {
      const own = [!q.text && 'اكتب نص السؤال.', !q.correct.length && 'اكتب إجابة صحيحة واحدة على الأقل.', !q.wrong.length && 'اكتب إجابة غير صحيحة واحدة على الأقل.'].filter(Boolean);
      const of = a => a.filter(e => e.index === i && !/^نص السؤال|^قائمة الأجوبة/.test(e.message)).map(e => e.message);
      card.bad = [own.concat(of(r.errors)), of(r.warnings)];
    });
    for (const { card } of rows) {
      const ul = $('.msgs', card), [bad, soft] = card.bad || [[], []];
      ul.replaceChildren(...bad.map(m => el('li', 'bad', m)), ...soft.map(m => el('li', '', m))); ul.hidden = !ul.children.length; card.classList.toggle('wrongful', bad.length > 0);
    }
    return { list: used.map(x => x.q), bad: used.map(x => x.card).filter(c => c.bad[0].length) };
  }

  /* ---------- الأزرار ---------- */
  say(text = '', buttons = [], bad = false) {
    this.note.replaceChildren(el('p', '', text), ...buttons.map(([t, f]) => { const b = el('button', 'ghost', t); b.type = 'button'; b.addEventListener('click', f); return b; }));
    this.note.hidden = !text; this.note.classList.toggle('bad', bad); this.sharing = false;
  }

  /* القائمة إن كانت صالحة كلها، وإلا يظهر السبب ويعود null */
  valid(failed) {
    const { list, bad } = this.check();
    if (list.length && !bad.length) return list;
    bad[0]?.scrollIntoView({ block: 'center' });
    this.say(list.length ? `${failed}: ${$('.ask .name', bad[0]).textContent} يحتاج إلى تصحيح أو حذف. السبب مكتوب تحته.` : 'أضف سؤالاً واحداً على الأقل.', [], true);
    return null;
  }

  commit() { const list = this.valid('لم يُحفظ بعد'); if (list) this.save(list); }

  /* رابط يحمل الأسئلة الظاهرة في القائمة. ومن اللعبة على الجهاز (localhost) يشير إلى العنوان المنشور، فهو الذي يفتحه الآخرون */
  share() {
    const list = this.valid('لا يُشارك بعد'); if (!list) return;
    const home = location.protocol === 'https:' ? location.origin + location.pathname : $('meta[property="og:url"]').content, url = home + toHash(list);
    const box = Object.assign(el('input'), { readOnly: true, value: url, dir: 'ltr' }); box.setAttribute('aria-label', 'رابط المشاركة'); box.addEventListener('focus', () => box.select());
    const copy = async e => {
      const b = e.currentTarget; let ok = true;
      try { await navigator.clipboard.writeText(url); } catch { box.focus(); box.select(); ok = document.execCommand('copy'); }
      b.textContent = ok ? 'نُسخ ✓' : 'انسخه من الخانة';
    };
    const send = () => navigator.share({ title: document.title, text: 'العب بهذه الأسئلة:', url }).catch(() => {});      /* أُغلقت نافذة الإرسال دون اختيار */
    const few = list.length > QUESTIONS_PER_GAME ? ` وكل لعبة تعرض ${QUESTIONS_PER_GAME} منها.` : '', long = url.length > LONG_LINK ? ' الرابط طويل وقد تقطعه بعض التطبيقات، فجرّبه قبل إرساله.' : '';
    this.say(`رابط فيه ${howMany(list.length)}. من يفتحه يلعب بها مباشرة، ولا يظهر له زر التعديل.${few}${long}`, [['نسخ الرابط', copy], ...(navigator.share ? [['إرسال', send]] : []), ['إغلاق', () => this.say()]]);
    this.note.firstChild.after(box); this.sharing = true;
  }

  cancel() {
    if (this.dirty && !this.sure) { this.sure = true; $('#editCancel').textContent = 'اضغط مرة أخرى للخروج دون حفظ'; return; }
    $('#editCancel').textContent = 'إلغاء'; this.sure = false; this.close();
  }

  async reset() {
    try { this.fill(await this.load()); this.touch(); this.list.scrollTop = 0; this.say('عادت الأسئلة الأصلية. اضغط «حفظ» لاعتمادها.'); } catch { this.say('تعذّر تحميل الأسئلة الأصلية. تأكد من الاتصال.', [], true); }
  }

  export() {
    const url = URL.createObjectURL(writeFile(this.check().list)), a = Object.assign(el('a'), { href: url, download: 'أسئلة مطعم المعلومات.xlsx' });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 20000);
  }

  async import(file) {
    this.say('يُقرأ الملف…');
    try {
      const { questions, guessed } = await readFile(file);
      if (!questions.length) return this.say(`لم أجد أسئلة في الملف. ${FORMAT}`, [], true);
      this.offer(questions, guessed);
    } catch (e) { this.say(/[\u0600-\u06ff]/.test(e.message) ? e.message : 'تعذّرت قراءة الملف. تأكد أنه ملف إكسل بصيغة xlsx.', [], true); }
  }

  offer(questions, guessed) {
    const put = replace => () => {
      if (replace) this.fill([]);
      /* البطاقات الفارغة لا تبقى بين الأسئلة */
      for (const c of this.cards) { const q = this.read(c); if (!q.text && !q.correct.length && !q.wrong.length) c.remove(); }
      const cards = questions.map(q => this.add(q)); this.touch(); this.check(); cards[0].scrollIntoView({ block: 'start' });
      const bad = cards.filter(c => c.bad?.[0].length).length;
      this.say(`أُدرج ${howMany(questions.length)}.${bad ? ` منها ${bad} يحتاج إلى تصحيح.` : ''} اضغط «حفظ» لاعتمادها.`);
    };
    this.say(`في الملف ${howMany(questions.length)}.${guessed ? ` لا عناوين فيه، فعرفتُ الصحيح من ترتيب الخانات. راجعه بعد الإدراج.` : ''}`, [['إضافة إلى القائمة', put(false)], ['استبدال القائمة', put(true)], ['إلغاء', () => this.say()]]);
  }

  /* خلايا منسوخة من إكسل: في خانة السؤال تصير أسئلة، وفي خانة إجابة تملأ ما بعدها */
  paste(e) {
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!/[\t\n]/.test(text.trim())) return;
    const rows = parseText(text.includes('\t') ? text : text.trim()), boxes = e.target.closest?.('.boxes');
    if (boxes) {
      e.preventDefault();
      const kind = boxes.parentNode.dataset.kind; let i = [...boxes.children].indexOf(e.target);
      for (const v of (text.includes('\t') ? rows.flat() : text.split(/\r?\n/)).map(x => x.trim()).filter(Boolean)) { if (i >= MAX_BOXES) break; (boxes.children[i++] || this.box(boxes, kind)).value = v; }
      this.grow(boxes.lastChild); this.touch(); this.check();
    } else if (text.includes('\t')) {
      const r = tableToQuestions(rows); if (!r.questions.length) return;
      e.preventDefault(); this.offer(r.questions, r.guessed);
    }
  }
}
