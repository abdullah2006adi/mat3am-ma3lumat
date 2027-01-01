/* يشغّل اختبارات المنطق كلها متوازية: npm test
   كل مستوى ألف جولة، ووضعا «متدرج» و«مخصص»، ومعها ألف جولة لأغطية القصر، والفاحص، وخفض الجودة التلقائي، وترتيب البطاقات، ورابط المشاركة. */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url)), rounds = process.argv[2] || '1000';
const jobs = [
  ['logic.mjs', 'easy', rounds, 'plate'], ['logic.mjs', 'medium', rounds, 'plate'], ['logic.mjs', 'hard', rounds, 'plate'],
  ['logic.mjs', 'easy', rounds, 'dome'], ['logic.mjs', 'medium', rounds, 'dome'], ['logic.mjs', 'hard', rounds, 'dome'],
  /* أطراف وضع «مخصص»: أقل مدة وأكثر صحيحة، وأطول خلط وأسرعه */
  ...['6,1,slow,5', '6,5,slow,5', '10,5,slow,5', '6,5,fast,30', '8,3,medium,10', '10,1,fast,30'].flatMap(c => ['plate', 'dome'].map(s => ['logic.mjs', 'custom:' + c, String(Math.ceil(rounds / 20)), s])),
  ['modes.mjs'], ['checker.mjs'], ['pace.mjs'], ['spread.mjs'], ['link.mjs'],
];
const codes = await Promise.all(jobs.map(([file, ...args]) => new Promise(done => {
  let out = '';
  const p = spawn(process.execPath, [dir + file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.setEncoding('utf8').on('data', d => { out += d; });
  p.stderr.setEncoding('utf8').on('data', d => { out += d; });
  p.on('close', code => { process.stdout.write(out); done(code); });
})));
const failed = codes.filter(Boolean).length;
console.log(failed ? `فشل ${failed} من ${codes.length}` : `نجحت الاختبارات كلها (${codes.length})`);
process.exit(failed ? 1 : 0);
