/* نقطة البدء: تجمع الأجزاء وتدير الشاشات.
   خيارات في الرابط للتجربة: ?level=hard&seed=abc&scene=theatre&questions=ملف.json&test=1 */

import { autoDetectRenderer } from '../vendor/pixi.min.mjs';
import * as CFG from '../settings.js';
import { createRng, randomSeed } from './core/rng.js';
import { loadJson } from './core/net.js';
import { outCubic } from './core/ease.js';
import { Machine, Match, plateCounts } from './core/match.js';
import { warmLayout } from './core/shuffle.js';
import { Pace } from './core/pace.js';
import { checkQuestions } from './core/questions-check.js';
import { fromHash } from './core/link.js';
import { customLevel, customPick, gradualSteps } from './core/modes.js';
import { Cancelled, Clock } from './app/clock.js';
import { Camera } from './app/camera.js';
import { createState, PlateActor } from './app/stage-state.js';
import { BLANK, freeInk } from './app/text.js';
import { slotsFor } from './core/layout.js';
import { Stage } from './app/stage.js';
import { Skin } from './app/skin.js';
import { Director } from './app/director.js';
import { Input } from './app/input.js';
import { Audio } from './app/audio.js';
import { Host } from './app/host.js';
import { UI } from './app/ui.js';
import { Editor } from './app/editor.js';
import { loadFonts } from './app/theme.js';
import { FILMS, loadCommon } from './skins/index.js';

const Q = new URLSearchParams(location.search), TEST = Q.has('test'), SCENE = CFG.SCENE_ORDER.find(s => s === Q.get('scene'));
const BASE = new URL('../', import.meta.url);
const json = p => loadJson(new URL(p, BASE));

const clock = new Clock(), machine = new Machine(), S = createState(), audio = new Audio(), host = new Host();
let stage, skin, director, input, renderer, ui, editor, questions, source, original = null, level = CFG.DEFAULT_LEVEL, current = null, ready = false;

const store = { get(k) { try { return localStorage.getItem('suhoon.' + k); } catch { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem('suhoon.' + k); else localStorage.setItem('suhoon.' + k, v); return true; } catch { return false; /* إطار بلا تخزين */ } } };

/* ---------- المستوى ----------
   غير المستويات الثلاثة وضعان: «متدرج» ينتقل بينها، و«مخصص» مستوى يبنيه اللاعب */
let custom = null;
const isLevel = id => Object.hasOwn(CFG.LEVELS, id) || id === 'gradual' || id === 'custom';
const levelOf = id => (id === 'custom' ? customLevel(CFG.CUSTOM, custom) : CFG.LEVELS[id] || Object.values(CFG.LEVELS)[0]);
function readCustom() { try { return JSON.parse(store.get('custom')); } catch { return null; } }
function setCustom(pick) {
  custom = pick;
  const l = levelOf('custom');
  ui.customAbout(pick, questions.filter(q => { const c = plateCounts(q, l); return c.correct < l.correct || c.wrong < l.wrong; }).length);
}

/* ---------- الشاشة ---------- */
/* درجات الأداء: 0 كاملة، 1 أخف، 2 أخفها. أقصى عدد بكسلات لكل درجة.
   النص لا ينزل عن بكسلين لكل نقطة على الجوال، ولا عن بكسل على الكمبيوتر، في أي درجة */
const PIXELS = [4.4e6, 2.1e6, 1.35e6];
/* جهاز رديء المواصفات يبدأ بجودة أقل: 4 جيجا ذاكرة فأقل: الدرجة 1، وجيجتان فأقل: الدرجة 2. وما لا يعلن ذاكرته (مثل iPhone) يبدأ كاملاً، وتحكم عليه سرعته */
const MEMORY = navigator.deviceMemory || 8;
let quality = MEMORY <= 2 ? 2 : MEMORY <= 4 ? 1 : 0;
function fit() {
  if (!stage) return;
  const w = innerWidth, h = innerHeight, cs = getComputedStyle(document.getElementById('insets')), px = k => parseFloat(cs[k]) || 0;
  const phone = Math.min(w, h) < 500, dpr = Math.max(1, Math.min(devicePixelRatio || 1, phone ? 3 : 2, Math.sqrt(PIXELS[quality] / (w * h))));
  renderer.resize(w, h, dpr);
  stage.resize(w, h, dpr, { t: px('paddingTop'), r: px('paddingRight'), b: px('paddingBottom'), l: px('paddingLeft') });
  room();
  const portrait = h > w * 1.02;
  ui.rotate(portrait);
  if (portrait && document.body.dataset.screen === 'play') pause();
}

