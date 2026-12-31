/* كل ما يظهر على الشاشة موصوف هنا بأرقام. المخرج يغيّر الأرقام، والجلد يرسمها. */

export class PlateActor {
  constructor(plate, slot, ink) {
    this.id = plate.id;
    this.ink = ink;                 /* صورة الكتابة */
    this.slot = slot;               /* الخانة الحالية */
    this.x = slot.x; this.y = slot.y;
    this.lift = 0;                  /* ارتفاع إضافي عن الطاولة (سم) */
    this.flip = 0;                  /* 0 واقف، 1 مقلوب */
    this.inkAlpha = 0;
    this.glow = 0;                  /* هالة ذهبية */
    this.hover = 0; this.hoverTo = 0;
    this.leanX = 0; this.leanY = 0; /* ميل خفيف في اتجاه الحركة */
    this.vx = 0; this.vy = 0;       /* السرعة (سم/ث) لضبابية الحركة والصوت */
    this.wobble = 0;                /* ارتجاف الاستقرار */
    this.alpha = 1;
    this.visible = true;
    this.soon = null;               /* {broken: رقم النسخة} أو {food: true}: مقطع قريب يجهّزه الجلد */
    this.broken = null;             /* {variant, t} */
    this.hero = null;               /* {move, pour, present, fly, variant}: من لحظة تقدمه إلى موضع الصب */
    this.card = null;               /* {ok, rise, show}: البطاقة التي ينتقل إليها النص */
  }
}

export function createState() {
  return {
    scene: null,
    veil: 1,                        /* ستار أسود: 1 مغلق */
    cam: { x: 0, y: 0, zoom: 1, shake: 0 },
    idle: 0,                        /* 1 = شاشة البداية: الكاميرا تتهادى ببطء */
    focus: 0,                       /* 1 = الخلفية ضبابية والطبق في المقدمة */
    board: { show: 0, text: '', sub: '', subShow: 0 },
    timer: { show: 0, frac: 1, num: '', pulse: 0 },
    hud: { show: 0, score: 0, bump: 0, index: 0, count: 5 },
    hats: [],                       /* {drop: 0 باقية .. 1 سقطت} */
    plates: [],
    chef: null,                     /* {mood, side, t, dur} */
    chefSoon: null,                 /* تعبير الطباخ القادم، ليجهّز الجلد مقطعه */
    hideInk: false,                 /* أثناء الإيقاف المؤقت */
    motionBlur: false,
    time: 0,
  };
}
