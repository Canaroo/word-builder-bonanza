// Flair and Boss Bling (v7.110.0): what each player has earned for their locker. Flair is checked once,
// at the end of a run (`settleRun`), and anything new waits in `pending` until the locker reveal shows it.
// Boss Bling is earned the moment a boss is beaten (Boss Badges before v7.110); the details for the back
// of the button are kept here. Everything is per player (playerKey).
import { storage, STORAGE_KEYS } from './storage';
import { playerKey, currentPlayer } from './players';
import { FLAIR, FLAIR_COUNTS, FLAIR_LEVEL, FLAIR_SCORE, FLAIR_TWO, LEGACY_BADGES, flairById } from '../data/flair';
import { MINI_GAMES } from '../data/miniGames';
import { GATES } from '../config/gameplay';
import { completedSets } from '../data/charmSets';
import { levelFor } from './rules';

export interface BlingWin {
  id: string;
  level: number;
  hits: number;
  need: number;
  /** Beaten in a Grudge Match. */
  grudge?: boolean;
}

export interface BlingFacts extends Omit<BlingWin, 'id'> {
  /** When it was pinned (ms). Missing on Boss Badges earned before v7.110. */
  at?: number;
}

interface FlairStore {
  /** Flair id → when it was earned (ms). */
  earned: Record<string, number>;
  /** Flair earned but not yet shown in a locker reveal, in the order earned. */
  pending: string[];
  /** Boss id → how it was won (the first time). */
  bling: Record<string, BlingFacts>;
  /** Flair already proven by older saves has been awarded (true: v7.110; 2: the Sophomore Year check too). */
  migrated?: boolean | number;
}

const empty = (): FlairStore => ({ earned: {}, pending: [], bling: {} });

export const getFlairStore = (): FlairStore => {
  const s = storage.getJSON<Partial<FlairStore> | null>(playerKey(STORAGE_KEYS.flair), null);
  if (!s || typeof s !== 'object') return empty();
  const earned: Record<string, number> = {};
  for (const [id, at] of Object.entries(s.earned ?? {})) if (flairById(id)) earned[id] = Number(at) || 0;
  return {
    earned,
    pending: (Array.isArray(s.pending) ? s.pending : []).filter(id => earned[id] !== undefined),
    bling: s.bling && typeof s.bling === 'object' ? s.bling : {},
    migrated: s.migrated === true ? 1 : typeof s.migrated === 'number' ? s.migrated : 0,
  };
};
const save = (s: FlairStore) => storage.setJSON(playerKey(STORAGE_KEYS.flair), s);

/** The current player's flair ids, in the order of `FLAIR`. */
export const earnedFlair = (s: FlairStore = getFlairStore()): string[] => FLAIR.filter(f => s.earned[f.id] !== undefined).map(f => f.id);
export const hasFlair = (id: string) => getFlairStore().earned[id] !== undefined;
export const blingFacts = (id: string): BlingFacts | undefined => getFlairStore().bling[id];

/** Beating a boss: keeps the details for the back of its button (the first win only). */
export const recordBlingWin = (win: BlingWin, now = Date.now()) => {
  const s = getFlairStore();
  if (s.bling[win.id]) return;
  const { id, ...facts } = win;
  s.bling[id] = { ...facts, at: now };
  save(s);
};

/** The run as flair needs it: the parts of the game state it reads. */
export interface FlairRun {
  score: number;
  log: { type: string; status?: string; word?: string; name?: string; scoreChange?: number; bonuses?: { name: string }[] }[];
  foundEasterEggs?: unknown[];
  bossesBeaten?: number;
  hitsClaimed?: number[];
  quackDone?: boolean;
  blueSteelDone?: boolean;
  powerWordLevels?: Record<string, number>;
  /** v7.110.0: the level the first strike landed on (undefined if none did). */
  firstStrikeLevel?: number;
  /** v7.110.0: a full charm trio was held at some point. */
  fullTrioHeld?: boolean;
  activeCharms?: { id: string }[];
  // v7.111.0 (Sophomore Year):
  daily?: unknown;
  charmUpgrades?: unknown[];
  genreStars?: Record<string, number>;
  /** The most charms held at once. */
  maxCharmsHeld?: number;
  /** The most Collector's Tiles held at once. */
  maxCollectorTiles?: number;
  /** The level the first shuffle happened on (a correct STUCK? call doesn't count). */
  firstShuffleLevel?: number;
  blingWon?: { grudge?: boolean }[];
}