/* مكان الطباخ بجانب بطاقة النتيجة */
const room = () => ui.room(S.chef?.stay ? skin.chefWidth(S.chef.mood) : 0);

/* يخفّض المؤثرات حين يعجز الجهاز، ولا يمس وضوح النصوص. يبدأ القياس وشاشة البداية ظاهرة */
const pace = new Pace(quality);
function watch(dt) {
  if (TEST || document.hidden || skin.loading) return;
  const q = pace.feed(dt);
  if (q !== null) setQuality(q);
}

function setQuality(q) { quality = q; stage.setQuality(q); fit(); }

/* ---------- المباراة ---------- */
const SHAPES = { palace: 'dome' };       /* ما يُخلط في القصر أغطية لا صحون */
const sceneList = () => (SCENE ? [SCENE] : CFG.READY_SCENES.length ? CFG.SCENE_ORDER.filter(s => CFG.READY_SCENES.includes(s)) : CFG.SCENE_ORDER);

/* مسارات الخلط لكل المستويات تُحسب على دفعات قصيرة وشاشة البداية ظاهرة، فلا يتجمد زر «ابدأ» على الجوال */
let frame = 16, spent = 0;               /* آخر زمن إطار، وما أُنفق فيه على هذا الحساب: بالملّي ثانية */
let warming = 0;                         /* قائمة أسئلة جديدة تُلغي حساب التي قبلها */
async function warm() {
  const me = ++warming;
  const { clearance, maxHidden } = CFG.FAIRNESS, shapes = new Set(sceneList().map(s => SHAPES[s] || 'plate'));
  for (const id of new Set([level, ...Object.keys(CFG.LEVELS), 'custom'])) {
    const sizes = new Set(questions.map(q => plateCounts(q, levelOf(id))).filter(c => c.playable).map(c => c.total));
    for (const n of sizes) for (const shape of shapes) for (;;) {
      await new Promise(requestAnimationFrame);
      if (me !== warming) return;
      if (!['start', 'result'].includes(machine.state)) continue;
      const t = performance.now(), done = warmLayout(slotsFor(n, shape), { clearance, maxHidden, shape }, Math.max(4, Math.min(15, frame * 0.3)));
      spent += performance.now() - t;
      if (done) break;
    }
  }
}

function makeMatch() {
  const seed = Q.get('seed') || randomSeed(), scenes = sceneList();
  const pool = SCENE ? questions.map(q => ({ ...q, scene: SCENE })) : questions;
  const steps = level === 'gradual' ? n => gradualSteps(n, CFG.GRADUAL.share).map(levelOf) : null;
  return new Match({
    questions: pool, level: levelOf(level), steps, levelId: level, rng: createRng(seed), count: host.init?.count || (steps ? pool.length : CFG.QUESTIONS_PER_GAME),
    attempts: CFG.ATTEMPTS, fairness: CFG.FAIRNESS, sceneOrder: scenes, shapes: SHAPES,
  });
}

/* مشهد السؤال الأول، أو null إن كان لا يُعرف قبل سحب الأسئلة. يُجهَّز وشاشة البداية أو النتيجة ظاهرة، فلا ينتظر من يعيد اللعب */
const first = () => SCENE || (level !== 'gradual' && questions.some(q => q.scene) ? null : sceneList()[0]);

async function play() {
  clock.cancelAll();
  S.hud.show = 0;
  ui.show(null);
  input.reset();
  try {
    await director.curtain();
    current = makeMatch();
    const sum = await director.play(current);
    store.set('best.' + level, Math.max(+store.get('best.' + level) || 0, sum.score));
    host.submit(sum);
    S.board.show = 0; S.timer.show = 0;
    room();
    ui.result(sum, { embedded: host.embedded });
    skin.keep(first());
  } catch (e) {
    if (!(e instanceof Cancelled)) { console.error(e); ui.error('حدث خطأ غير متوقع. أعد المحاولة.'); }
  }
}

