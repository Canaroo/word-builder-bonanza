// Flair (v7.110.0, the owner's design): 20 stickers earned in play, never bought. They're revealed on the
// player's locker door at the end of a run, kept there for good, and any one can be worn next to the name
// (the badge spot, as `f_<id>`). Easy and mid flair show their rule; hard ones show only a clue until earned.
// Rates are the share of runs that did it in the usage stats (307 runs, Nov 2026); `est` marks estimates.
import { GATES } from '../config/gameplay';

export type FlairTier = 'easy' | 'mid' | 'hard';
export type FlairShape = 'circle' | 'burst' | 'shield' | 'hex' | 'heart' | 'ticket' | 'diamond' | 'square' | 'bolt';

export interface Flair {
  id: string;
  tier: FlairTier;
  name: string;
  /** The few words printed on the sticker's band. */
  short: string;
  icon: string;
  shape: FlairShape;
  /** Sticker fill, top to bottom. */
  colors: [string, string];
  band: string;
  bandInk?: string;
  /** The pop-culture source, shown under the name. */
  ref: string;
  /** How to earn it, in one plain sentence. */
  rule: string;
  /** Hard flair only: what players see before they earn it. */
  clue?: string;
  /** What the reveal says the player did. */
  why: string;
  /** Share of runs that do this (%), for "how rare". */
  rate: number;
  est?: boolean;
}

export const FLAIR_SCORE = { money: 10_000, baller: 30_000, club: GATES.bigOne.score } as const;
export const FLAIR_LEVEL = { meltdown: 11, endgame: 18, attendance: 7 } as const;
export const FLAIR_COUNTS = { tripleThreat: 3, deadeye: 5, powerWords: 2, platinumLength: 4, eightLetters: 8 } as const;

