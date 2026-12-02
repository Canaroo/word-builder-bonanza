// @vitest-environment jsdom
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { FLAIR, flairById, flairFromBadge, byRarity, LEGACY_BADGES, FLAIR_LEVEL, flairForYear, isSecret, yearOpen } from '../../data/flair';
import { MINI_GAMES } from '../../data/miniGames';
import { flairForRun, awardFlair, settleRun, pendingFlair, markRevealed, migrateFlair, earnedFlair, recordBlingWin, blingFacts, type FlairRun } from '../flair';
import { getProfile, equipCosmetic, publicFlair } from '../progression';
import { toEntry } from '../onlineLeaderboard';
import { GAMEPLAY } from '../../config/gameplay';

const words = (n: number, extra: Partial<{ word: string; bonuses: { name: string }[] }> = {}) =>
  Array.from({ length: n }, () => ({ type: 'word', status: 'valid', word: 'CAT', bonuses: [], ...extra }));
const run = (over: Partial<FlairRun> = {}): FlairRun => ({ score: 0, log: words(1), ...over });
const levelWords = (level: number) => (level - 1) * GAMEPLAY.levels.wordsPerLevel;

beforeEach(() => localStorage.clear());
// v8.9.2: Graveyard Shift is earned by finishing between midnight and 4 AM local time, so tests that end a run "now"
// earned it too when the suite ran after midnight. Pin the default clock to midday; tests that need an hour pass `now`.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 15, 12, 0)); });
afterEach(() => { vi.useRealTimers(); });

describe('the 20 flair (v7.110.0)', () => {
  test('four sheets of 20 (Freshman to Senior), each 5 easy, 10 mid, 5 hard; unique ids; every secret one carries a clue', () => {
    expect(FLAIR).toHaveLength(80);
    for (const year of [1, 2, 3, 4] as const) {
      const sheet = flairForYear(year);
      expect(sheet).toHaveLength(20);
      expect(sheet.filter(f => f.tier === 'easy')).toHaveLength(5);
      expect(sheet.filter(f => f.tier === 'mid')).toHaveLength(10);
      expect(sheet.filter(f => f.tier === 'hard')).toHaveLength(5);
    }
    expect(new Set(FLAIR.map(f => f.id)).size).toBe(80);
    expect(new Set(FLAIR.map(f => f.name)).size).toBe(80);
    FLAIR.filter(isSecret).forEach(f => expect(f.clue, f.id).toBeTruthy());
    FLAIR.filter(f => f.tier === 'hard').forEach(f => expect(f.clue).toBeTruthy());
    FLAIR.forEach(f => expect(f.id).toMatch(/^[A-Za-z0-9]{1,24}$/));
  });
  test('the old run badges map to flair, and worn flair reads back', () => {
    expect(Object.values(LEGACY_BADGES).every(id => flairById(id))).toBe(true);
    expect(flairFromBadge('b_quackPack')?.id).toBe('quackPack');
    expect(flairFromBadge('f_baller')?.id).toBe('baller');
    expect(flairFromBadge('b_vhs')).toBeUndefined();
  });
  test('rarest first: hard, then mid, then easy', () => {
    expect(byRarity(['hallPass', 'baller', 'seventyK']).map(f => f.id)).toEqual(['seventyK', 'baller', 'hallPass']);
  });
});

