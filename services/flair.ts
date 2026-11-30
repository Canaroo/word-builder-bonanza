// Flair and Boss Bling (v7.110.0): what each player has earned for their locker. Flair is checked once,
// at the end of a run (`settleRun`), and anything new waits in `pending` until the locker reveal shows it.
// Boss Bling is earned the moment a boss is beaten (Boss Badges before v7.110); the details for the back
// of the button are kept here. Everything is per player (playerKey).
import { storage, STORAGE_KEYS } from './storage';
import { playerKey, currentPlayer } from './players';
import { FLAIR, FLAIR_COUNTS, FLAIR_LEVEL, FLAIR_SCORE, FLAIR_TWO, FLAIR_THREE, FLAIR_FOUR, LEGACY_BADGES, flairById } from '../data/flair';
import { bossById } from '../data/bosses';
import { BOSS } from '../config/gameplay';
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
  /** v7.112: the fight word it was won on (1-8), for The Untouchables and Buzzer Beater. */
  words?: number;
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
  /** v7.112: Daily Challenge runs finished on one game day (Phil Connors). */
  dailyPlays?: { day: string; n: number };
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
    ...(s.dailyPlays && typeof s.dailyPlays.day === 'string' ? { dailyPlays: { day: s.dailyPlays.day, n: Number(s.dailyPlays.n) || 0 } } : {}),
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
  blingWon?: { id?: string; grudge?: boolean; hits?: number; words?: number }[];
  // v7.112.0 (Junior and Senior Year):
  /** The level each strike landed on, in order. */
  strikeLevels?: number[];
  /** The level the first PowerPlay was used on. */
  firstPowerPlayLevel?: number;
  /** Play time (ms) when each level was first reached. */
  levelMs?: Record<number, number>;
  /** The most complete charm sets held at once. */
  maxCompleteSets?: number;
  /** Every kind of Collector's Tile owned at some point this run. */
  collectorKinds?: string[];
  shatteredCharms?: string[];
  timeLedger?: { goldenRounds?: number };
}

/** Outside the run itself: Daily wins so far, when it ended, and Daily runs finished today. */
export interface FlairContext { dailyWins?: number; now?: number; dailyPlaysToday?: number }

/** The payout of the gate mini-game with this name, from the log (0 if it wasn't played). */
const gatePaid = (run: FlairRun, name: string) =>
  Math.max(0, ...run.log.filter(e => e.type === 'event' && e.name === name).map(e => e.scoreChange ?? 0));

