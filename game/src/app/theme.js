/* الخطوط. كلها برخصة SIL Open Font License، والملفات داخل مجلد fonts. */

export const THEME = {
  plate: '"Plate", sans-serif',      /* خط الصحون: بسيط وواضح */
  ui: '"Plate", sans-serif',
  board: '"Board", "Plate", sans-serif',
};

/* خط لوحة السؤال فيه طابع المشهد */
export const BOARD_FONTS = {
  kitchen: '"Marhey", "Plate", sans-serif',
  theatre: '"Rakkas", "Plate", sans-serif',
  library: '"Aref Ruqaa", "Plate", sans-serif',
  garden: '"El Messiri", "Plate", sans-serif',
  palace: '"Amiri", "Plate", serif',
};

const FACES = [
  ['Plate', 'plex-700.woff2', '700'], ['Plate', 'plex-600.woff2', '600'], ['Plate', 'plex-500.woff2', '500'],
  ['Marhey', 'marhey-vf.woff2', '300 700'], ['Rakkas', 'rakkas.woff2', '400 700'], ['Aref Ruqaa', 'arefruqaa-700.woff2', '700'],
  ['El Messiri', 'elmessiri-vf.woff2', '400 700'], ['Amiri', 'amiri-700.woff2', '700'],
];

export async function loadFonts(base) {
  await Promise.all(FACES.map(async ([family, file, weight]) => {
    const f = new FontFace(family, `url(${new URL('fonts/' + file, base).href}) format("woff2")`, { weight });
    document.fonts.add(await f.load());
  }));
}
