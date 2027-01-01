/* هل يعرض Chrome زر التثبيت؟ node tests/install.mjs   وللنسخة المنشورة: GAME_URL=https://…/
   يسأل المتصفح نفسه عما يمنع التثبيت. يلزمه ملف مستخدم عادي، فالنافذة الخفية لا تثبّت شيئاً. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from './lib.mjs';

const srv = await serve(), dir = mkdtempSync(join(tmpdir(), 'install-')), bad = [];
const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
try {
  const page = ctx.pages()[0] || await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await page.addInitScript(() => addEventListener('beforeinstallprompt', e => { globalThis.offered = e.platforms; }));
  await page.goto(srv.url);
  const { url, errors, data } = await cdp.send('Page.getAppManifest');
  for (const e of errors) bad.push('ملف التثبيت: ' + e.message);
  const m = JSON.parse(data || '{}');
  for (const i of m.icons || []) {
    const q = await page.evaluate(async u => { const r = await fetch(u), b = r.ok && await createImageBitmap(await r.blob()); return b ? `${b.width}x${b.height}` : r.status; }, new URL(i.src, url).href);
    if (q !== i.sizes) bad.push(`أيقونة ${i.src}: ${q} بدل ${i.sizes}`);
  }
  /* المعرّف يُحسب من جذر الموقع لا من مجلد اللعبة: "./" يساوي معرّف كل لعبة أخرى على الحساب نفسه كتبته هكذا، فيعدّهما Chrome لعبة واحدة */
  const id = new URL(m.id || '', new URL(m.start_url, url).origin).pathname;
  if (id !== '/mat3am-ma3lumat/') bad.push('معرّف التثبيت ليس خاصاً باللعبة: ' + id);
  if (await page.title() !== m.name) bad.push('اسم التثبيت غير اسم اللعبة');
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  for (const e of installabilityErrors) bad.push('يمنع التثبيت: ' + e.errorId);
  console.log(`${m.name} | ${m.display} | أيقونات ${m.icons?.length} | عرض المتصفح التثبيت: ${await page.waitForFunction(() => globalThis.offered, null, { timeout: 15000 }).then(() => 'نعم', () => 'لا')}`);
} finally { await ctx.close(); srv.stop(); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch {} }
console.log(bad.length ? bad.map(b => '✗ ' + b).join('\n') : '✓ لا شيء يمنع زر التثبيت');
process.exit(bad.length ? 1 : 0);