type Word = { word?: string; score?: number; bonuses?: { name: string }[] };
const desc = (e: object) => String((e as { description?: unknown }).description ?? '');
const reachedWithin = (run: FlairRun, level: number, minutes: number) => {
  const ms = run.levelMs?.[level];
  return typeof ms === 'number' && ms <= minutes * 60_000;
};
/** The longest streak of words in a row that pass `ok`. */
const longestRun = (words: Word[], ok: (w: Word) => boolean) => {
  let best = 0, cur = 0;
  for (const w of words) { cur = ok(w) ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
};
const GATE_NAMES = () => [MINI_GAMES.password.name, MINI_GAMES.winners.name, MINI_GAMES.bonusStage.name, MINI_GAMES.ladder.name, MINI_GAMES.bigOne.name];

/** Junior and Senior Year (v7.112.0). */
const juniorSenior = (run: FlairRun, ctx: FlairContext, words: Word[], level: number): Record<string, boolean> => {
  const T = FLAIR_THREE, F = FLAIR_FOUR;
  const has = (e: Word, name: string) => (e.bonuses ?? []).some(b => b.name.startsWith(name));
  const golden = words.filter(e => has(e, '🌟 Golden')).length;
  const events = run.log.filter(e => e.type === 'event');
  const played = (name: string) => events.some(e => e.name === name);
  const paidAt = GATE_NAMES().filter(n => gatePaid(run, n) > 0).length;
  // Video Store: checkouts and walk-outs; a visit is the store entries with no word between them.
  let visitCheckouts = 0, bestVisit = 0, walkOuts = 0;
  for (const e of run.log) {
    if (e.type === 'word') { visitCheckouts = 0; continue; }
    if (e.type !== 'event' || e.name !== 'Video Store') continue;
    if (/^Checked out /.test(desc(e))) bestVisit = Math.max(bestVisit, ++visitCheckouts);
    if (/^Walked out /.test(desc(e))) { walkOuts++; visitCheckouts = 0; }
  }
  const upper = words.map(w => (w.word ?? '').toUpperCase());
  const firstPP = run.firstPowerPlayLevel, firstShuffle = run.firstShuffleLevel, firstStrike = run.firstStrikeLevel;
  const before = (v: number | undefined, lvl: number) => v !== undefined && v < lvl;
  const lastWords = events.find(e => e.name === 'Last Words');
  const lastWord = (/^([A-Za-z]+) as a parting shot/.exec(lastWords ? desc(lastWords) : '') ?? [])[1] ?? '';
  const fj = events.find(e => e.name === 'Final Jeopardy' && (e.scoreChange ?? 0) > 0);
  const fjWord = (/: ([A-Za-z]+) fits/.exec(fj ? desc(fj) : '') ?? [])[1] ?? '';
  const flunkedPassword = played(MINI_GAMES.password.name) && gatePaid(run, MINI_GAMES.password.name) < 500;
  const flunkedWinners = played(MINI_GAMES.winners.name) && gatePaid(run, MINI_GAMES.winners.name) === 0;
  const bling = run.blingWon ?? [];
  const hour = new Date(ctx.now ?? Date.now()).getHours();
  return {
    // Junior Year
    goldfinger: golden >= T.goldenWords,
    hangTen: longestRun(words, w => (w.word ?? '').length >= T.longRunLetters) >= T.longRun,
    tubular: words.some(w => (w.score ?? 0) >= T.bigWord),
    theNatural: level >= T.naturalLevel && !before(firstPP, T.naturalLevel),
    untouchables: bling.some(b => b.words !== undefined && b.hits !== undefined && b.words === b.hits),
    prettyWoman: bestVisit >= T.tapesOneVisit,
    gatekeeper: paidAt >= T.gatesPaid,
    rudy: (run.strikeLevels ?? []).filter(l => l < T.rudyBefore).length >= T.rudyStrikes && level >= T.rudyLevel,
    enterDragon: bling.some(b => bossById(b.id)?.tier === 'late'),
    topOfPops: (run.hitsClaimed ?? []).includes(3) && (run.hitsClaimed ?? []).includes(4),
    roadRunner: reachedWithin(run, T.roadRunnerLevel, T.roadRunnerMinutes),
    rainMan: words.length >= T.rainManWords && new Set(upper).size === upper.length,
    alphabetSoup: new Set(upper.map(w => w[0]).filter(Boolean)).size >= T.alphabetLetters,
    aceHole: lastWord.length >= T.aceLetters,
    glassCase: (run.shatteredCharms ?? []).length >= T.fragileBreaks,
    princeThieves: words.filter(w => has(w, '🎯 Skill Shot')).length >= T.skillShots,
    kingHill: (run.bossesBeaten ?? 0) >= T.bosses,
    maxPower: (run.charmUpgrades ?? []).length >= T.upgrades,
    neverEnding: words.length >= T.words,
    akeelah: new Set(upper.filter(w => w.length >= T.akeelahLetters)).size >= T.akeelahWords,
    // Senior Year
    graveyardShift: hour >= F.graveyardFrom && hour < F.graveyardTo,
    philConnors: (ctx.dailyPlaysToday ?? 0) >= F.dailyPlays,
    big: words.some(w => (w.score ?? 0) >= F.hugeWord),
    midas: golden >= F.goldenWords,
    windowShopper: walkOuts >= F.walkOuts,
    teachersPet: level >= F.teacherLevel && !before(firstStrike, F.teacherLevel),
    epicFail: run.score >= F.epicFailScore && flunkedPassword && flunkedWinners,
    aTeam: (run.maxCompleteSets ?? 0) >= F.sets,
    innerPeace: level >= F.peaceLevel && !before(firstPP, F.peaceLevel) && !before(firstShuffle, F.peaceLevel),
    standDeliver: fjWord.length >= F.standLetters,
    warpSpeed: reachedWithin(run, F.warpLevel, F.warpMinutes),
    completeBox: new Set(run.collectorKinds ?? []).size >= 4,
    tripleFeature: Object.values(run.genreStars ?? {}).filter(n => n >= F.genreStars).length >= F.genres,
    nerdsRevenge: bling.filter(b => b.grudge).length >= F.grudges,
    buzzerBeater: bling.some(b => b.words === BOSS.words),
    doubleOSeven: String(Math.round(run.score)).includes('007'),
    theGauntlet: paidAt >= GATE_NAMES().length,
    greatScott: run.score >= F.greatScott,
    thunderdome: level >= F.thunderdome,
    dynasty: (ctx.dailyWins ?? 0) >= F.dailyWins,
  };
};

/** Which flair this run proves (pure). `dailyWins` is the player's Daily Challenge wins so far. */
export const flairForRun = (run: FlairRun, ctxOrWins: FlairContext | number = {}): string[] => {
  const ctx: FlairContext = typeof ctxOrWins === 'number' ? { dailyWins: ctxOrWins } : ctxOrWins;
  const dailyWins = ctx.dailyWins ?? 0;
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
    ...juniorSenior(run, ctx, words, level),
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
export const settleRun = (run: FlairRun & { daily?: { key?: string } | null }, dailyWins = 0, now = Date.now()): string[] => {
  // Phil Connors (v7.112): count Daily Challenge runs finished on the same game day.
  let dailyPlaysToday = 0;
  const day = run.daily && typeof run.daily === 'object' ? run.daily.key : undefined;
  if (day) {
    const s = getFlairStore();
    s.dailyPlays = s.dailyPlays?.day === day ? { day, n: s.dailyPlays.n + 1 } : { day, n: 1 };
    dailyPlaysToday = s.dailyPlays.n;
    save(s);
  }
  awardFlair(flairForRun(run, { dailyWins, now, dailyPlaysToday }), now);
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
