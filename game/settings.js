/* ============================================================
   إعدادات اللعبة: كل ما تحتاج إلى تعديله في مكان واحد.
   - غيّر الأرقام والنصوص فقط، واترك الأسماء الإنجليزية كما هي.
   - الأزمنة كلها بالثواني، والمسافات بالسنتيمتر على الطاولة.
   ============================================================ */

/* اسم اللعبة: يظهر في شاشة البداية وعنوان الصفحة وكل مكان آخر */
export const GAME_NAME = 'مطعم المعلومات';

/* شكل الأرقام: 'latin' = 1 2 3  أو  'arabic' = ١ ٢ ٣ */
export const DIGITS = 'latin';

/* عدد الأسئلة في كل لعبة */
export const QUESTIONS_PER_GAME = 5;

/* عدد المحاولات (قبعات الطباخ) في كل سؤال */
export const ATTEMPTS = 3;

/* ---------- المستويات ----------
   correct    عدد الصحون الصحيحة
   wrong      عدد الصحون الخاطئة
   look       مدة النظر إلى الأجوبة قبل القلب
   shuffle    مدة الخلط كلها
   swap       مدة كل تبديل (الأقل أسرع)
   together   أكثر عدد من التبديلات في اللحظة نفسها
   feints     نسبة حركات الخداع (صفر = لا خداع، 0.3 = في ثلث التبديلات تقريباً)
   motionBlur هل تظهر ضبابية الحركة؟
*/
export const LEVELS = {
  easy: {
    name: 'سهل',
    correct: 2, wrong: 4,
    look: 5, shuffle: 6, swap: 0.80,
    together: 1, feints: 0, motionBlur: false,
  },
  medium: {
    name: 'متوسط',
    correct: 3, wrong: 5,
    look: 7, shuffle: 9, swap: 0.55,
    together: 2, feints: 0, motionBlur: false,
  },
  hard: {
    name: 'صعب',
    correct: 4, wrong: 6,
    look: 10, shuffle: 12, swap: 0.38,
    together: 3, feints: 0.3, motionBlur: true,
  },
};

/* ---------- وضع «متدرج» ----------
   يلعب كل الأسئلة بترتيبها في القائمة، والمشاهد بترتيبها ثم تعود من أولها.
   share  نصيب كل مستوى من الأسئلة بالمئة، من أولها إلى آخرها */
export const GRADUAL = {
  name: 'متدرج',
  share: { easy: 40, medium: 40, hard: 20 },
};

/* ---------- وضع «مخصص» ----------
   القوائم هي الاختيارات التي يراها اللاعب، وfirst ما يكون مختاراً أول مرة.
   look  مدة النظر إلى الأجوبة لكل عدد من الصحون */
export const CUSTOM = {
  name: 'مخصص',
  plates: [6, 8, 10],
  correct: [1, 2, 3, 4, 5],
  speed: {
    slow: { name: 'بطيئة', swap: 0.80, together: 1, feints: 0, motionBlur: false },
    medium: { name: 'متوسطة', swap: 0.55, together: 2, feints: 0, motionBlur: false },
    fast: { name: 'سريعة', swap: 0.38, together: 3, feints: 0.3, motionBlur: true },
  },
  shuffle: [5, 10, 15, 20, 30],
  look: { 6: 5, 8: 7, 10: 10 },
  first: { plates: 8, correct: 3, speed: 'medium', shuffle: 10 },
};

/* المستوى المختار أول مرة */
export const DEFAULT_LEVEL = 'easy';

/* ---------- عدالة الخلط ---------- */
export const FAIRNESS = {
  minMovesForCorrect: 2,   /* أقل عدد مرات يتحرك فيها كل صحن صحيح */
  clearance: 0.6,          /* أقل فراغ بين صحنين أثناء الحركة (سم) */
  maxHidden: 1 / 3,        /* أكبر جزء من صحن يجوز أن يحجبه صحن آخر يمر أمامه */
  gapBetweenSwaps: 0.05,   /* أقل سكون بين تبديل والذي يليه */
};

/* ---------- أزمنة العرض ---------- */
export const TIMING = {
  sceneIn: 1.6,            /* دخول المشهد */
  readQuestion: 2.0,       /* قراءة السؤال قبل ظهور الأجوبة */
  answersIn: 0.5,          /* ظهور الأجوبة على الصحون */
  flip: 0.72,              /* قلب الصحن الواحد */
  flipWave: 0.09,          /* الفاصل بين صحن والذي يليه في موجة القلب */
  settle: 0.45,            /* سكون قصير قبل الخلط */
  afterShuffle: 0.35,      /* سكون قصير بعد الخلط */

  correctReveal: 1.0,      /* ظهور الجواب الصحيح قبل أن يرتفع النص */
  correctFull: 3.7,        /* مدة الصواب كلها في المرة الأولى */
  correctShort: 2.8,       /* مدتها بعد ذلك في السؤال نفسه */
  wrongReveal: 0.7,        /* ظهور الجواب الخاطئ قبل أن يرتفع النص */
  revealRest: 3.0,         /* بقاء الأجوبة الصحيحة ظاهرة بعد الخطأ الثالث */
  skipSpeed: 3.0,          /* سرعة العرض حين يضغط اللاعب لتسريعه */
};

/* ---------- الصوت ---------- */
export const SOUND = {
  master: 0.9,             /* الشدة العامة من 0 إلى 1 */
  ambience: 0.5,           /* أجواء المشهد */
  breaking: 0.55,          /* صوت الكسر: خفيف كي لا يفزع أحداً */
};

/* ---------- المشاهد بترتيب ظهورها ---------- */
export const SCENE_ORDER = ['kitchen', 'theatre', 'library', 'garden', 'palace'];

/* المشاهد الجاهزة للعرض. قائمة فارغة = كل المشاهد (وما لم يُصوَّر يظهر بأشكال مؤقتة) */
export const READY_SCENES = ['kitchen', 'theatre', 'library', 'garden', 'palace'];

export const SCENE_NAMES = {
  kitchen: 'المطبخ الريفي',
  theatre: 'المسرح',
  library: 'المكتبة',
  garden: 'الحديقة',
  palace: 'القصر',
};
