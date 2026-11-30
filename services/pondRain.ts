// v8.6.0: the rules of two 30-second PowerPlay games, kept pure so they can be tested.
// 🐠 Fish Are Friends, Not Food (FishPond in components/PondRain.tsx) and 🍝 Cloudy with a Chance of Letters
// (LetterRain). Values in POWER_PLAY_VALUES (fish*, rain*).
import { POWER_PLAY_VALUES as V } from '../config/gameplay';
import { TILE_DISTRIBUTION, VOWELS } from '../constants';
import { lengthMultiplier } from './rules';

const BAG: string[] = Object.entries(TILE_DISTRIBUTION).flatMap(([l, d]) => Array<string>(d.count).fill(l));
const pick = <T,>(xs: readonly T[], rng: () => number): T => xs[Math.floor(rng() * xs.length)];
export const letterPoints = (letter: string): number => TILE_DISTRIBUTION[letter]?.points ?? 1;

/** What a word pays: perPoint x its letters' points x the length bonus, x2 with a gold tile in it, rounded to 5
 * (prizes are, so the level boost never shows a 449 → 450 "boost" at level 1). */
export const wordPay = (word: string, perPoint: number, gold = false): number =>
  Math.round(perPoint * [...word.toUpperCase()].reduce((s, l) => s + letterPoints(l), 0) * lengthMultiplier(word.length) / 5) * 5 * (gold ? 2 : 1);

// ---------------- 🐠 Fish Are Friends, Not Food ----------------
export type FishKind = 'fish' | 'gold' | 'puffer' | 'boot';
export interface PondFish { id: number; at: number; lane: number; ltr: boolean; letter: string; kind: FishKind; swimMs: number }
export interface PondDeal { starter: string[]; fish: PondFish[] }
export const POND_LANES = 3;
/** Common letters (1 point) swim slowly, 2-3 point letters a bit faster, rare letters fast. */
export const swimMsFor = (letter: string): number => [V.fishSwimMs.common, V.fishSwimMs.mid, V.fishSwimMs.rare][laneFor(letter)];
/** Which lane a letter swims in: common letters near the top, rarer ones deeper, the rarest at the bottom
 * ("go deep for the Z"). Each lane has one speed, so fish never overtake each other. */
export const laneFor = (letter: string): number => {
  const p = letterPoints(letter);
  return p >= 4 ? 2 : p >= 2 ? 1 : 0;
};
const LANE_SWIM = (): number[] => [V.fishSwimMs.common, V.fishSwimMs.mid, V.fishSwimMs.rare];
/** Fish in one lane start at least this far apart, so they never overlap. */
export const LANE_GAP_MS = 1100;
/** The starter bucket and every fish that swims by in the 30 seconds, dealt once (and saved by the card). */
export const dealPond = (rng: () => number = Math.random): PondDeal => {
  const vowels = [...VOWELS];
  const starter = Array.from({ length: V.fishStart }, (_, i) => (i < V.fishStartVowels ? pick(vowels, rng) : pick(BAG, rng)));
  const fish: PondFish[] = [];
  const end = V.fishSeconds * 1000;
  const lastAt = [-Infinity, -Infinity, -Infinity];
  const lastDir: boolean[] = [true, false, true];
  let id = 0;
  for (let at = 200; at < end; at += V.fishEveryMs * (0.7 + rng() * 0.6)) {
    const r = rng();
    const kind: FishKind = r < V.fishPufferChance ? 'puffer' : r < V.fishPufferChance + V.fishBootChance ? 'boot'
      : r < V.fishPufferChance + V.fishBootChance + V.fishGoldChance ? 'gold' : 'fish';
    const letter = kind === 'puffer' || kind === 'boot' ? '' : pick(BAG, rng);
    const lane = letter ? laneFor(letter) : Math.floor(rng() * POND_LANES);
    if (at - lastAt[lane] < LANE_GAP_MS) continue; // that lane is busy: this one swims elsewhere in the pond
    lastAt[lane] = at;
    // A lane keeps one direction for a stretch, so fish don't swim through each other head-on.
    if (rng() < 0.15) lastDir[lane] = !lastDir[lane];
    fish.push({ id: id++, at: Math.round(at), lane, ltr: lastDir[lane], letter, kind, swimMs: LANE_SWIM()[lane] });
  }
  return { starter, fish };
};
/** Where a fish is at `elapsed` ms: x from 0 to 100 (% of the pond's width), or null when it isn't in the pond. */
export const fishX = (f: PondFish, elapsed: number): number | null => {
  const t = (elapsed - f.at) / f.swimMs;
  if (t < 0 || t > 1) return null;
  return f.ltr ? -8 + t * 116 : 108 - t * 116;
};
/** The hook sits at this x (%); a fish within FISH_HIT of it, in the hook's lane, bites. */
export const HOOK_X = 72;
export const FISH_HIT = 7;
export const fishBiting = (fish: PondFish[], elapsed: number, lane: number, taken: number[]): PondFish | null =>
  fish.find(f => f.lane === lane && !taken.includes(f.id) && (() => { const x = fishX(f, elapsed); return x !== null && Math.abs(x - HOOK_X) <= FISH_HIT; })()) ?? null;

// ---------------- 🍝 Cloudy with a Chance of Letters ----------------
export type RainKind = 'letter' | 'gold' | 'meatball';
export interface RainDrop { letter: string; kind: RainKind; col: number }
/** Ms until the next letter falls, `elapsed` ms into the storm: rainDropMs[0] at the start to [1] at the end. */
export const rainDropMs = (elapsed: number): number => {
  const [a, b] = V.rainDropMs;
  const t = Math.min(1, Math.max(0, elapsed / (V.rainSeconds * 1000)));
  return Math.round(a - (a - b) * t);
};
/** How many letters fall in a full storm. */
export const rainDropCount = (): number => {
  let n = 0;
  for (let t = 0; t < V.rainSeconds * 1000; t += rainDropMs(t)) n++;
  return n;
};
/** Every letter of the storm, dealt once (and saved by the card), each with the column it starts falling in. */
export const dealRain = (rng: () => number = Math.random): RainDrop[] =>
  Array.from({ length: rainDropCount() + 2 }, () => {
    const r = rng();
    const kind: RainKind = r < V.rainGoldChance ? 'gold' : r < V.rainGoldChance + V.rainMeatballChance ? 'meatball' : 'letter';
    return { letter: pick(BAG, rng), kind, col: Math.floor(rng() * V.rainCols) };
  });
export interface RainCell { id: number; letter: string; kind: RainKind }
/** Takes a spelled word's cells off the board; a meatball also clears every cell at its height. */
export const clearFromBoard = (cols: RainCell[][], ids: number[]): RainCell[][] => {
  const rows = new Set<number>();
  cols.forEach(col => col.forEach((c, h) => { if (ids.includes(c.id) && c.kind === 'meatball') rows.add(h); }));
  return cols.map(col => col.filter((c, h) => !ids.includes(c.id) && !rows.has(h)));
};
