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
  /** Which sticker sheet it's on (v7.111): 1 Freshman Year (the first 20), 2 Sophomore Year. */
  year?: FlairYear;
}

export type FlairYear = 1 | 2;
export const FLAIR_YEARS: { year: FlairYear; name: string; short: string }[] = [
  { year: 1, name: 'Freshman Year', short: 'FRESHMAN' },
  { year: 2, name: 'Sophomore Year', short: 'SOPHOMORE' },
];
export const yearOf = (f: Flair): FlairYear => f.year ?? 1;

export const FLAIR_SCORE = { money: 10_000, baller: 30_000, club: GATES.bigOne.score } as const;
export const FLAIR_LEVEL = { meltdown: 11, endgame: 18, attendance: 7 } as const;
export const FLAIR_COUNTS = { tripleThreat: 3, deadeye: 5, powerWords: 2, platinumLength: 4, eightLetters: 8 } as const;
/** v7.111.0, Sophomore Year. */
export const FLAIR_TWO = {
  charms: 5, sevenLetters: 7, marathonWords: 150, secrets: 3, gems: 3, gemLetters: 6, diamondLength: 5, upgrades: 3,
  genreStars: 3, collectorTiles: 4, richie: 100_000, noShuffleLevel: 7, rareLetters: ['J', 'Q', 'X', 'Z'] as const,
} as const;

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

  // ===== Sophomore Year (v7.111.0) =====
  // --- Easy: vinyl ---
  { id: 'homeroom', year: 2, tier: 'easy', name: 'Homeroom', short: 'DAILY', icon: '🏫', shape: 'square', colors: ['#cdeccf', '#4f9a5a'], band: '#173f22',
    ref: 'Every school morning, ever', rule: 'Finish a Daily Challenge run (practice runs count).', why: 'You finished a Daily Challenge. Present!', rate: 15 },
  { id: 'fullHouse', year: 2, tier: 'easy', name: 'Full House', short: '5 CHARMS', icon: '🏠', shape: 'hex', colors: ['#ffd1a8', '#e0743a'], band: '#4a1f08',
    ref: 'Full House, 1987', rule: `Hold ${FLAIR_TWO.charms} charms at once.`, why: `You held ${FLAIR_TWO.charms} charms at the same time. Every slot full.`, rate: 47 },
  { id: 'lateFee', year: 2, tier: 'easy', name: 'Late Fee', short: 'CHECKED OUT', icon: '📼', shape: 'ticket', colors: ['#ffe08a', '#2f4fa3'], band: '#14204a',
    ref: 'Every video store, ever', rule: 'Check out a tape at the Video Store.', why: 'You checked out a tape at the Video Store. Be kind.', rate: 20, est: true },
  { id: 'magnificentSeven', year: 2, tier: 'easy', name: 'The Magnificent Seven', short: '7 LETTERS', icon: '🤠', shape: 'shield', colors: ['#f2d3a0', '#a8642a'], band: '#3e2008',
    ref: 'The Magnificent Seven, 1960', rule: `Play a word of ${FLAIR_TWO.sevenLetters} or more letters.`, why: `You played a word of ${FLAIR_TWO.sevenLetters} letters or more.`, rate: 35, est: true },
  { id: 'scratchSniff', year: 2, tier: 'easy', name: "Scratch 'n' Sniff", short: 'SCRATCHED', icon: '🍓', shape: 'circle', colors: ['#ffc2d6', '#e0457a'], band: '#4a0b22',
    ref: "'80s scratch-and-sniff stickers", rule: 'Win a prize on a scratch-off ticket.', why: 'You scratched a ticket and walked away with a prize.', rate: 30, est: true },
  // --- Mid: glossy ---
  { id: 'marathonMan', year: 2, tier: 'mid', name: 'Marathon Man', short: '150 WORDS', icon: '🏃', shape: 'burst', colors: ['#b8ecff', '#2d86c4'], band: '#0b2c47',
    ref: 'Marathon Man, 1976', rule: `Play ${FLAIR_TWO.marathonWords} words in one run.`, why: `You played ${FLAIR_TWO.marathonWords} words in one run. Long-distance champ.`, rate: 29 },
  { id: 'readyPlayer', year: 2, tier: 'mid', name: 'Ready Player One', short: '3 SECRETS', icon: '🥚', shape: 'hex', colors: ['#d8f7ff', '#7a5cff'], band: '#22125a',
    ref: 'Ready Player One, 2018', rule: `Find ${FLAIR_TWO.secrets} secret bonus words in one run.`, why: `You found ${FLAIR_TWO.secrets} secret bonus words in one run. Easter egg hunter.`, rate: 8, est: true },
  { id: 'empireBack', year: 2, tier: 'mid', name: 'The Empire Strikes Back', short: 'REMATCH', icon: '🌌', shape: 'shield', colors: ['#c3c9ff', '#3a3f8f'], band: '#10123a',
    ref: 'The Empire Strikes Back, 1980', rule: 'Beat a boss in a Grudge Match.', why: 'A boss got away once. Not twice.', rate: 8, est: true },
  { id: 'romancingStone', year: 2, tier: 'mid', name: 'Romancing the Stone', short: '3 GEMS', icon: '🪨', shape: 'diamond', colors: ['#c8fff0', '#2aa88a'], band: '#0b3a2e',
    ref: 'Romancing the Stone, 1984', rule: `Earn ${FLAIR_TWO.gems} Gem Tiles in one run (words of ${FLAIR_TWO.gemLetters}+ letters).`, why: `You earned ${FLAIR_TWO.gems} Gem Tiles in one run.`, rate: 4.2 },
  { id: 'diamondsForever', year: 2, tier: 'mid', name: 'Diamonds Are Forever', short: 'DIAMOND', icon: '💠', shape: 'circle', colors: ['#f2fbff', '#7fc8ef'], band: '#0f3550',
    ref: 'Diamonds Are Forever, 1971', rule: `Take a ${FLAIR_TWO.diamondLength}-letter word Diamond: play it ${FLAIR_TWO.diamondLength} times in one run.`, why: `You played one ${FLAIR_TWO.diamondLength}-letter word ${FLAIR_TWO.diamondLength} times in a run. It went Diamond.`, rate: 6, est: true },
  { id: 'trickedOut', year: 2, tier: 'mid', name: 'Tricked Out', short: '3 UPGRADES', icon: '🔧', shape: 'square', colors: ['#ffe9a8', '#d9a020'], band: '#3e2a05',
    ref: "2000s car-show slang", rule: `Upgrade ${FLAIR_TWO.upgrades} charms in one run.`, why: `You upgraded ${FLAIR_TWO.upgrades} charms in one run. Fully loaded.`, rate: 9.4 },
  { id: 'imIn', year: 2, tier: 'mid', name: "I'm In", short: 'HACKED', icon: '🔐', shape: 'ticket', colors: ['#b6ffb0', '#1f7a3a'], band: '#062612',
    ref: 'Hackers, 1995', rule: 'Open the Password Gate without the hint.', why: 'You cracked the Password Gate with no hint.', rate: 12, est: true },
  { id: 'winnersCircle', year: 2, tier: 'mid', name: "Winner's Circle", short: 'PYRAMID', icon: '🔺', shape: 'burst', colors: ['#ffe0a3', '#d0533a'], band: '#3e1208',
    ref: 'The $25,000 Pyramid', rule: "Solve all three clues in the Winner's Circle.", why: "You solved all three clues in the Winner's Circle.", rate: 4.2 },
  { id: 'boxOffice', year: 2, tier: 'mid', name: 'Box Office Smash', short: 'GENRE ★3', icon: '🎬', shape: 'ticket', colors: ['#ffd36b', '#c2372b'], band: '#2b0a06',
    ref: 'Opening weekend', rule: `Get any genre to ★${FLAIR_TWO.genreStars} in one run.`, why: `You got a genre to ★${FLAIR_TWO.genreStars}. Held over for another week.`, rate: 10, est: true },
  { id: 'mintCondition', year: 2, tier: 'mid', name: 'Mint Condition', short: '4 RARE TILES', icon: '🏷️', shape: 'diamond', colors: ['#e9f0f5', '#9aaabb'], band: '#2a3540',
    ref: "Every collector's dream", rule: `Hold ${FLAIR_TWO.collectorTiles} Collector's Tiles at once.`, why: `You held ${FLAIR_TWO.collectorTiles} Collector's Tiles at the same time.`, rate: 3, est: true },
  // --- Hard: holo foil ---
  { id: 'richieRich', year: 2, tier: 'hard', name: 'Richie Rich', short: '100K', icon: '🤑', shape: 'circle', colors: ['#d9ffb0', '#4f9a2a'], band: '#163a08',
    ref: 'Richie Rich, 1994', rule: `Score ${FLAIR_TWO.richie.toLocaleString()} points in one run.`, clue: 'Six figures. The butler is impressed.', why: `You scored ${FLAIR_TWO.richie.toLocaleString()} points in one run.`, rate: 2.9 },
  { id: 'topRung', year: 2, tier: 'hard', name: 'Top Rung', short: 'LADDER', icon: '🪜', shape: 'shield', colors: ['#ffe6c2', '#a8642a'], band: '#2e1805',
    ref: 'The Word Ladder', rule: 'Climb the Word Ladder all the way to the top.', clue: "Don't look down. Don't stop climbing.", why: 'You climbed the Word Ladder all the way to the top.', rate: 0.3, est: true },
  { id: 'bigKahuna', year: 2, tier: 'hard', name: 'The Big Kahuna', short: 'BIG ONE', icon: '🍔', shape: 'burst', colors: ['#ffe2a8', '#e07a2a'], band: '#3a1a05',
    ref: 'Pulp Fiction, 1994', rule: 'Find the hidden 8-letter word at the 70,000 gate.', clue: 'Seventy grand gets you in. Eight letters gets you this.', why: 'You found the hidden 8-letter word at the 70,000 gate.', rate: 1 },
  { id: 'coolHand', year: 2, tier: 'hard', name: 'Cool Hand Luke', short: 'NO SHUFFLE', icon: '🃏', shape: 'square', colors: ['#e6eef5', '#4a6a8a'], band: '#12233a',
    ref: 'Cool Hand Luke, 1967', rule: `Reach level ${FLAIR_TWO.noShuffleLevel} without shuffling once.`, clue: "Play what you're dealt, all the way to Overdrive.", why: `You reached level ${FLAIR_TWO.noShuffleLevel} without a single shuffle.`, rate: 2, est: true },
  { id: 'xanadu', year: 2, tier: 'hard', name: 'Xanadu', short: 'J·Q·X·Z', icon: '✨', shape: 'hex', colors: ['#ffd9f5', '#9a3fc4'], band: '#2a0a3e',
    ref: 'Xanadu, 1980', rule: 'Play a J, a Q, an X and a Z in one run.', clue: 'The four rarest letters, one run.', why: 'You played a J, a Q, an X and a Z in one run.', rate: 3, est: true },
];

/** The flair on one sticker sheet, in door order. */
export const flairForYear = (year: FlairYear): Flair[] => FLAIR.filter(f => yearOf(f) === year);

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
