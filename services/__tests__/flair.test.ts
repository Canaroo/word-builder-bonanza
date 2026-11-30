// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import { FLAIR, flairById, flairFromBadge, byRarity, LEGACY_BADGES, FLAIR_LEVEL } from '../../data/flair';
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
  test('5 easy, 10 mid, 5 hard, unique ids; hard ones carry a clue', () => {
    expect(FLAIR).toHaveLength(20);
    expect(FLAIR.filter(f => f.tier === 'easy')).toHaveLength(5);
    expect(FLAIR.filter(f => f.tier === 'mid')).toHaveLength(10);
    expect(FLAIR.filter(f => f.tier === 'hard')).toHaveLength(5);
    expect(new Set(FLAIR.map(f => f.id)).size).toBe(20);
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
  test('older saves: what they prove is awarded once and queued for the reveal', () => {
    const fresh = migrateFlair({ best: 31_000, highestLevel: 12, runs: 40, bosses: 2, secrets: 5, dailyWins: 0, owned: ['b_quackPack'], badge: null });
    expect(fresh).toEqual(expect.arrayContaining(['hallPass', 'showMoney', 'baller', 'meltdown', 'firstBlood', 'xMarks', 'quackPack']));
    expect(fresh).not.toContain('seventyK');
    expect(migrateFlair({ best: 99_000, highestLevel: 30, runs: 1, bosses: 0, secrets: 0, dailyWins: 1, owned: [], badge: null })).toEqual([]);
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
