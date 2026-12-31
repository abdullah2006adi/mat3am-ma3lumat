/* يقيس عرض كل حرف في خط الصحون بأشكاله الأربعة ويكتب game/src/core/letters.js
   شغّله مرة أخرى إن غيّرت خط الصحون: node tools/letters.mjs */
import { writeFileSync } from 'node:fs';
import { launch, open, ready, serve, ROOT } from '../tests/lib.mjs';

const b = await launch(), srv = await serve(), { page } = await open(b, srv.url, 'laptop', 'scene=theatre');
await ready(page);
const T = await page.evaluate(() => {
  const g = document.createElement('canvas').getContext('2d'), J = '\u200D', out = {};
  g.font = '700 1000px "Plate"'; g.direction = 'rtl';
  const w = s => Math.round(g.measureText(s).width);
  const arabic = 'ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي', plain = ' 0123456789٠١٢٣٤٥٦٧٨٩.,،:؛؟!()-–/%+«»"\'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const c of [...arabic, 'لا', 'لأ', 'لإ', 'لآ']) out[c] = [w(c), w(J + c), w(c + J), w(J + c + J)];      /* منفرد، وآخر، وأول، ووسط */
  for (const c of plain) out[c] = w(c);
  return out;
});
await b.close(); srv.stop();
writeFileSync(ROOT + 'game/src/core/letters.js', `/* عرض الحروف في خط الصحون، بأجزاء من ألف من حجم الخط: [منفرد، آخر، أول، وسط]. يكتبه tools/letters.mjs فلا يُعدّل باليد */\nexport const LETTERS = ${JSON.stringify(T)};\n`);
console.log(Object.keys(T).length + ' حرفاً');
process.exit(0);
