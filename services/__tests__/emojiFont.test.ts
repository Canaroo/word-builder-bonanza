import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
// @ts-ignore: a plain .mjs build helper
import { scanEmoji, codepointsFor, TEXT_SYMBOLS, gameFaces } from '../../tools/emoji/scan.mjs';

// v8.19.0: every emoji is drawn by fonts/wn-emoji.woff2 (Noto Color Emoji, cut down to the game's own emoji).
describe('Noto emoji font', () => {
  const css = readFileSync('fonts/wn-emoji.css', 'utf8');

  it('holds every emoji the game shows (run `node tools/emoji/build-emoji-font.mjs` after adding one)', () => {
    const manifest: string[] = JSON.parse(readFileSync('tools/emoji/manifest.json', 'utf8'));
    const missing = scanEmoji('.').filter((s: string) => !manifest.includes(s));
    expect(missing, `not in the Noto font yet: ${missing.join(' ')}`).toEqual([]);
  });

  // Browsers only mix faces with the same weight and style, so there's one emoji face per game face, exactly matched.
  it('matches every font face index.tsx loads (rebuild after adding one)', () => {
    const faces = gameFaces('.');
    expect(faces.length).toBeGreaterThanOrEqual(14);
    for (const f of faces)
      expect(css, `${f.family} ${f.weight} ${f.style}`).toContain(`font-family: '${f.family}';\n  font-style: ${f.style};\n  font-weight: ${f.weight};`);
    expect(css).not.toMatch(/font-weight: \d+ \d+/);
  });

  it('never takes letters, digits or the plain-text symbols (▶, card suits, ✔...)', () => {
    const range = css.match(/unicode-range: ([^;]+);/)![1];
    const covered = new Set<number>();
    for (const part of range.split(',')) {
      const [a, b] = part.replace('U+', '').split('-').map(h => parseInt(h, 16));
      for (let c = a; c <= (b ?? a); c++) covered.add(c);
    }
    for (let c = 0; c < 0xa0; c++) expect(covered.has(c), `U+${c.toString(16)}`).toBe(false);
    for (const s of TEXT_SYMBOLS) expect(covered.has(s.codePointAt(0)!), s).toBe(false);
    expect(covered.has('💣'.codePointAt(0)!)).toBe(true);
    expect(codepointsFor(['4️⃣'])).not.toContain(0x34);
  });

  it('stays small enough to precache', () => {
    expect(statSync('fonts/wn-emoji.woff2').size).toBeLessThan(1.5 * 1024 * 1024);
  });
});
