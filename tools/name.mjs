/* يكتب اسم اللعبة من game/settings.js في عنوان الصفحة وفي البطاقة التي تظهر حين يُشارك الرابط: node tools/name.mjs
   يشغّله النشر وحده، فيبقى settings.js المكان الوحيد الذي يُغيَّر منه الاسم. */
import { readFileSync, writeFileSync } from 'node:fs';
import { GAME_NAME } from '../game/settings.js';

const file = new URL('../game/index.html', import.meta.url), html = readFileSync(file, 'utf8');
const name = GAME_NAME.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const out = html.replace(/<title>[^<]*/, () => '<title>' + name).replace(/(property="og:title" content=")[^"]*/, (_, a) => a + name);
if (out !== html) writeFileSync(file, out);
/* والاسم الذي يظهر تحت الأيقونة بعد التثبيت */
const app = new URL('../game/manifest.webmanifest', import.meta.url), m = JSON.parse(readFileSync(app, 'utf8'));
if (m.name !== GAME_NAME) writeFileSync(app, JSON.stringify({ ...m, name: GAME_NAME, short_name: GAME_NAME }, null, 2) + '\n');
console.log('اسم اللعبة: ' + GAME_NAME);
