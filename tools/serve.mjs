/* خادم محلي للتجربة: npm run serve ثم افتح http://localhost:8177
   خيارات: --open (يفتح المتصفح)   --lan (ليفتحه الجوال على الشبكة نفسها)   --port 8177   --slow 1.5 (يحاكي إنترنت بطيئاً: ميغابت في الثانية) */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { exec } from 'node:child_process';
import { Transform } from 'node:stream';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = fileURLToPath(new URL('../game/', import.meta.url)), PORT = +arg('port', 8177), SLOW = +arg('slow', 0), LAN = process.argv.includes('--lan');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

/* يبطئ التدفق إلى السرعة المطلوبة. السرعة للاتصال كله، تتقاسمها الملفات التي تُحمّل معاً */
let line = 0;
const throttle = mbit => {
  const perMs = mbit * 1e6 / 8 / 1000;
  return new Transform({ transform(chunk, _, cb) { line = Math.max(line, Date.now()) + chunk.length / perMs; setTimeout(() => cb(null, chunk), Math.max(0, line - Date.now())); } });
};

const answer = (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(ROOT, path));
  let st;
  try { if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) throw 0; st = statSync(file); if (!st.isFile()) throw 0; } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404'); return; }
  const head = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'access-control-allow-origin': '*', 'accept-ranges': 'bytes', 'last-modified': st.mtime.toUTCString() };
  if (req.headers['if-modified-since'] && !req.headers.range && Math.floor(st.mtimeMs / 1000) <= Math.floor(Date.parse(req.headers['if-modified-since']) / 1000)) { res.writeHead(304, head); res.end(); return; }
  let start = 0, end = st.size - 1, code = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, st.size - +m[2]);
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); return; }
    code = 206; head['content-range'] = `bytes ${start}-${end}/${st.size}`;
  }
  head['content-length'] = end - start + 1;
  res.writeHead(code, head);
  if (req.method === 'HEAD') { res.end(); return; }
  const s = createReadStream(file, { start, end });
  (SLOW ? s.pipe(throttle(SLOW)) : s).pipe(res);
  res.on('close', () => s.destroy());
};

const open = () => { if (process.argv.includes('--open')) exec(`${{ win32: 'start ""', darwin: 'open' }[process.platform] || 'xdg-open'} http://localhost:${PORT}`).on('error', () => {}); };
const server = createServer(answer);
server.on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log('اللعبة تعمل من قبل في نافذة أخرى على  http://localhost:' + PORT);
  open();
});
server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('اللعبة تعمل على  http://localhost:' + PORT);
  if (LAN) for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`من الجوال على الشبكة نفسها:  http://${a.address}:${PORT}`);
  /* بعض البرامج تجرّب localhost على العنوان الحديث أولاً، فتتأخر ثانيتين إن لم يُجب أحد */
  createServer(answer).on('error', open).listen(PORT, '::1', open);
});