function pause() {
  if (document.body.dataset.screen !== 'play' || clock.paused) return;
  clock.paused = true; S.hideInk = true; audio.hush(true); ui.show('pause');
}
function resume() {
  if (!clock.paused) return;
  clock.paused = false; S.hideInk = false; audio.hush(false); ui.show(null);
}
async function toStart() {
  clock.paused = false; clock.cancelAll(); input.reset();
  if (machine.state !== 'start') machine.go('start');
  audio.hush(false);
  freeInk(S.plates);
  Object.assign(S, { plates: [], hats: [], chef: null, chefSoon: null, focus: 0, hideInk: false, veil: 1 });
  S.board.show = S.timer.show = S.hud.show = 0; S.cam.shake = 0; S.cam.zoom = 1; S.cam.y = 0;
  await showcase();
  ui.show('start');
  clock.tween(0.8, u => { S.veil = 1 - u; }, outCubic).catch(() => {});
  skin.keep(first());
}
/* خلف شاشة البداية صف من الصحون الفارغة تحت أضواء المشهد: مشهد السؤال الأول، ثم المشهد الحاضر حين يعود إليها اللاعب، فلا ينتظر تحميلاً */
async function showcase(part) {
  const scene = skin.current || await skin.showcase(first() || sceneList()[0], part);
  audio.ambience(scene.id);
  document.body.dataset.scene = scene.id;      /* تعتيم شاشة البداية يناسب إضاءة المشهد */
  S.plates = slotsFor(10, SHAPES[scene.id]).filter(s => s.row === 'back').map((s, i) => new PlateActor({ id: i }, s, BLANK));
  S.idle = 1;
}

const actions = {
  start: () => play(),
  again: () => play(),
  quit: () => toStart(),
  pause, resume,
  mute: () => { audio.setMuted(!audio.muted); ui.syncMute(); },
  credits: () => ui.show('credits'),
  back: () => ui.show('start'),
  edit: () => { (editor ||= new Editor({ load: originalQuestions, save: saveQuestions, close: () => ui.show('start') })).open(source); ui.show('edit'); },
  home: () => host.home(),
  reload: () => location.reload(),
  level: id => {
    level = id; store.set('level', id); skin.keep(first());
    if (id !== 'custom') return;
    ui.custom(custom, pick => { setCustom(pick); store.set('custom', JSON.stringify(pick)); warm(); });
    ui.show('custom');
  },
};

/* ---------- التشغيل ---------- */
/* ملف الأسئلة من موقع اللعبة نفسه فقط: لا يُجعل برابط يرسله أحد يعرض أسئلة من موقع آخر */
function questionFile() {
  const f = Q.get('questions') || 'questions.json';
  try { return new URL(f, BASE).origin === BASE.origin ? f : 'questions.json'; } catch { return 'questions.json'; }
}

/* no-cache: يسأل المتصفح الموقع عن الملف كل مرة، فيظهر تعديل الأسئلة فور نشره */
const originalQuestions = async () => (original = (await loadJson(new URL(questionFile(), BASE), { cache: 'no-cache' })).questions);

/* source القائمة كما كتبها صاحبها، وquestions الصالح منها للعب */
function useQuestions(list) {
  const check = checkQuestions(list, { scenes: CFG.SCENE_ORDER });
  for (const e of check.errors) console.info(`[الأسئلة] ${e.q}: ${e.message}`);
  if (!check.valid.length) return false;
  source = list; questions = check.valid; return true;
}

/* ما حُفظ من شاشة «تعديل الأسئلة» على هذا الجهاز */
function savedQuestions() { try { const v = JSON.parse(store.get('questions')); return Array.isArray(v?.questions) ? v.questions : null; } catch { return null; } }

function saveQuestions(list) {
  if (!useQuestions(list)) return;
  /* عادت كالأصل: لا تُحفظ، فتصل إلى هذا الجهاز تحديثات الأسئلة المنشورة */
  const plain = a => JSON.stringify(a.map(q => [q.text, q.correct, q.wrong])), same = original && plain(original) === plain(list);
  const kept = store.set('questions', same ? null : JSON.stringify({ version: 1, questions: list }));
  setCustom(custom);      /* هل تكفي الأسئلة الجديدة ما اختاره في «مخصص»؟ */
  ui.show('start'); ui.saved(kept ? 'حُفظت الأسئلة ✓' : 'حُفظت حتى تُغلق الصفحة');
  warm(); skin.keep(first());
}

function step(dt, draw = true) {
  clock.tick(dt);
  ui.busy(skin.loading && machine.state === 'sceneIn');
  stage.update(clock.paused ? 0 : dt);
  if (draw) renderer.render({ container: stage.root });
}