describe('what a run earns', () => {
  test('any finished run earns the Hall Pass; scores pass their lines', () => {
    expect(flairForRun(run())).toEqual(['hallPass']);
    expect(flairForRun(run({ score: 10_000 }))).toContain('showMoney');
    expect(flairForRun(run({ score: 30_000 }))).toEqual(expect.arrayContaining(['showMoney', 'baller']));
    expect(flairForRun(run({ score: 70_000 }))).toContain('seventyK');
    expect(flairForRun(run({ score: 100_000 }))).toContain('richieRich');
  });
  test('levels: Meltdown at 11, Endgame at 18', () => {
    expect(flairForRun(run({ log: words(levelWords(11)) }))).toContain('meltdown');
    expect(flairForRun(run({ log: words(levelWords(11) - 1) }))).not.toContain('meltdown');
    expect(flairForRun(run({ log: words(levelWords(18)) }))).toContain('endgame');
  });
  test('Perfect Attendance: level 7 with no strike before it', () => {
    const log = words(levelWords(FLAIR_LEVEL.attendance));
    expect(flairForRun(run({ log }))).toContain('perfectAttendance');
    expect(flairForRun(run({ log, firstStrikeLevel: 7 }))).toContain('perfectAttendance');
    expect(flairForRun(run({ log, firstStrikeLevel: 3 }))).not.toContain('perfectAttendance');
  });
  test('bosses, Skill Shots, Golden words, secrets, Greatest Hits, power words, QUA and ZOO', () => {
    const ids = flairForRun(run({
      bossesBeaten: 3, hitsClaimed: [3, 4], quackDone: true, blueSteelDone: true, foundEasterEggs: [{}],
      powerWordLevels: { heal: 2, slot: 4 }, fullTrioHeld: true,
      log: [...words(5, { bonuses: [{ name: '🎯 Skill Shot' }] }), ...words(1, { bonuses: [{ name: '🌟 Golden Round' }] }), ...words(1, { word: 'SWEETEST' })],
    }));
    expect(ids).toEqual(expect.arrayContaining(['firstBlood', 'tripleThreat', 'deadeye', 'goldenChild', 'xMarks', 'platinum', 'unlimited', 'quackPack', 'blueSteel', 'threeAmigos', 'eightEnough']));
  });
  test('Final Answer needs a won bet; Valedictorian needs a Daily win', () => {
    const won = run({ log: [...words(1), { type: 'event', name: 'Final Jeopardy', scoreChange: 620 }] });
    const lost = run({ log: [...words(1), { type: 'event', name: 'Final Jeopardy', scoreChange: -620 }] });
    expect(flairForRun(won)).toContain('finalAnswer');
    expect(flairForRun(lost)).not.toContain('finalAnswer');
    expect(flairForRun(run(), 1)).toContain('valedictorian');
  });
});

describe('Sophomore Year (v7.111.0)', () => {
  const ev = (name: string, scoreChange = 0, description = '') => ({ type: 'event', name, scoreChange, description });
  test('the easy five', () => {
    const ids = flairForRun(run({
      daily: { key: '2026-11-30' }, maxCharmsHeld: 5,
      log: [...words(1, { word: 'ANTELOPE' }), ev('Video Store', 0, 'Checked out Glass Joe for 8s.'), ev('Scratch-Off Ticket', 250, 'Banked +250 points.')],
    }));
    expect(ids).toEqual(expect.arrayContaining(['homeroom', 'fullHouse', 'lateFee', 'magnificentSeven', 'scratchSniff']));
    expect(flairForRun(run({ log: [...words(1), ev('Scratch-Off Ticket', 0, 'Hit a skull: no prize.')] }))).not.toContain('scratchSniff');
  });
  test('gates: the full payout only', () => {
    const at = (name: string, pts: number) => flairForRun(run({ log: [...words(1), ev(name, pts)] }));
    expect(at(MINI_GAMES.password.name, 1000)).toContain('imIn');
    expect(at(MINI_GAMES.password.name, 500)).not.toContain('imIn');
    expect(at(MINI_GAMES.winners.name, 2000)).toContain('winnersCircle');
    expect(at(MINI_GAMES.winners.name, 1200)).not.toContain('winnersCircle');
    expect(at(MINI_GAMES.ladder.name, 8000)).toContain('topRung');
    expect(at(MINI_GAMES.bigOne.name, 5000)).toContain('bigKahuna');
    expect(at(MINI_GAMES.bigOne.name, 2500)).not.toContain('bigKahuna');
  });
  test('the rest', () => {
    const ids = flairForRun(run({
      foundEasterEggs: [{}, {}, {}], blingWon: [{ grudge: true }], hitsClaimed: [5], charmUpgrades: [1, 2, 3],
      genreStars: { shorts: 3 }, maxCollectorTiles: 4,
      log: [...words(150), ...words(3, { word: 'JINXED' }), ...words(1, { word: 'QUIZ' })],
    }));
    expect(ids).toEqual(expect.arrayContaining(['marathonMan', 'readyPlayer', 'empireBack', 'romancingStone', 'diamondsForever', 'trickedOut', 'boxOffice', 'mintCondition', 'xanadu']));
  });
  test('Cool Hand Luke: level 7 with no shuffle before it (a correct STUCK? call is not tracked as one)', () => {
    const log = words((7 - 1) * GAMEPLAY.levels.wordsPerLevel);
    expect(flairForRun(run({ log }))).toContain('coolHand');
    expect(flairForRun(run({ log, firstShuffleLevel: 2 }))).not.toContain('coolHand');
  });
});