/** The payout of the gate mini-game with this name, from the log (0 if it wasn't played). */
const gatePaid = (run: FlairRun, name: string) =>
  Math.max(0, ...run.log.filter(e => e.type === 'event' && e.name === name).map(e => e.scoreChange ?? 0));

/** Which flair this run proves (pure). `dailyWins` is the player's Daily Challenge wins so far. */
export const flairForRun = (run: FlairRun, dailyWins = 0): string[] => {
  const words = run.log.filter(e => e.type === 'word' && e.status === 'valid');
  const level = levelFor(words.length);
  const has = (e: (typeof words)[number], name: string) => (e.bonuses ?? []).some(b => b.name.startsWith(name));
  const trio = !!run.fullTrioHeld || completedSets((run.activeCharms ?? []).map(c => c.id)).some(set => set.members.length >= 3);
  const won: Record<string, boolean> = {
    hallPass: true,
    showMoney: run.score >= FLAIR_SCORE.money,
    goldenChild: words.some(e => has(e, '🌟 Golden')),
    firstBlood: (run.bossesBeaten ?? 0) >= 1,
    xMarks: (run.foundEasterEggs ?? []).length > 0,
    baller: run.score >= FLAIR_SCORE.baller,
    meltdown: level >= FLAIR_LEVEL.meltdown,
    tripleThreat: (run.bossesBeaten ?? 0) >= FLAIR_COUNTS.tripleThreat,
    deadeye: words.filter(e => has(e, '🎯 Skill Shot')).length >= FLAIR_COUNTS.deadeye,
    platinum: (run.hitsClaimed ?? []).includes(FLAIR_COUNTS.platinumLength),
    threeAmigos: trio,
    unlimited: Object.keys(run.powerWordLevels ?? {}).length >= FLAIR_COUNTS.powerWords,
    quackPack: !!run.quackDone,
    blueSteel: !!run.blueSteelDone,
    finalAnswer: run.log.some(e => e.type === 'event' && e.name === 'Final Jeopardy' && (e.scoreChange ?? 0) > 0),
    seventyK: run.score >= FLAIR_SCORE.club,
    endgame: level >= FLAIR_LEVEL.endgame,
    eightEnough: words.some(e => (e.word ?? '').length >= FLAIR_COUNTS.eightLetters),
    perfectAttendance: level >= FLAIR_LEVEL.attendance && (run.firstStrikeLevel === undefined || run.firstStrikeLevel >= FLAIR_LEVEL.attendance),
    valedictorian: dailyWins > 0,
    // Sophomore Year (v7.111.0)
    homeroom: !!run.daily,
    fullHouse: Math.max(run.maxCharmsHeld ?? 0, (run.activeCharms ?? []).length) >= FLAIR_TWO.charms,
    lateFee: run.log.some(e => e.type === 'event' && e.name === 'Video Store' && /^Checked out /.test((e as { description?: string }).description ?? '')),
    magnificentSeven: words.some(e => (e.word ?? '').length >= FLAIR_TWO.sevenLetters),
    scratchSniff: run.log.some(e => e.type === 'event' && e.name === 'Scratch-Off Ticket' && !/skull/i.test((e as { description?: string }).description ?? '')),
    marathonMan: words.length >= FLAIR_TWO.marathonWords,
    readyPlayer: (run.foundEasterEggs ?? []).length >= FLAIR_TWO.secrets,
    empireBack: (run.blingWon ?? []).some(b => b.grudge),
    romancingStone: words.filter(e => (e.word ?? '').length >= FLAIR_TWO.gemLetters).length >= FLAIR_TWO.gems,
    diamondsForever: (run.hitsClaimed ?? []).includes(FLAIR_TWO.diamondLength),
    trickedOut: (run.charmUpgrades ?? []).length >= FLAIR_TWO.upgrades,
    imIn: gatePaid(run, MINI_GAMES.password.name) >= GATES.password.solve,
    winnersCircle: gatePaid(run, MINI_GAMES.winners.name) >= GATES.winners.rungs.reduce((a, b) => a + b, 0) + GATES.winners.sweep,
    boxOffice: Math.max(0, ...Object.values(run.genreStars ?? {})) >= FLAIR_TWO.genreStars,
    mintCondition: (run.maxCollectorTiles ?? 0) >= FLAIR_TWO.collectorTiles,
    richieRich: run.score >= FLAIR_TWO.richie,
    topRung: gatePaid(run, MINI_GAMES.ladder.name) >= GATES.ladder.pots[GATES.ladder.pots.length - 1],
    bigKahuna: gatePaid(run, MINI_GAMES.bigOne.name) >= GATES.bigOne.prizes[8],
    coolHand: level >= FLAIR_TWO.noShuffleLevel && (run.firstShuffleLevel === undefined || run.firstShuffleLevel >= FLAIR_TWO.noShuffleLevel),
    xanadu: FLAIR_TWO.rareLetters.every(l => words.some(e => (e.word ?? '').toUpperCase().includes(l))),
  };
  return FLAIR.filter(f => won[f.id]).map(f => f.id);
};

