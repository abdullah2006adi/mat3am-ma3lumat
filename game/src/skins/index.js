/* المشاهد المصوّرة. ما ليس هنا يظهر بالأشكال المؤقتة. */

import { loadJson } from '../core/net.js';
import { loadFilm } from './film.js';
import { PalaceScene } from './palace.js';

const film = (id, Kind) => (skin, part) => loadFilm(id, skin, skin.base, Kind, part);

export const FILMS = { kitchen: film('kitchen'), theatre: film('theatre'), library: film('library'), garden: film('garden'), palace: film('palace', PalaceScene) };

/* ما تشترك فيه المشاهد: الأصوات. تكمل تحميلها في الخلفية ولا تؤخر شاشة البداية */
export async function loadCommon({ audio, base }) {
  const dir = new URL('assets/audio/', base);
  try { audio.catalog(await loadJson(new URL('audio.json', dir)), dir); } catch (e) { console.warn('[صوت]', e.message); }
}