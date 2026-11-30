import { describe, it, expect } from 'vitest';
import { POWER_PLAY_VALUES as V } from '../../config/gameplay';
import { POWER_PLAYS_LIST, PRIZE_POWER_PLAY_IDS } from '../../data/powerPlays';
import { GAMBLE_CARD_IDS } from '../../components/GambleCard';
import { wordPay, laneFor, LANE_GAP_MS, dealPond, fishX, fishBiting, HOOK_X, swimMsFor, rainDropMs, rainDropCount, dealRain, clearFromBoard, type PondFish, type RainCell } from '../pondRain';

// v8.6.0: 🐠 Fish Are Friends, Not Food and 🍝 Cloudy with a Chance of Letters.
const seeded = (seed = 7) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe('the two v8.6.0 PowerPlay games', () => {
  it('are pocket gamble cards whose prizes grow with the level, with text read from config', () => {
    for (const id of ['fishAreFriends', 'cloudyLetters']) {
      const pp = POWER_PLAYS_LIST.find(p => p.id === id)!;
      expect(pp).toBeTruthy();
      expect(GAMBLE_CARD_IDS).toContain(id);
      expect(PRIZE_POWER_PLAY_IDS.has(id)).toBe(true);
    }
    expect(POWER_PLAYS_LIST.find(p => p.id === 'fishAreFriends')!.description).toContain(`${V.fishSeconds} seconds`);
    expect(POWER_PLAYS_LIST.find(p => p.id === 'cloudyLetters')!.description).toContain(`pays ${V.rainPerPoint} for every letter point`);
    expect(V.fishSeconds).toBeLessThanOrEqual(30); // the owner's cap
    expect(V.rainSeconds).toBeLessThanOrEqual(30);
  });

  it('pays per letter point times the length bonus, x2 with a gold tile', () => {
    expect(wordPay('CAT', 12)).toBe(60);        // 5 points
    expect(wordPay('LIZARD', 12)).toBe(385);    // 16 points x2 length = 384, rounded to 5
    expect(wordPay('LIZARD', 12, true)).toBe(770);
    expect(wordPay('ISSUE', 5) % 5).toBe(0);
    expect(wordPay('TEA', 5)).toBe(15);
  });
});

describe('🐠 the pond', () => {
  it('starts you with a bucket that has vowels, and keeps fish swimming the whole 30 seconds', () => {
    const deal = dealPond(seeded());
    expect(deal.starter).toHaveLength(V.fishStart);
    expect(deal.starter.filter(l => 'AEIOU'.includes(l)).length).toBeGreaterThanOrEqual(V.fishStartVowels);
    expect(deal.fish.length).toBeGreaterThan(30);
    expect(Math.max(...deal.fish.map(f => f.at))).toBeGreaterThan(V.fishSeconds * 1000 - 2000);
    expect(deal.fish.every(f => f.kind === 'puffer' || f.kind === 'boot' ? f.letter === '' : /^[A-Z]$/.test(f.letter))).toBe(true);
  });

  it('rare letters swim deeper, and fish in one lane never overlap', () => {
    expect([laneFor('E'), laneFor('M'), laneFor('Z')]).toEqual([0, 1, 2]);
    for (let g = 0; g < 50; g++) {
      const fish = dealPond(seeded(g + 1)).fish;
      for (let lane = 0; lane < 3; lane++) {
        const ats = fish.filter(f => f.lane === lane).map(f => f.at);
        ats.slice(1).forEach((at, i) => expect(at - ats[i]).toBeGreaterThanOrEqual(LANE_GAP_MS - 1));
        expect(new Set(fish.filter(f => f.lane === lane).map(f => f.swimMs)).size).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rare letters swim faster than common ones', () => {
    expect(swimMsFor('Z')).toBeLessThan(swimMsFor('M'));
    expect(swimMsFor('M')).toBeLessThan(swimMsFor('E'));
  });

  it('a fish bites when it reaches the hook in the hook\'s lane, once', () => {
    const f: PondFish = { id: 1, at: 0, lane: 2, ltr: true, letter: 'Z', kind: 'fish', swimMs: 1000 };
    // Left to right: x = -8 + t * 116, so the hook at 72 is reached at t = 80/116.
    const atHook = Math.round((HOOK_X + 8) / 116 * 1000);
    expect(fishX(f, atHook)).toBeCloseTo(HOOK_X, 0);
    expect(fishBiting([f], atHook, 2, [])).toBe(f);
    expect(fishBiting([f], atHook, 1, [])).toBeNull();
    expect(fishBiting([f], atHook, 2, [1])).toBeNull();
    expect(fishX(f, 1500)).toBeNull();
  });
});

describe('🍝 the storm', () => {
  it('speeds up from rainDropMs[0] to [1], about 44 letters a storm', () => {
    expect(rainDropMs(0)).toBe(V.rainDropMs[0]);
    expect(rainDropMs(V.rainSeconds * 1000)).toBe(V.rainDropMs[1]);
    expect(rainDropCount()).toBeGreaterThan(38);
    expect(rainDropCount()).toBeLessThan(50);
    const drops = dealRain(seeded());
    expect(drops.length).toBeGreaterThan(rainDropCount());
    expect(drops.every(d => d.col >= 0 && d.col < V.rainCols)).toBe(true);
  });

  it('takes a word off the board, and a meatball clears its whole row', () => {
    const c = (id: number, letter: string, kind: RainCell['kind'] = 'letter'): RainCell => ({ id, letter, kind });
    const cols: RainCell[][] = [[c(1, 'C'), c(2, 'X')], [c(3, 'A'), c(4, 'Y')], [c(5, 'T'), c(6, 'Q')], [c(7, 'E')]];
    expect(clearFromBoard(cols, [1, 3, 5]).map(col => col.map(x => x.letter))).toEqual([['X'], ['Y'], ['Q'], ['E']]);
    // The meatball A sits on the bottom row: the E there goes too, and the letters above drop down.
    const withMeatball = cols.map(col => col.map(x => (x.id === 3 ? c(3, 'A', 'meatball') : x)));
    expect(clearFromBoard(withMeatball, [1, 3, 5]).map(col => col.map(x => x.letter))).toEqual([['X'], ['Y'], ['Q'], []]);
    expect(clearFromBoard(withMeatball, [2, 4, 3]).map(col => col.map(x => x.letter))).toEqual([[], [], ['Q'], []]);
  });
});
