// 🔲 Boggle Blitz (v8.25.0): a 4x4 grid of letters; words are spelled from touching letters (any direction,
// diagonals too), each grid square used once per word. Pure helpers so the card and tests share them.
import { POWER_PLAY_VALUES } from '../config/gameplay';
import { TILE_DISTRIBUTION, VOWELS } from '../constants';

export const BOGGLE_SIDE = 4;

/** The squares that touch square i (up to 8). */
export const boggleNeighbors = (i: number): number[] => {
  const r = Math.floor(i / BOGGLE_SIDE), c = i % BOGGLE_SIDE, out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const R = r + dr, C = c + dc;
    if (R >= 0 && R < BOGGLE_SIDE && C >= 0 && C < BOGGLE_SIDE) out.push(R * BOGGLE_SIDE + C);
  }
  return out;
};

/** Can square `next` follow the squares picked so far? (Touching the last one and not used yet.) */
export const canExtend = (picked: number[], next: number): boolean =>
  !picked.includes(next) && (picked.length === 0 || boggleNeighbors(picked[picked.length - 1]).includes(next));

/** A path of squares that spells the word in this grid, or null. */
export const traceWord = (grid: string[], word: string): number[] | null => {
  const w = word.toUpperCase();
  const go = (i: number, k: number, path: number[]): number[] | null => {
    if (grid[i] !== w[k]) return null;
    const next = [...path, i];
    if (k === w.length - 1) return next;
    for (const n of boggleNeighbors(i)) if (!next.includes(n)) { const found = go(n, k + 1, next); if (found) return found; }
    return null;
  };
  for (let i = 0; i < grid.length; i++) { const p = go(i, 0, []); if (p) return p; }
  return null;
};

/** Points a word pays (before the level's prize growth). Longer than the table uses its last entry. */
export const bogglePoints = (length: number): number => {
  const table = POWER_PLAY_VALUES.bogglePoints;
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (length < keys[0]) return 0;
  return table[Math.min(length, keys[keys.length - 1])];
};

/** A grid of 16 single letters drawn from the tile mix (no Q, 4 to 7 vowels). */
export const dealBoggle = (rand: () => number = Math.random): string[] => {
  const bag = Object.entries(TILE_DISTRIBUTION).filter(([l]) => l.length === 1 && l !== 'Q').flatMap(([l, d]) => Array(d.count).fill(l) as string[]);
  for (;;) {
    const pool = [...bag], grid: string[] = [];
    for (let i = 0; i < BOGGLE_SIDE * BOGGLE_SIDE; i++) grid.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
    const vowels = grid.filter(l => VOWELS.has(l)).length;
    if (vowels >= 4 && vowels <= 7) return grid;
  }
};