describe('Junior and Senior Year (v7.112.0)', () => {
  const ev = (name: string, scoreChange = 0, description = '') => ({ type: 'event', name, scoreChange, description });
  const w = (word: string, score = 10, bonuses: { name: string }[] = []) => ({ type: 'word', status: 'valid', word, score, bonuses });
  const per = GAMEPLAY.levels.wordsPerLevel;
  test('Junior and Senior open at 10 and 25 flair; every Senior flair keeps its rule secret', () => {
    expect([yearOpen(3, 9), yearOpen(3, 10), yearOpen(4, 24), yearOpen(4, 25)]).toEqual([false, true, false, true]);
    expect(flairForYear(4).every(isSecret)).toBe(true);
    expect(flairForYear(3).filter(isSecret).every(f => f.tier === 'hard')).toBe(true);
  });
  test('Junior: words, streaks and letters', () => {
    const ids = flairForRun(run({ log: [
      ...Array.from({ length: 10 }, (_, i) => w('ABCDE'.slice(0, 5) + 'FGHIJKLMNOPQRSTUVWXYZ'[i])),
      ...words(3, { bonuses: [{ name: '🌟 Golden Round' }] }), w('TUBULAR', 520),
    ] }));
    expect(ids).toEqual(expect.arrayContaining(['hangTen', 'goldfinger', 'tubular']));
    expect(flairForRun(run({ log: words(9, { word: 'APPLE' }) }))).not.toContain('hangTen');
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVW'.split('').slice(0, 20).map((l, i) => w(`${l}AT${i}`.replace(/\d/g, '')));
    expect(flairForRun(run({ log: letters }))).toContain('alphabetSoup');
  });
  test('Rain Man needs 100 words and not one repeat', () => {
    const uniq = Array.from({ length: 100 }, (_, i) => w(`W${i.toString(36)}X`));
    expect(flairForRun(run({ log: uniq }))).toContain('rainMan');
    expect(flairForRun(run({ log: [...uniq.slice(0, 99), w('W0X')] }))).not.toContain('rainMan');
  });
  test('The Natural and Inner Peace: no PowerPlay (and for Peace no shuffle) before the level', () => {
    const lv8 = words(7 * per);
    expect(flairForRun(run({ log: words(5 * per) }))).toContain('theNatural');
    expect(flairForRun(run({ log: words(5 * per), firstPowerPlayLevel: 3 }))).not.toContain('theNatural');
    expect(flairForRun(run({ log: lv8 }))).toContain('innerPeace');
    expect(flairForRun(run({ log: lv8, firstShuffleLevel: 8 }))).toContain('innerPeace');
    expect(flairForRun(run({ log: lv8, firstShuffleLevel: 4 }))).not.toContain('innerPeace');
  });
  test('bosses: no miss, gold rim, the final word, two grudges', () => {
    expect(flairForRun(run({ blingWon: [{ id: 'mojoJojo', hits: 6, words: 6 }] }))).toContain('untouchables');
    expect(flairForRun(run({ blingWon: [{ id: 'mojoJojo', hits: 6, words: 7 }] }))).not.toContain('untouchables');
    expect(flairForRun(run({ blingWon: [{ id: 'skeletor', hits: 6, words: 8 }] }))).toEqual(expect.arrayContaining(['enterDragon', 'buzzerBeater']));
    expect(flairForRun(run({ blingWon: [{ grudge: true }, { grudge: true }] }))).toContain('nerdsRevenge');
  });
  test('Rudy and Teacher\'s Pet read when strikes landed', () => {
    const lv10 = words(9 * per);
    expect(flairForRun(run({ log: lv10, strikeLevels: [1, 3] }))).toContain('rudy');
    expect(flairForRun(run({ log: lv10, strikeLevels: [1, 5] }))).not.toContain('rudy');
    expect(flairForRun(run({ log: lv10 }))).toContain('teachersPet');
    expect(flairForRun(run({ log: lv10, firstStrikeLevel: 9 }))).not.toContain('teachersPet');
  });
  test('speed: level 5 in under 4 minutes, level 10 in under 8', () => {
    expect(flairForRun(run({ levelMs: { 5: 239_000 } }))).toContain('roadRunner');
    expect(flairForRun(run({ levelMs: { 5: 241_000 } }))).not.toContain('roadRunner');
    expect(flairForRun(run({ levelMs: { 10: 470_000 } }))).toContain('warpSpeed');
  });
  test('Video Store: 2 checkouts in one visit, 5 walk-outs', () => {
    const shop = [ev('Video Store', 0, 'Checked out Glass Joe for 8s.'), ev('Video Store', 0, 'Checked out Holo for 6s.')];
    expect(flairForRun(run({ log: [...words(1), ...shop] }))).toContain('prettyWoman');
    expect(flairForRun(run({ log: [shop[0], ...words(1), shop[1]] }))).not.toContain('prettyWoman');
    const walks = Array.from({ length: 5 }, () => [ev('Video Store', 150, 'Walked out with nothing: +150 points.'), ...words(1)]).flat();
    expect(flairForRun(run({ log: walks }))).toContain('windowShopper');
  });
  test('gates: 3 paid, all 5 paid, and flunking two then reaching 30,000', () => {
    const g = (name: string, pts: number) => ev(name, pts);
    const three = [g(MINI_GAMES.password.name, 1000), g(MINI_GAMES.winners.name, 600), g(MINI_GAMES.bonusStage.name, 3000)];
    expect(flairForRun(run({ log: [...words(1), ...three] }))).toContain('gatekeeper');
    const five = [...three, g(MINI_GAMES.ladder.name, 500), g(MINI_GAMES.bigOne.name, 1000)];
    expect(flairForRun(run({ log: [...words(1), ...five] }))).toContain('theGauntlet');
    const flunk = [g(MINI_GAMES.password.name, 250), g(MINI_GAMES.winners.name, 0)];
    expect(flairForRun(run({ score: 30_000, log: [...words(1), ...flunk] }))).toContain('epicFail');
    expect(flairForRun(run({ score: 30_000, log: [...words(1), g(MINI_GAMES.password.name, 500), g(MINI_GAMES.winners.name, 0)] }))).not.toContain('epicFail');
  });
  test('last words, Final Jeopardy, charms, genres and tiles', () => {
    const ids = flairForRun(run({
      log: [...words(1), ev('Last Words', 90, 'ANTELOPE as a parting shot, at x3: +90 points.'), ev('Final Jeopardy', 620, 'Bet 620 on 6+ LETTERS: ANTELOPE fits. +620.')],
      shatteredCharms: ['glassJoe', 'majorAward', 'crystalBall'], maxCompleteSets: 2, collectorKinds: ['chrome', 'holo', 'static', 'rewind'],
      genreStars: { shorts: 3, epics: 3, sequels: 3 }, hitsClaimed: [3, 4], charmUpgrades: [1, 2, 3, 4, 5],
    }));
    expect(ids).toEqual(expect.arrayContaining(['aceHole', 'standDeliver', 'glassCase', 'aTeam', 'completeBox', 'tripleFeature', 'topOfPops', 'maxPower']));
  });
  test('score, level and Daily flair', () => {
    expect(flairForRun(run({ score: 12_007 }))).toContain('doubleOSeven');
    expect(flairForRun(run({ score: 12_070 }))).not.toContain('doubleOSeven');
    expect(flairForRun(run({ score: 125_000 }))).toContain('greatScott');
    expect(flairForRun(run({ log: words(21 * per) }))).toContain('thunderdome');
    expect(flairForRun(run(), { dailyWins: 3 })).toContain('dynasty');
    expect(flairForRun(run(), { dailyPlaysToday: 3 })).toContain('philConnors');
  });
  test('Graveyard Shift: midnight to 4 AM, local time', () => {
    expect(flairForRun(run(), { now: new Date(2026, 11, 1, 2, 30).getTime() })).toContain('graveyardShift');
    expect(flairForRun(run(), { now: new Date(2026, 11, 1, 4, 0).getTime() })).not.toContain('graveyardShift');
  });
  test('settling a Daily run counts the day\'s plays (Phil Connors on the 3rd)', () => {
    const daily = { daily: { key: '2026-12-01' } };
    settleRun({ ...run(), ...daily }); settleRun({ ...run(), ...daily });
    expect(earnedFlair()).not.toContain('philConnors');
    settleRun({ ...run(), ...daily });
    expect(earnedFlair()).toContain('philConnors');
  });
});

