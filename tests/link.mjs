/* رابط المشاركة: ما يُكتب فيه يُقرأ كما هو، والمقطوع أو المغيَّر يُرفض. node tests/link.mjs */
import { readFileSync } from 'node:fs';
import { fromHash, toHash } from '../game/src/core/link.js';

let bad = 0;
const t = (ok, what, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : '  ' + info}`); };
const plain = a => JSON.stringify(a.map(q => [q.text, q.correct, q.wrong])), same = a => plain(fromHash(toHash(a))) === plain(a);

const game = JSON.parse(readFileSync(new URL('../game/questions.json', import.meta.url), 'utf8')).questions;
t(same(game), 'أسئلة اللعبة');
t(same([{ text: 'ما معنى كلمة Apple pie؟ (2 x 3)', correct: ['فَطِيرَةٌ', 'H2O', 'a b c', '½ كوب', '٣٫١٤'], wrong: ['x_y-z', '50%', '😀', 'ABC أبجد DEF', "l'été", '#q=1&a'] }]), 'لاتيني وأرقام وتشكيل ورموز');

/* نصوص عشوائية من كل نوع من الحروف */
let seed = 7; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإآؤئىةABCxyz0189٠٩،.():؟-_/%&#«»\u064e\u0651\u064d\u200f漢é';
const word = () => Array.from({ length: 1 + rnd(12) }, () => letters[rnd(letters.length)]).join(''), some = n => Array.from({ length: n }, word);
let wrong = 0, loose = 0;
for (let i = 0; i < 3000; i++) { const a = Array.from({ length: 1 + rnd(4) }, () => ({ text: some(1 + rnd(5)).join(' '), correct: some(1 + rnd(5)), wrong: some(1 + rnd(8)) })); if (!same(a)) wrong++; if (!/^#q=[\w-]*[A-Za-z0-9]$/.test(toHash(a))) loose++; }
t(!wrong, 'ثلاثة آلاف قائمة عشوائية', wrong);
t(!loose, 'حروف الرابط كلها لاتينية وأرقام، وآخرها ليس رمزاً تسقطه التطبيقات', loose);

const link = toHash(game), refuse = h => { try { fromHash(h); return false; } catch (e) { return /ناقص/.test(e.message); } };
t(Array.from({ length: link.length - 3 }, (_, i) => link.slice(0, i + 3)).every(refuse), 'الرابط المقطوع من أي موضع يُرفض');
t(refuse(link.slice(0, 60) + (link[60] === 'a' ? 'b' : 'a') + link.slice(61)), 'الرابط المغيَّر يُرفض');
t(fromHash('') === null && fromHash('#start') === null, 'رابط اللعبة العادي لا يتأثر');
t(link.length / game.length < 130, `طول الرابط: ${Math.round(link.length / game.length)} حرفاً للسؤال`);
process.exit(bad ? 1 : 0);