/** Adds flair to the player's locker; new ones join the reveal queue. Returns the new ids. */
export const awardFlair = (ids: readonly string[], now = Date.now()): string[] => {
  const s = getFlairStore();
  const fresh = ids.filter(id => flairById(id) && s.earned[id] === undefined);
  if (!fresh.length) return [];
  for (const id of fresh) s.earned[id] = now;
  s.pending = [...s.pending, ...fresh];
  save(s);
  return fresh;
};

/** The flair waiting for a reveal (it stays queued until `markRevealed`). */
export const pendingFlair = (): string[] => getFlairStore().pending;
export const markRevealed = (ids: readonly string[]) => {
  const s = getFlairStore();
  s.pending = s.pending.filter(id => !ids.includes(id));
  save(s);
};

/** End of a run: awards what it proved and returns everything waiting for the locker reveal. */
export const settleRun = (run: FlairRun, dailyWins = 0, now = Date.now()): string[] => {
  awardFlair(flairForRun(run, dailyWins), now);
  return pendingFlair();
};

/**
 * Once per player (v7.112.0, the owner's rule): flair is new, so everyone starts from zero. The only flair
 * carried over are the three run badges from before flair (70K Club, Quack Pack, Ridiculously Good-Looking).
 * They were device-wide, so each goes to whoever wears it, else the device's first player, and it's revealed
 * at the end of their next run.
 *
 * v7.110-7.111 also awarded flair that older stats proved (a best score, the highest level, Boss Badges...).
 * Step 3 takes all of that back: every flair but the three is cleared once, so it has to be earned in a run.
 * That also clears anything earned in a run during those few hours, since the two can't be told apart.
 */
export const LOCKER_RESET_STEP = 3;
export const migrateFlair = (old: {
  /** Cosmetic ids on the device (the old run badges were device-wide). */
  owned: readonly string[];
  /** The badge this player wears. */
  badge: string | null;
}, now = Date.now()): string[] => {
  const s = getFlairStore();
  if ((Number(s.migrated) || 0) >= LOCKER_RESET_STEP) return [];
  const legacy = new Set(Object.values(LEGACY_BADGES));
  // Start over: keep only the old badges' flair (with their dates); the rest is earned in a run from now on.
  s.earned = Object.fromEntries(Object.entries(s.earned).filter(([id]) => legacy.has(id)));
  s.pending = s.pending.filter(id => legacy.has(id));
  const ids: string[] = [];
  for (const [badge, id] of Object.entries(LEGACY_BADGES)) {
    if (old.owned.includes(badge) && (old.badge === badge || currentPlayer().slot === 0)) ids.push(id);
  }
  s.migrated = LOCKER_RESET_STEP;
  save(s);
  return awardFlair(ids, now);
};
