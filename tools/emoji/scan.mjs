// v8.19.0: finds every emoji the game shows, so the Noto emoji font ships only those (tools/emoji/build-emoji-font.mjs).
// Scans the source that ends up on screen (components, services, data, config...), not tests.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const ROOTS = ['components', 'services', 'data', 'config', 'ui', 'utils', 'hooks', 'App.tsx', 'index.tsx', 'constants.ts', 'types.ts', 'index.css'];

// Symbols the game uses as plain text (play arrows, card suits, ticks, a return arrow). Noto draws them as coloured
// emoji buttons, so they stay in the text font. Written with U+FE0F they'd still be text: keep it that way.
export const TEXT_SYMBOLS = ['▶', '◀', '⏏', '⏸', '⏯', '♥', '♠', '♣', '♦', '✔', '↩', '↪', '⬆', '™', '©', '®', '‼', '⁉'];

// An emoji with its modifiers: variation selector, keycap, skin tone, and ZWJ joins; or a flag (two regional letters).
const EMOJI = /\p{Extended_Pictographic}(?:️|⃣|[\u{1F3FB}-\u{1F3FF}])*(?:‍\p{Extended_Pictographic}(?:️|[\u{1F3FB}-\u{1F3FF}])*)*|[\u{1F1E6}-\u{1F1FF}]{2}|[0-9#*]️?⃣/gu;

const files = (root, p) => {
  const full = join(root, p);
  if (!existsSync(full)) return [];
  if (statSync(full).isDirectory()) {
    if (/__tests__|node_modules/.test(p)) return [];
    return readdirSync(full).flatMap(f => files(root, join(p, f)));
  }
  return /\.(tsx?|css)$/.test(p) && !/\.test\.tsx?$/.test(p) ? [full] : [];
};

/** Every emoji sequence in the game's source, sorted, without the plain-text symbols. */
export function scanEmoji(root = '.') {
  const found = new Set();
  for (const f of ROOTS.flatMap(r => files(root, r))) {
    for (const m of readFileSync(f, 'utf8').matchAll(EMOJI)) {
      const seq = m[0];
      const base = seq.replace(/️/g, '');
      if (TEXT_SYMBOLS.includes(base)) continue;
      found.add(seq);
    }
  }
  return [...found].sort();
}

/** The code points a font needs to draw those sequences (ZWJ and FE0F included). */
export function codepointsFor(seqs) {
  const cps = new Set();
  // Digits, # and * (keycaps) stay in the text font: a keycap like 4️⃣ falls back to the phone's own emoji.
  for (const s of seqs) for (const ch of s) { const c = ch.codePointAt(0); if (c >= 0xa0) cps.add(c); }
  return [...cps].sort((a, b) => a - b);
}

// Browsers only mix faces whose weight and style match exactly, so the emoji face copies each face index.tsx loads
// (e.g. '@fontsource/poppins/latin-600.css' → Poppins 600 normal). A catch-all weight range would win over a
// missing weight and draw that text's letters in a fallback font.
export function gameFaces(root = '.') {
  const faces = [];
  for (const [, pkg, weight, italic] of readFileSync(join(root, 'index.tsx'), 'utf8').matchAll(/@fontsource\/([a-z0-9-]+)\/latin-(\d+)(-italic)?\.css/g)) {
    const css = readFileSync(require.resolve(`@fontsource/${pkg}/latin-${weight}${italic ?? ''}.css`), 'utf8');
    faces.push({ family: css.match(/font-family: '([^']+)'/)[1], weight, style: italic ? 'italic' : 'normal' });
  }
  return faces;
}
