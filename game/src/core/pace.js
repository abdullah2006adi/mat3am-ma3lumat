/* يراقب سرعة العرض ويختار درجة الأداء: منطق خالص بلا رسم، ليُختبر وحده.
   الدرجات: 0 كاملة، 1 أخف، 2 أخفها.
   ينزل خلال ثانية إلى ثانيتين حين يعجز الجهاز، ولا يصعد بعدها كي لا تتذبذب الصورة.
   الاستثناء: المتصفح نفسه قد يقف عند 30 إطاراً (توفير الطاقة في iPhone). هناك لا ينفع التخفيف، فتعود الجودة كاملة. */

const WINDOW = 1;           /* مدة كل قياس بالثواني */
const OPENING = 1;          /* تُهمل أول الأمر: الصور والمقاطع ما زالت تُنقل إلى كرت الشاشة */
const SETTLE = 0.35;        /* وتُهمل بعد كل تغيير حتى تستقر السرعة */
const LOW = 42;             /* أقل من هذا في قياسين متتابعين: يُخفَّف */
const CRAWL = 26;           /* أقل من هذا في قياس واحد: إلى أخف درجة فوراً */
const CAP = 28;             /* سقف المتصفح لا ينزل بالسرعة عن هذا */
const STALL = 0.25;         /* توقف عابر (تحميل أو تبديل نافذة) لا يدخل في القياس */

export class Pace {
  /* start: درجة البداية، من مواصفات الجهاز */
  constructor(start = 0) { this.start = this.grade = start; this.base = 0; this.capped = false; this.clear(OPENING); }

  clear(skip) { this.t = this.n = this.bad = 0; this.skip = skip; }
  move(grade) { this.grade = grade; this.clear(SETTLE); return grade; }

  /* dt: زمن الإطار بالثواني. يعيد الدرجة الجديدة حين تتغير، وإلا null */
  feed(dt) {
    if (!(dt > 0) || dt > STALL) return null;
    if (this.skip > 0) { this.skip -= dt; return null; }
    this.t += dt; this.n++;
    if (this.t < WINDOW) return null;
    const fps = this.n / this.t; this.t = this.n = 0;

    if (this.base) {                          /* قياس ما بعد التخفيف */
      if (fps >= LOW) { this.base = 0; return null; }
      if (this.grade < 2) return this.move(2);
      const useless = fps < this.base * 1.1 && this.base >= CAP;
      this.base = 0;
      if (!useless) return null;
      this.capped = true;
      return this.move(this.start);
    }

    if (this.grade === 2) return null;
    if (fps < CRAWL) return this.lower(fps, 2);
    this.bad = fps < LOW && !this.capped ? this.bad + 1 : 0;
    return this.bad >= 2 ? this.lower(fps, this.grade + 1) : null;
  }

  lower(fps, grade) { if (!this.capped) this.base = fps; return this.move(grade); }
}
