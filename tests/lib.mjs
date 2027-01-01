/* أدوات مشتركة لاختبارات المتصفح: خادم محلي على منفذ حر، وChrome بلا واجهة بملف مؤقت. */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { chromium } from 'playwright-core';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const SHOTS = ROOT + 'shots/';
mkdirSync(SHOTS, { recursive: true });

const freePort = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

/* لاختبار النسخة المنشورة بدل التي على الجهاز: GAME_URL=https://…/matbakh-ma3lumat/ */
const LIVE = process.env.GAME_URL || '', OWN = LIVE ? [new URL(LIVE).hostname] : ['127.0.0.1', 'localhost'];

export async function serve(extra = []) {
  if (LIVE) return { url: LIVE, stop() {} };
  const port = await freePort(), p = spawn(process.execPath, [ROOT + 'tools/serve.mjs', '--port', String(port), ...extra], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { p.stdout.once('data', ok); p.once('exit', () => no(new Error('الخادم لم يعمل'))); });
  return { url: `http://127.0.0.1:${port}/`, stop: () => p.kill() };
}

export const SCREENS = {
  desktop: { width: 1920, height: 1080, dpr: 1 },
  laptop: { width: 1366, height: 768, dpr: 1 },
  ipad: { width: 1180, height: 820, dpr: 2, touch: true },
  phone: { width: 844, height: 390, dpr: 3, touch: true },
  small: { width: 667, height: 375, dpr: 2, touch: true },
};

/* GL=soft يرسم بالمعالج: لاختبارات المنطق حين يكون كرت الشاشة مشغولاً بالتصوير. لا يصلح لقياس السرعة */
export const SOFT = process.env.GL === 'soft';
const GPU = SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-accelerated-video-decode'] : ['--use-angle=d3d11'];

export async function launch(args = []) {
  return chromium.launch({ channel: 'chrome', headless: true, args: [...GPU, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    /* صفحات الاختبار على هذا الجهاز نفسه، وChrome يمنع الإطار المعزول من فتح عنوان محلي */
    '--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets', ...args] });
}

/* مقاس شاشة. الرسم بالمعالج يكتفي ببكسل لكل نقطة */
export function context(browser, screen = 'desktop') {
  const s = typeof screen === 'string' ? SCREENS[screen] : screen;
  return browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: SOFT ? 1 : s.dpr, hasTouch: !!s.touch, isMobile: !!s.touch, locale: 'ar' });
}

/* صفحة جديدة تجمع كل خطأ في وحدة التحكم. before يجهّز الصفحة قبل فتح اللعبة */
export async function open(browser, url, screen = 'desktop', query = '', before = null) {
  const ctx = await context(browser, screen), page = await ctx.newPage(), errors = [];
  await before?.(page);
  page.on('pageerror', e => errors.push('استثناء: ' + (e.stack || e.message)));
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall due to ReadPixels|queueSerial/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push('طلب فشل: ' + r.url() + ' ' + r.failure()?.errorText); });
  page.on('request', r => { const u = new URL(r.url()); if (!OWN.includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) errors.push('اتصال خارجي: ' + r.url()); });
  await page.goto(url + '?test=1&' + query);
  return { page, ctx, errors };
}

export async function ready(page) {
  try { await page.waitForFunction(() => globalThis.__game?.ready || document.body.dataset.screen === 'error', null, { timeout: 30000, polling: 100 }); } catch {
    /* ما الذي لم يصل؟ */
    const s = await Promise.race([page.evaluate(() => ({ screen: document.body.dataset.screen, bar: document.querySelector('#loading i, #loading .bar i, #loading [style]')?.getAttribute('style'), hidden: document.hidden,
      last: performance.getEntriesByType('resource').slice(-3).map(e => e.name.split('/').slice(-3).join('/') + ' ' + Math.round(e.responseEnd)), n: performance.getEntriesByType('resource').length, now: Math.round(performance.now()) })), new Promise(f => setTimeout(() => f('الصفحة لا تستجيب'), 4000))]);
    throw new Error('التحميل لم يكتمل: ' + JSON.stringify(s));
  }
  const err = await page.evaluate(() => (document.body.dataset.screen === 'error' ? document.getElementById('errText').textContent : ''));
  if (err) throw new Error('شاشة الخطأ: ' + err);
  if (SOFT) await page.evaluate(() => { __game.every = 15; });
}