async function boot() {
  ui = new UI({ audio, on: actions });
  host.onStop = () => { pause(); audio.hush(true); };
  /* شريط التحميل: عُشره للملفات الصغيرة، والباقي لصور المشهد بقدر ما وصل منها */
  const steps = 5, small = 0.1; let done = 0; const tick = v => { ui.progress(small * ++done / steps); return v; };

  const [init, cam, credits] = await Promise.all([host.hello().then(tick), json('assets/common/camera.json').then(tick), json('credits.json').then(tick), loadFonts(BASE).then(tick)]);
  /* أسئلة الدرس أولاً، ثم رابط المشاركة، ثم ملف مذكور في الرابط، ثم ما حُفظ على هذا الجهاز، ثم ملف اللعبة */
  const given = init?.questions?.length ? init.questions : null, shared = given ? null : fromHash(location.hash);
  if (shared && !useQuestions(shared)) throw new Error('ليس في رابط الأسئلة سؤال صالح للعب.');
  const mine = given || (Q.get('questions') ? null : savedQuestions());
  if (!shared && !(mine && useQuestions(mine)) && !useQuestions(await originalQuestions())) throw new Error('ملف الأسئلة لا يحوي سؤالاً صالحاً. شغّل الفاحص لمعرفة السبب.');
  document.getElementById('editBtn').hidden = host.embedded || !!shared;      /* أسئلة الدرس تُعدَّل في الدرس، ومن وصله رابط لا يرى الأجوبة في قائمة التعديل */
  ui.credits(credits);

  const canvas = document.getElementById('stage');
  renderer = await autoDetectRenderer({ canvas, preference: 'webgl', antialias: true, backgroundColor: 0x050403, width: innerWidth, height: innerHeight, resolution: 1, autoDensity: false, powerPreference: 'high-performance', eventMode: 'none' });
  tick();
  const camera = new Camera(cam);
  stage = new Stage({ renderer, camera, state: S });
  stage.clock = clock; stage.setQuality(quality);
  skin = new Skin({ stage, camera, base: BASE, films: FILMS });
  input = new Input({ canvas, stage, state: S, machine, clock, audio });
  director = new Director({ clock, state: S, machine, skin, audio, input });

  const want = init?.level || Q.get('level') || store.get('level');
  setCustom(customPick(CFG.CUSTOM, init?.custom || readCustom()));
  if (isLevel(want)) level = want;
  ui.setLevel(level);
  if (init?.level && isLevel(init.level)) ui.lockLevel(true);
  if (init?.name) { document.title = init.name; document.getElementById('gameName').textContent = init.name; }

  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 250));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (document.body.dataset.screen === 'play') pause(); else audio.hush(true); } else if (!clock.paused) audio.hush(false); });
  addEventListener('pointerdown', () => audio.unlock(), true);
  addEventListener('contextmenu', e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); });      /* يبقى «لصق» في خانات الأسئلة */
  addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') (clock.paused ? resume : pause)(); });
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

  await loadCommon({ audio, skin, base: BASE });
  await showcase(u => ui.progress(small + (1 - small) * u));
  machine.go('start');
  S.veil = 0;
  ready = true;
  ui.show('start');
  warm();

  let last = performance.now();
  const loop = now => {
    requestAnimationFrame(loop);
    const real = Math.max(0, (now - last) / 1000); last = now;
    if (globalThis.__game?.manual) return;
    watch(real - spent / 1000); frame = real * 1000; spent = 0;
    step(Math.min(0.05, real));
  };
  requestAnimationFrame(loop);

  /* أدوات الاختبار الآلي: تظهر فقط مع ?test=1 */
  if (TEST) globalThis.__game = {
    manual: false, every: 1, setQuality, S, clock, machine, stage, skin, input, director, audio, renderer, CFG, step,
    get match() { return current; }, get ready() { return ready; },
    choose: id => input.choose(S.plates[id]),
    /* يدفع الزمن خطوة خطوة حتى يتحقق الشرط أو تنقضي المدة. every: يُرسم واحد من كل كذا خطوة */
    async run(seconds, until = null, dt = 1 / 60) {
      const k = this.every, last = v => { if (k > 1) step(0); return v; };
      for (let t = 0, n = 0; t < seconds; t += dt) {
        while (skin.loading) await new Promise(f => setTimeout(f, 10));      /* الشبكة لا تتقدم بدفع الزمن يدوياً */
        if (until?.()) return last(true);
        step(dt, ++n % k === 0); await null; await null; await null; await null;
      }
      return last(until ? !!until() : true);
    },
    /* ينتظر حتى تعرض المقاطع الصورة المطلوبة بالضبط، ثم يعيد الرسم */
    async settle(limit = 4000) {
      await skin.current?.films;
      const t0 = performance.now(), busy = () => skin.current?.pool?.reels.some(q => q.clip && !q.clip.settled);
      do { step(0); await new Promise(f => setTimeout(f, 25)); } while (busy() && performance.now() - t0 < limit);
      step(0);
      return !busy();
    },
  };
}

/* رابط مشاركة آخر فُتح في الصفحة نفسها */
addEventListener('hashchange', () => location.reload());

boot().catch(e => { console.error(e); (ui ||= new UI({ audio, on: actions })).error(e.message || 'تعذّر تحميل اللعبة. تأكد من الاتصال ثم أعد المحاولة.'); });