describe('the locker', () => {
  test('new flair waits for its reveal, once', () => {
    expect(settleRun(run({ score: 10_000 }))).toEqual(['hallPass', 'showMoney']);
    expect(settleRun(run({ score: 10_000 }))).toEqual(['hallPass', 'showMoney']); // still waiting: not revealed yet
    markRevealed(['hallPass', 'showMoney']);
    expect(pendingFlair()).toEqual([]);
    expect(settleRun(run({ score: 10_000 }))).toEqual([]);
    expect(earnedFlair()).toEqual(['hallPass', 'showMoney']);
  });
  test('earned flair can be worn by the name, unearned can\'t', () => {
    equipCosmetic('badge', 'f_baller');
    expect(getProfile().badge).toBeNull();
    awardFlair(['baller']);
    equipCosmetic('badge', 'f_baller');
    expect(getProfile().badge).toBe('f_baller');
    expect(publicFlair().flair).toEqual(['baller']);
  });
  test('locker setup (v7.112): only the three old run badges carry over, once', () => {
    const fresh = migrateFlair({ owned: ['b_quackPack', 'b_blueSteel', 'b_vhs'], badge: null });
    expect(fresh.sort()).toEqual(['blueSteel', 'quackPack']);
    expect(pendingFlair().sort()).toEqual(['blueSteel', 'quackPack']);
    expect(migrateFlair({ owned: ['b_seventyKClub'], badge: null })).toEqual([]);
  });
  test('flair handed out from old stats in v7.110-7.111 is taken back; the old badges stay', () => {
    localStorage.setItem('wordNerdFlair', JSON.stringify({
      earned: { hallPass: 1, showMoney: 1, meltdown: 1, richieRich: 2, quackPack: 1, seventyK: 1 },
      pending: ['richieRich'], bling: { magneto: { level: 6, hits: 6, need: 6 } }, migrated: 2,
    }));
    expect(migrateFlair({ owned: [], badge: null })).toEqual([]);
    expect(earnedFlair().sort()).toEqual(['quackPack', 'seventyK']);
    expect(pendingFlair()).toEqual([]);
    expect(blingFacts('magneto')).toEqual({ level: 6, hits: 6, need: 6 }); // Boss Bling isn't flair: kept
  });
  test('a worn flair that was taken back comes off; a worn old badge stays on as its flair', () => {
    localStorage.setItem('wordNerdProfile', JSON.stringify({ owned: [], badge: 'f_meltdown' }));
    expect(getProfile().badge).toBeNull();
    localStorage.setItem('wordNerdProfile', JSON.stringify({ owned: [], badge: 'b_quackPack' }));
    expect(getProfile().badge).toBe('f_quackPack');
  });
  test('a Boss Bling button keeps how it was won (the first time)', () => {
    recordBlingWin({ id: 'magneto', level: 6, hits: 6, need: 6 }, 1000);
    recordBlingWin({ id: 'magneto', level: 9, hits: 7, need: 6 }, 2000);
    expect(blingFacts('magneto')).toEqual({ level: 6, hits: 6, need: 6, at: 1000 });
  });
});

describe('posted lockers', () => {
  test('flair and bling come back as known ids; a worn flair badge reads back', () => {
    const e = toEntry('x', { name: 'Nicole', score: 5, timestamp: 1, badge: 'f_eightEnough', flair: 'hallPass,eightEnough,nope,hallPass', bling: 'magneto,ursula,zzz' })!;
    expect(e.flair).toEqual(['hallPass', 'eightEnough']);
    expect(e.bling).toEqual(['magneto', 'ursula']);
    expect(e.badge).toBe('f_eightEnough');
    expect(toEntry('y', { name: 'A', score: 1, timestamp: 1, badge: 'b_blueSteel' })!.badge).toBe('f_blueSteel');
    expect(toEntry('z', { name: 'A', score: 1, timestamp: 1 })!.flair).toBeUndefined();
  });
});