export const FLAIR: Flair[] = [
  // --- Easy: vinyl ---
  { id: 'hallPass', tier: 'easy', name: 'Hall Pass', short: 'HALL PASS', icon: '🎟️', shape: 'ticket', colors: ['#ffd36b', '#f29d38'], band: '#7a2d0c',
    ref: 'Every school hallway, ever', rule: 'Finish your first run.', why: 'You finished a run. Welcome to the halls.', rate: 100 },
  { id: 'showMoney', tier: 'easy', name: 'Show Me the Money', short: '10K', icon: '💵', shape: 'circle', colors: ['#9be38f', '#3f9a4f'], band: '#174a22',
    ref: 'Jerry Maguire, 1996', rule: `Score ${FLAIR_SCORE.money.toLocaleString()} points in one run.`, why: `You scored ${FLAIR_SCORE.money.toLocaleString()} points in one run.`, rate: 51 },
  { id: 'goldenChild', tier: 'easy', name: 'Golden Child', short: 'GOLDEN', icon: '🌟', shape: 'burst', colors: ['#fff09a', '#e3a623'], band: '#6b4206',
    ref: 'The Golden Child, 1986', rule: 'Score a word in a Golden Round.', why: 'You scored a word in a Golden Round.', rate: 29 },
  { id: 'firstBlood', tier: 'easy', name: 'First Blood', short: 'BOSS DOWN', icon: '⚔️', shape: 'shield', colors: ['#ff9a8a', '#c2372b'], band: '#4e0f0b',
    ref: 'First Blood, 1982', rule: 'Beat a boss and win its Boss Bling.', why: 'You beat a boss and pinned its button to your jacket.', rate: 33 },
  { id: 'xMarks', tier: 'easy', name: 'X Marks the Spot', short: 'SECRET!', icon: '🗺️', shape: 'hex', colors: ['#f6deb0', '#c9944a'], band: '#5a3510',
    ref: 'Indiana Jones and the Last Crusade, 1989', rule: 'Find any secret bonus word.', why: 'You found a secret bonus word.', rate: 60, est: true },
  // --- Mid: glossy ---
  { id: 'baller', tier: 'mid', name: 'Baller', short: '30K', icon: '🏀', shape: 'circle', colors: ['#ffb36b', '#d4561e'], band: '#4a1a05',
    ref: "'90s slang for a big shot", rule: `Score ${FLAIR_SCORE.baller.toLocaleString()} points in one run.`, why: `You scored ${FLAIR_SCORE.baller.toLocaleString()} points in one run.`, rate: 22 },
  { id: 'meltdown', tier: 'mid', name: 'Meltdown Survivor', short: 'MELTDOWN', icon: '🔥', shape: 'shield', colors: ['#ff8a5c', '#a01d3d'], band: '#3d0716',
    ref: "Word Nerd's hottest tier", rule: `Reach level ${FLAIR_LEVEL.meltdown} (MELTDOWN) in one run.`, why: `You reached level ${FLAIR_LEVEL.meltdown}, MELTDOWN, and kept spelling.`, rate: 26 },
  { id: 'tripleThreat', tier: 'mid', name: 'Triple Threat', short: '3 BOSSES', icon: '🥊', shape: 'diamond', colors: ['#ff7da8', '#9a1f5a'], band: '#3e0723',
    ref: 'Showbiz: sing, dance and act', rule: `Beat ${FLAIR_COUNTS.tripleThreat} bosses in one run.`, why: `You beat ${FLAIR_COUNTS.tripleThreat} bosses in one run.`, rate: 11 },
  { id: 'deadeye', tier: 'mid', name: 'Deadeye', short: 'DEADEYE', icon: '🎯', shape: 'circle', colors: ['#ffffff', '#d9473b'], band: '#5a0f0a',
    ref: 'Every Old West sharpshooter', rule: `Hit ${FLAIR_COUNTS.deadeye} Skill Shots in one run.`, why: `You hit ${FLAIR_COUNTS.deadeye} Skill Shots in one run.`, rate: 8.5 },
  { id: 'platinum', tier: 'mid', name: 'Multi-Platinum', short: 'PLATINUM', icon: '💿', shape: 'circle', colors: ['#eef3f7', '#8fa3b4'], band: '#26394a',
    ref: 'The record business', rule: `Take a ${FLAIR_COUNTS.platinumLength}-letter word Platinum: play it ${FLAIR_COUNTS.platinumLength} times in one run.`, why: `You played one ${FLAIR_COUNTS.platinumLength}-letter word ${FLAIR_COUNTS.platinumLength} times in a run. It went Platinum.`, rate: 25, est: true },
  { id: 'threeAmigos', tier: 'mid', name: 'Three Amigos', short: 'FULL SET', icon: '🧩', shape: 'hex', colors: ['#c9a6ff', '#6b3fc4'], band: '#2a1257',
    ref: 'Three Amigos!, 1986', rule: 'Hold all 3 charms of a charm set at once.', why: 'You held all 3 charms of a set at the same time.', rate: 5, est: true },
  { id: 'unlimited', tier: 'mid', name: 'Unlimited Power!', short: 'POWER x2', icon: '⚡', shape: 'bolt', colors: ['#b8f0ff', '#2f7fd6'], band: '#0c2b57',
    ref: 'Star Wars: Revenge of the Sith, 2005', rule: `Fire ${FLAIR_COUNTS.powerWords} different power words in one run.`, why: `You fired ${FLAIR_COUNTS.powerWords} different power words in one run.`, rate: 4, est: true },
  { id: 'quackPack', tier: 'mid', name: 'Quack Pack', short: 'QUA x4', icon: '🦆', shape: 'heart', colors: ['#fff2a1', '#e2b327'], band: '#1f5a3a',
    ref: 'The Mighty Ducks, 1992', rule: 'Play QUA 4 times in one run.', why: 'QUA, four times, one run. Ducks fly together!', rate: 4 },
  { id: 'blueSteel', tier: 'mid', name: 'Ridiculously Good-Looking', short: 'BLUE STEEL', icon: '💙', shape: 'diamond', colors: ['#bfe2ff', '#2b6cc4'], band: '#0b2a55',
    ref: 'Zoolander, 2001', rule: 'Play ZOO 4 times in one run.', why: 'ZOO, four times, one run. You struck the pose.', rate: 4 },
  { id: 'finalAnswer', tier: 'mid', name: 'Final Answer', short: 'FINAL', icon: '💡', shape: 'square', colors: ['#9fb8ff', '#2b3f9e'], band: '#e7c34a', bandInk: '#1d1a40',
    ref: 'Who Wants to Be a Millionaire, 1999', rule: 'Win a Final Jeopardy bet with your last word.', why: 'You bet on your last word, and it fit the category.', rate: 30, est: true },
  // --- Hard: holo foil ---
  { id: 'seventyK', tier: 'hard', name: '70K Club', short: '70K CLUB', icon: '💎', shape: 'diamond', colors: ['#e8fbff', '#59b7e0'], band: '#0e2c47',
    ref: 'The velvet rope', rule: `Score ${FLAIR_SCORE.club.toLocaleString()} points in one run.`, clue: 'The bouncer only lets in very big numbers.', why: `You scored ${FLAIR_SCORE.club.toLocaleString()} points in one run. Frame it.`, rate: 5.2 },
  { id: 'endgame', tier: 'hard', name: 'Endgame', short: `LEVEL ${FLAIR_LEVEL.endgame}`, icon: '♾️', shape: 'burst', colors: ['#ffd9a8', '#b34a1f'], band: '#3a0f05',
    ref: 'Avengers: Endgame, 2019', rule: `Reach level ${FLAIR_LEVEL.endgame} in one run.`, clue: 'Keep climbing long after the clock turns mean.', why: `You reached level ${FLAIR_LEVEL.endgame}. Whatever it took.`, rate: 4.2 },
  { id: 'eightEnough', tier: 'hard', name: 'Eight Is Enough', short: 'ALL 8', icon: '🎱', shape: 'circle', colors: ['#4a4a5a', '#111118'], band: '#f3d27a', bandInk: '#2b1d10',
    ref: 'Eight Is Enough, 1977', rule: `Play a word of ${FLAIR_COUNTS.eightLetters} or more letters.`, clue: 'Nobody gets left behind.', why: `You played a word of ${FLAIR_COUNTS.eightLetters} letters or more.`, rate: 3, est: true },
  { id: 'perfectAttendance', tier: 'hard', name: 'Perfect Attendance', short: 'NO STRIKES', icon: '📋', shape: 'square', colors: ['#d9f7d2', '#3f9a5c'], band: '#123d22',
    ref: 'The report card everyone wanted', rule: `Reach level ${FLAIR_LEVEL.attendance} without a single strike.`, clue: 'Get to Overdrive with a spotless record.', why: `You reached level ${FLAIR_LEVEL.attendance} without a single strike.`, rate: 3, est: true },
  { id: 'valedictorian', tier: 'hard', name: 'Valedictorian', short: 'DAILY #1', icon: '🎓', shape: 'shield', colors: ['#ffe8a3', '#c48a1f'], band: '#2b1d10',
    ref: 'Top of the class', rule: 'Win a Daily Challenge: the top score of the day.', clue: 'Same tiles as everyone. Top of the class.', why: 'You had the top score on a Daily Challenge. Top of the class.', rate: 0 },
];

