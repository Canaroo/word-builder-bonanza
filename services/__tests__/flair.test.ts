// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import { FLAIR, flairById, flairFromBadge, byRarity, LEGACY_BADGES, FLAIR_LEVEL, flairForYear } from '../../data/flair';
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

describe('the 20 flair (v7.110.0)', () => {
  test('two sheets of 20 (Freshman, Sophomore), each 5 easy, 10 mid, 5 hard; unique ids; hard ones carry a clue', () => {
    expect(FLAIR).toHaveLength(40);
    for (const year of [1, 2] as const) {
      const sheet = flairForYear(year);
      expect(sheet).toHaveLength(20);
      expect(sheet.filter(f => f.tier === 'easy')).toHaveLength(5);
      expect(sheet.filter(f => f.tier === 'mid')).toHaveLength(10);
      expect(sheet.filter(f => f.tier === 'hard')).toHaveLength(5);
    }
    expect(new Set(FLAIR.map(f => f.id)).size).toBe(40);
    expect(new Set(FLAIR.map(f => f.name)).size).toBe(40);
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
