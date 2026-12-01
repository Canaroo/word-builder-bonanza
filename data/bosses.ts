// Boss rounds: every few levels a pop-culture villain sets a rule for the next few words.
// Land enough words that follow it (hits) to earn that boss's Boss Badge. Words that break the
// rule still score normally: a boss can only be beaten, never lost to.
// Timing and rewards live in config/gameplay.ts (BOSS); the round logic is in services/rules.ts.
import type { Tile } from '../types';
import { VOWELS, TILE_DISTRIBUTION } from '../constants';

export type BossTier = 'early' | 'mid' | 'late';

/** What a rule can look at besides the word: your last valid word, and scores. */
export interface BossContext {
  /** Your last valid word before this one, uppercase ('' if none). */
  last: string;
  /** This word's score. */
  score: number;
  /** Your last valid word's score (0 if none). */
  lastScore: number;
}

export interface Boss {
  /** Permanent: saved in players' Badge Cases. Never rename or remove one that has shipped. */
  id: string;
  name: string;
  icon: string;
  tier: BossTier;
  /** Where the villain is from, shown in the Badge Case. */
  source: string;
  /** Short rule for the boss banner, e.g. "NO E". */
  rule: string;
  /** The rule as a sentence, for the intro and the Badge Case. */
  description: string;
  /** The villain's line on the intro pop-up. */
  taunt: string;
  /** Hits this boss needs for the Badge when its rule is one of the hardest (default: BOSS.hitsToWin). */
  hitsToWin?: number;
  /** Does this word follow the rule? `tiles` is the whole rack, including the word's tiles. */
  check: (word: string, tiles: Tile[], ctx: BossContext) => boolean;
  /** Tiles to dim (they'd break the rule) or make glow (the rule needs them). */
  tileHint?: (tile: Tile, tiles: Tile[], ctx: BossContext) => 'dim' | 'glow' | null;
  /**
   * Why a word missed, in plain words (v7.51.1). Rules with two parts need it: the tile hint shows
   * only the letter part, so a 3-letter word that avoids every dimmed tile still misses, and
   * "broke the rule" didn't say why (players thought Magneto was broken).
   */
  missReason?: (word: string, tiles: Tile[], ctx: BossContext) => string;
}

const vowelCount = (word: string) => [...word].filter(l => VOWELS.has(l)).length;
const noLetters = (...letters: string[]) => ({
  check: (word: string) => !letters.some(l => word.includes(l)),
  tileHint: (tile: Tile) => (letters.some(l => tile.letter.includes(l)) ? 'dim' as const : null),
});
/** The hardest rules (v7.33): few words in a hand follow them, so these bosses need fewer hits. */
const HARD_RULE_HITS = 4;
/** Easy letter bans get a length floor too (v7.33): 3-letter words don't count as hits. */
const MIN_HIT_LETTERS = 4;
/** Miss reasons for "no X, and 4+ letters" rules: say which part the word broke. */
const tooShort = (word: string) => `too short: ${word.length} letters, needs ${MIN_HIT_LETTERS}+`;
const usedLetters = (word: string, banned: string) => [...new Set([...word].filter(l => banned.includes(l)))].join(', ');
const noLetterMiss = (letter: string) => (word: string) => word.length < MIN_HIT_LETTERS ? tooShort(word) : `used ${letter}`;
/** What a tile is worth right now: a PowerPlay can change it for a while (the number on the tile). */
const tileValue = (t: Tile) => t.tempPoints ?? t.points ?? 0;
const rarestPoints = (tiles: Tile[]) => Math.max(0, ...tiles.map(tileValue));
/** Lord Business (v7.67.6): every tile ties for the top value, so any word counts and nothing glows.
 * It used to light every tile red (about 1 hand in 20 is all 1-point tiles), which read as a bug. */
/** Lord Farquaad (v8.8.0): the most a word's letters can be worth. */
const FARQUAAD_MAX = 6;
/** What a word's letters are worth on the tiles (their printed points). */
const letterPoints = (word: string) => [...word].reduce((sum, l) => sum + (TILE_DISTRIBUTION[l]?.points ?? 0), 0);
const allTied = (tiles: Tile[]) => tiles.length > 0 && tiles.every(t => tileValue(t) === rarestPoints(tiles));