export const FLAIR_TIER_LABEL: Record<FlairTier, string> = { easy: 'EASY · VINYL', mid: 'MID · GLOSSY', hard: 'HARD · HOLO FOIL' };
export const flairById = (id: string | null | undefined): Flair | undefined => (id ? FLAIR.find(f => f.id === id) : undefined);

/** A worn flair goes in the badge spot as `f_<id>`. */
export const FLAIR_BADGE_PREFIX = 'f_';
export const flairBadgeId = (id: string) => `${FLAIR_BADGE_PREFIX}${id}`;
export const flairFromBadge = (badge: string | null | undefined): Flair | undefined =>
  badge && badge.startsWith(FLAIR_BADGE_PREFIX) ? flairById(badge.slice(FLAIR_BADGE_PREFIX.length)) : flairById(LEGACY_BADGES[badge ?? '']);

/** The three run badges from before flair (v7.49-7.57) are flair now. Old posts and profiles still name them. */
export const LEGACY_BADGES: Record<string, string> = { b_seventyKClub: 'seventyK', b_quackPack: 'quackPack', b_blueSteel: 'blueSteel' };

/** Hardest first, for showing a player's best three. */
export const byRarity = (ids: readonly string[]): Flair[] =>
  ids.map(flairById).filter((f): f is Flair => !!f)
    .sort((a, b) => ({ hard: 0, mid: 1, easy: 2 })[a.tier] - ({ hard: 0, mid: 1, easy: 2 })[b.tier] || a.rate - b.rate);

/** The rate line players see. */
export const rateText = (f: Flair): string =>
  f.id === 'valedictorian' ? 'One player a day' : `${f.rate}% of runs${f.est ? ' (est.)' : ''}`;
