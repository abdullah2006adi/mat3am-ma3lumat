/* الجلد: يختار لكل مشهد طبقاته، ويحمّل المشهد التالي مبكراً، ويحرّر السابق.
   ما لم يُصوَّر بعد يظهر بالأشكال المؤقتة. */

import { PlaceholderScene } from '../skins/placeholder.js';
import { LATE, rest } from '../core/net.js';
import { THEME } from './theme.js';

export class Skin {
  constructor({ stage, camera, base, films = {} }) {
    Object.assign(this, { stage, cam: camera, base, films });
    this.cache = new Map();
    this.current = null;
    this.asked = null;                     /* المشهد الذي ينتظره السؤال من الشبكة الآن */
    this.inkStyle = { family: THEME.plate, weight: 700, px: 512 };
  }

  get loading() { return !!this.asked; }

  get breakImpact() { return this.current?.breakImpact ?? 0.16; }
  get breakDuration() { return this.current?.breakDuration ?? 1.3; }
  chefDuration(mood) { return this.current?.chefDuration?.(mood) ?? { sad: 2.6, angry: 2.2, disappointed: 2.6, proud: 2.4 }[mood]; }

  /* مشهد الأغطية: مدة نزول الغطاء وارتفاعه. وفي سواه ينقلب الصحن */
  get cover() { return this.current?.cover; }

  /* مواقيت مقطع الطعام: متى يكتمل الصب، ومن أين يبدأ في النسخة المختصرة */
  get food() { return this.current?.reels?.food; }

  /* لحظة التنهيدة أو الزفير داخل المقطع، وصوت التعبير الذي يظهر فعلاً */
  chefCue(mood) { return this.current?.chefReel?.(mood)?.cue; }
  chefVoice(mood) { return 'chef-' + (this.current?.chefMood?.(mood) ?? mood); }

  /* المشهد المصوّر لا يظهر فيه طباخ مرسوم: إما مقطعه أو لا أحد */
  hasChef(mood) { return this.current?.chefReel ? !!this.current.chefReel(mood) : true; }

  /* الطباخ في شاشة النتيجة: مقطع يدخل ويبقى. وما يشغله من عرض الشاشة */
  idleChef(mood) { return this.current?.reels?.[`chef_${mood}_idle`] ? mood + '_idle' : null; }
  chefWidth(mood) { return this.current?.chefWidth?.(mood, this.stage.view) ?? 0; }

  get(id, part) {
    if (!this.cache.has(id)) {
      const p = (async () => (this.films[id] ? this.films[id](this, part) : new PlaceholderScene(id, this.cam)))();
      p.catch(() => { if (this.cache.get(id) === p) this.cache.delete(id); });      /* ما فشل يُطلب من جديد في المرة القادمة */
      this.cache.set(id, p);
    }
    return this.cache.get(id);
  }

  /* لا يبقى في الذاكرة إلا المشهد الحاضر والذي يليه، ويُحمّل التالي قبل الحاجة إليه */
  keep(next) {
    const at = this.current.id;
    for (const [k, p] of [...this.cache]) if (k !== at && k !== next) { this.cache.delete(k); p.then(s => s.destroy(), () => {}); }
    if (next && next !== at) this.get(next).catch(() => {});
  }

  /* مشهد السؤال جاهزاً بمقاطعه. وإن لم يصل والنت مقطوع أكملت اللعبة في المشهد الحاضر، فهو خير من رسالة خطأ */
  async arrive(id, round) {
    const mine = this.asked = {};
    try {
      const late = rest(LATE).then(() => { throw new Error('تأخر وصوله'); });
      const scene = await Promise.race([this.get(id), late]).catch(e => { console.warn(`[مشهد] ${id}: ${e.message}`); return this.current; });
      if (scene.id !== id) round.arrange(scene.cover ? 'dome' : 'plate');
      await scene.ready?.();
      return scene;
    } finally { if (this.asked === mine) this.asked = null; }
  }

  enter(scene, match) {
    this.stage.setScene(scene); this.current = scene;
    const next = match.rounds[match.index + 1];
    this.keep(next?.scene);
    scene.later?.(next ? 1 : 2);
  }

  /* مشهد شاشة البداية */
  async showcase(id, part) {
    const scene = await this.get(id, part);
    this.stage.setScene(scene); this.current = scene;
    return scene;
  }
}