export const BOSSES: Boss[] = [
  // --- Early (the first boss level) ---
  {
    id: 'mojoJojo', name: 'Mojo Jojo', icon: '🧠', tier: 'early', source: 'The Powerpuff Girls',
    rule: 'NO REPEATS', description: 'No letter can appear twice in a word.',
    taunt: 'Mojo Jojo forbids repetition! Repetition is forbidden!',
    check: word => new Set(word).size === word.length,
  },
  {
    id: 'cobraCommander', name: 'Cobra Commander', icon: '🐍', tier: 'early', source: 'G.I. Joe',
    rule: 'NO S', description: 'No S in your words.',
    taunt: 'Cobraaa! I have taken every S for myself!',
    ...noLetters('S'),
  },
  {
    id: 'kingDedede', name: 'King Dedede', icon: '🔨', tier: 'early', source: 'Kirby',
    rule: '4+ LETTERS', description: 'Every word needs at least 4 letters.',
    taunt: 'Short words? Not in MY Dream Land!',
    check: word => word.length >= 4,
  },
  {
    id: 'drWily', name: 'Dr. Wily', icon: '🤖', tier: 'early', source: 'Mega Man',
    rule: 'END ON A CONSONANT', description: 'Every word must end with a consonant.',
    taunt: 'My robots only obey words that end hard!',
    check: word => word.length > 0 && !VOWELS.has(word[word.length - 1]),
  },
  // --- Mid ---
  {
    id: 'theNoid', name: 'The Noid', icon: '🍕', tier: 'mid', source: "Domino's Pizza",
    rule: `NO E · ${MIN_HIT_LETTERS}+ LETTERS`, description: `No E in your words, and at least ${MIN_HIT_LETTERS} letters.`,
    taunt: 'Avoid the E! And no puny words!',
    ...noLetters('E'),
    check: word => !word.includes('E') && word.length >= MIN_HIT_LETTERS,
    missReason: noLetterMiss('E'),
  },
  {
    id: 'ursula', name: 'Ursula', icon: '🐙', tier: 'mid', source: 'The Little Mermaid',
    rule: `NO A · ${MIN_HIT_LETTERS}+ LETTERS`, description: `No A in your words, and at least ${MIN_HIT_LETTERS} letters.`,
    taunt: 'Poor unfortunate A’s. They belong to me now. And do speak up, dear: no tiny words.',
    ...noLetters('A'),
    check: word => !word.includes('A') && word.length >= MIN_HIT_LETTERS,
    missReason: noLetterMiss('A'),
  },
  {
    id: 'motherBrain', name: 'Mother Brain', icon: '🧪', tier: 'mid', source: 'Metroid',
    rule: '2+ VOWELS', description: 'Every word needs at least 2 vowels (A, E, I, O, U).',
    taunt: 'Feed me vowels, bounty hunter.',
    check: word => vowelCount(word) >= 2,
  },
  {
    id: 'lordBusiness', name: 'Lord Business', icon: '👔', tier: 'mid', source: 'The LEGO Movie',
    rule: 'USE YOUR RAREST TILE', description: 'Every word must use your highest-value tile (it glows). If all your tiles are worth the same, any word counts.',
    taunt: 'Everything is NOT awesome until you spend that tile.',
    check: (word, tiles) => {
      if (allTied(tiles)) return true;
      const top = rarestPoints(tiles);
      return tiles.some(t => tileValue(t) === top && word.includes(t.letter));
    },
    tileHint: (tile, tiles) => (!allTied(tiles) && tileValue(tile) === rarestPoints(tiles) ? 'glow' : null),
  },
  // --- Late ---
  {
    id: 'skeletor', name: 'Skeletor', icon: '💀', tier: 'late', source: 'He-Man',
    rule: 'EXACTLY 1 VOWEL', description: 'Bare-bones words: exactly 1 vowel (A, E, I, O, U).',
    taunt: 'Nyeh! Strip those words to the bone!',
    check: word => vowelCount(word) === 1,
  },
  {
    id: 'jafar', name: 'Jafar', icon: '🧞', tier: 'late', source: 'Aladdin',
    hitsToWin: HARD_RULE_HITS,
    rule: 'START WITH A VOWEL', description: 'Every word must start with a vowel (A, E, I, O, U).',
    taunt: 'You will bow to the vowel!',
    check: word => VOWELS.has(word[0]),
  },
  {
    id: 'noidAndUrsula', name: 'The Noid & Ursula', icon: '🎭', tier: 'late', source: 'A villain team-up',
    rule: 'NO E OR A', description: 'No E and no A in your words.',
    taunt: 'Avoid the E! And the A’s are ours, sweetie.',
    ...noLetters('E', 'A'),
  },
  {
    id: 'bigBoss', name: 'Big Boss', icon: '🎖️', tier: 'late', source: 'Metal Gear',
    hitsToWin: HARD_RULE_HITS,
    rule: '5+ LETTERS', description: 'Every word needs at least 5 letters.',
    taunt: 'Kept you waiting, huh? Go long or go home.',
    check: word => word.length >= 5,
  },

  // --- v7.15 roster: letter, shape, score and chain rules ---
  {
    id: 'oogieBoogie', name: 'Oogie Boogie', icon: '🎃', tier: 'early', source: 'The Nightmare Before Christmas',
    rule: 'NO O', description: 'No O in your words.',
    taunt: "Well, well, well, what have we here? Every O belongs to the Boogie Man now!",
    ...noLetters('O'),
  },
  {
    id: 'gargamel', name: 'Gargamel', icon: '🧙', tier: 'early', source: 'The Smurfs',
    rule: 'NO T OR N', description: 'No T and no N in your words.',
    taunt: "I'll get those Smurfs if it's the last thing I do... and every T and N with them!",
    ...noLetters('T', 'N'),
  },
  {
    id: 'kingHippo', name: 'King Hippo', icon: '🥊', tier: 'early', source: 'Punch-Out!!',
    rule: 'SCORE 8+', description: 'Every word must score 8 or more points.',
    taunt: "Light jabs won't do. Hit me with 8 points or more!",
    check: (word, tiles, ctx) => ctx.score >= 8,
  },
  {
    id: 'doctorDoom', name: 'Doctor Doom', icon: '🟢', tier: 'mid', source: 'Fantastic Four',
    rule: 'EXACTLY 4 LETTERS', description: 'Every word must be exactly 4 letters, like DOOM.',
    taunt: 'Doom speaks in four letters. So will you.',
    check: word => word.length === 4,
  },
  {
    id: 'hades', name: 'Hades', icon: '🔥', tier: 'early', source: 'Hercules',
    rule: 'USE A 3+ POINT TILE', description: 'Every word must use a tile worth 3 or more points.',
    taunt: "Name's Hades, Lord of the Dead. Bring me your heavy hitters, babe.",
    check: (word, tiles) => tiles.some(t => tileValue(t) >= 3 && word.includes(t.letter)),
    tileHint: tile => (tileValue(tile) >= 3 ? 'glow' : null),
  },
  {
    id: 'cruella', name: 'Cruella de Vil', icon: '🐾', tier: 'mid', source: '101 Dalmatians',
    hitsToWin: HARD_RULE_HITS,
    rule: 'END IN A VOWEL', description: 'Every word must end with a vowel (A, E, I, O, U), like CRUELLA.',
    taunt: 'Darling, every word must end in a vowel. Ninety-nine puppies is simply not enough.',
    check: word => VOWELS.has(word[word.length - 1]),
  },
  {
    id: 'sephiroth', name: 'Sephiroth', icon: '🗡️', tier: 'mid', source: 'Final Fantasy VII',
    rule: 'SCORE 10+', description: 'Every word must score 10 or more points.',
    taunt: 'Ten points or nothing. Kneel before the One-Winged Angel.',
    check: (word, tiles, ctx) => ctx.score >= 10,
  },
  {
    id: 'magneto', name: 'Magneto', icon: '🧲', tier: 'mid', source: 'X-Men',
    rule: `NO LAST-WORD LETTERS · ${MIN_HIT_LETTERS}+ LETTERS`, description: `A word can’t share any letter with your last word, and needs at least ${MIN_HIT_LETTERS} letters. Like poles repel. Tip: a long word bans a lot of letters next time; short words with uncommon letters keep your next hand open.`,
    taunt: 'Like poles repel, my friend. Share nothing with your last word, and make it count.',
    check: (word, tiles, ctx) => word.length >= MIN_HIT_LETTERS && ![...word].some(l => ctx.last.includes(l)),
    tileHint: (tile, tiles, ctx) => ([...tile.letter].some(l => ctx.last.includes(l)) ? 'dim' : null),
    missReason: (word, tiles, ctx) => word.length < MIN_HIT_LETTERS ? tooShort(word) : `shared ${usedLetters(word, ctx.last)} with ${ctx.last}`,
  },
  {
    id: 'ivanDrago', name: 'Ivan Drago', icon: '🏋️', tier: 'late', source: 'Rocky IV',
    // v7.54.2: score higher OR go longer (it was 1 win in 12 on score alone, needing 4 hits).
    hitsToWin: 5,
    rule: 'BEAT YOUR LAST: SCORE OR LENGTH', description: 'Every word must beat your last word: score more points than it, or have more letters than it.',
    taunt: 'I must break you. Every word must hit harder than the last.',
    check: (word, tiles, ctx) => ctx.score > ctx.lastScore || word.length > ctx.last.length,
    missReason: (word, tiles, ctx) => `${ctx.score} points (needed over ${ctx.lastScore}) and ${word.length} letters (needed over ${ctx.last.length})`,
  },
  {
    id: 'predator', name: 'The Predator', icon: '🎯', tier: 'late', source: 'Predator',
    rule: 'SCORE 12+', description: 'Every word must score 12 or more points.',
    taunt: 'It only hunts the strong. Every word needs 12 points or more.',
    check: (word, tiles, ctx) => ctx.score >= 12,
  },
  {
    id: 'gru', name: 'Gru', icon: '🍌', tier: 'late', source: 'Despicable Me',
    rule: 'EXACTLY 3 LETTERS', description: 'Shrink ray! Every word must be exactly 3 letters, like GRU.',
    taunt: 'Shrink ray, activate! Every word, exactly 3 letters. Light bulb!',
    check: word => word.length === 3,
  },
  {
    id: 'zurg', name: 'Emperor Zurg', icon: '🤖', tier: 'late', source: 'Toy Story 2',
    rule: 'ALTERNATE VOWELS', description: 'Letters must alternate vowel, consonant, vowel… (like TOMATO or LEMON).',
    taunt: 'Surrender, Space Ranger! Vowel, consonant, vowel... resistance is futile.',
    check: word => [...word].every((l, i) => i === 0 || VOWELS.has(l) !== VOWELS.has(word[i - 1])),
  },
  // --- v8.8.0 (the owner's picks): two new rules, simulated on 2,400 hands (Cruella's rule fits 87% of hands) ---
  {
    // A hand can follow it 84% of the time, so it needs fewer hits like Cruella and Jafar.
    id: 'farquaad', name: 'Lord Farquaad', icon: '🏰', tier: 'mid', source: 'Shrek',
    hitsToWin: 5,
    rule: `${MIN_HIT_LETTERS}+ LETTERS · ${FARQUAAD_MAX} PTS MAX`,
    description: `Every word needs ${MIN_HIT_LETTERS} or more letters worth ${FARQUAAD_MAX} points or less in all (the small numbers on the tiles). TONE (4) works, ZONE (13) doesn't. Tiles worth 4 or more are too big to fit, so they're dimmed.`,
    taunt: 'Some of you may die. Small words only, and that is a sacrifice I am willing to make.',
    check: word => word.length >= MIN_HIT_LETTERS && letterPoints(word) <= FARQUAAD_MAX,
    // A 4+ point tile plus three 1-point tiles is already 7, so it can never be in a hit.
    tileHint: tile => (tileValue(tile) >= FARQUAAD_MAX - MIN_HIT_LETTERS + 2 ? 'dim' : null),
    missReason: word => word.length < MIN_HIT_LETTERS ? tooShort(word) : `too big: worth ${letterPoints(word)} points, needs ${FARQUAAD_MAX} or less`,
  },
  {
    id: 'twoFace', name: 'Two-Face', icon: '🪙', tier: 'late', source: 'Batman',
    hitsToWin: HARD_RULE_HITS,
    rule: 'ONE HALF: A-M OR N-Z',
    description: 'Every letter in a word must come from one half of the alphabet: all A to M, or all N to Z. BADGE works, TORN works, LEMON doesn\'t.',
    taunt: 'Heads, A to M. Tails, N to Z. Pick a side and stick to it.',
    check: word => [...word].every(l => l <= 'M') || [...word].every(l => l >= 'N'),
    missReason: word => {
      const low = [...new Set([...word].filter(l => l <= 'M'))].join(', '), high = [...new Set([...word].filter(l => l >= 'N'))].join(', ');
      return `mixed halves: ${low} (A-M) and ${high} (N-Z)`;
    },
  },
];

export const bossById = (id: string | null | undefined): Boss | undefined => BOSSES.find(b => b.id === id);

/** Which pool a boss level draws from: the first boss is early, the next two mid, then late. */
export const bossTierFor = (bossNumber: number): BossTier =>
  bossNumber <= 1 ? 'early' : bossNumber <= 3 ? 'mid' : 'late';

/** Picks a boss for the nth boss level, preferring ones not faced yet this run. */
export const pickBoss = (bossNumber: number, faced: string[] = [], rand: () => number = Math.random): Boss => {
  const pool = BOSSES.filter(b => b.tier === bossTierFor(bossNumber));
  const fresh = pool.filter(b => !faced.includes(b.id));
  const choices = fresh.length ? fresh : pool;
  return choices[Math.floor(rand() * choices.length) % choices.length];
};
