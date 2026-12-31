/* فاحص الأسئلة: npm run check
   أو لملف آخر: node tools/check-questions.mjs مسار-الملف.json */
import { readFileSync, existsSync } from 'node:fs';
import { checkQuestions } from '../game/src/core/questions-check.js';
import { SCENE_ORDER } from '../game/settings.js';

const file = process.argv[2] || new URL('../game/questions.json', import.meta.url);
if (typeof file === 'string' && !existsSync(file)) { console.log('الملف غير موجود: ' + file); process.exit(2); }
let data;
try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
  console.log('الملف ليس بصيغة JSON صحيحة. الأغلب أن فيه فاصلة ناقصة أو زائدة أو علامة تنصيص غير مغلقة.\n' + e.message);
  process.exit(2);
}
const r = checkQuestions(data, { scenes: SCENE_ORDER });
const show = (title, items) => {
  if (!items.length) return;
  console.log('\n' + title);
  let last = '';
  for (const i of items) { if (i.q !== last) console.log('\n  ' + i.q); last = i.q; console.log('    - ' + i.message); }
};
show(`✗ مرفوض (${r.errors.length}): هذه الأسئلة لن تظهر في اللعبة حتى تُصلح`, r.errors);
show(`⚠ يحتاج إلى حكمك (${r.warnings.length}): السؤال يعمل، وأنت تقرر`, r.warnings);
console.log(`\n${r.errors.length ? '✗' : '✓'} الأسئلة الصالحة: ${r.valid.length}`);
process.exit(r.errors.length ? 1 : 0);
