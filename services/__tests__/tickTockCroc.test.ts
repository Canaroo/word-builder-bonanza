import { describe, expect, test } from 'vitest';
import { crocDeal, crocBoardFor } from '../rules';
import { TIME_BONUS } from '../../config/gameplay';
import { gameReducer, screenInitialState } from '../screens/GameScreen';
import { CHARMS_LIST, CHARM_TIME_SECONDS } from '../../data/charms';
import type { GameScreenState } from '../screens/GameScreen';

// v8.24.0: the swamp shell game. A real deal, 60% to win, and the full 10 seconds at any level.
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

describe('Tick-Tock Croc swamp', () => {
  test('every deal has 1 or 2 crocs and at least one clock', () => {
    const r = seeded(7);
    for (let i = 0; i < 2000; i++) {
      const b = crocDeal(r);
      const crocs = b.filter(p => p === 'croc').length;
      expect(b).toHaveLength(3);
      expect(crocs === 1 || crocs === 2).toBe(true);
    }
  });
  test('the odds work out to the advertised 60% (2 crocs 20% of the time)', () => {
    const two = TIME_BONUS.crocTwoChance;
    expect((1 - two) * (2 / 3) + two / 3).toBeCloseTo(TIME_BONUS.crocWinChance, 6);
    const r = seeded(42);
    let wins = 0; const n = 60000;
    for (let i = 0; i < n; i++) if (crocDeal(r)[i % 3] === 'clock') wins++;
    expect(wins / n).toBeGreaterThan(0.59); expect(wins / n).toBeLessThan(0.61);
  });
  test('an old save (win/lose only) gets a board built around the pick', () => {
    expect(crocBoardFor(undefined, true, 2)[2]).toBe('clock');
    expect(crocBoardFor(undefined, false, 1)[1]).toBe('croc');
    expect(crocBoardFor(undefined, true, 0).filter(p => p === 'croc')).toHaveLength(1);
    expect(crocBoardFor(['croc', 'clock', 'croc'], false, 0)).toEqual(['croc', 'clock', 'croc']);
  });
  test('a win pays the full 10 sec at level 12 with 70 on the clock (no shrink, no halving)', () => {
    const s = { ...screenInitialState, time: 70, gameState: { ...screenInitialState.gameState!, level: 12, wordsPlayed: 12 * 18, score: 500 },
      modalContent: { type: 'croc', title: 'Tick-Tock Croc', data: { board: ['croc', 'clock', 'croc'] } } } as GameScreenState;
    const won = gameReducer(s, { type: 'CROC_RESULT', payload: { picked: 1 } });
    expect(won.time).toBe(80);
    const lost = gameReducer(s, { type: 'CROC_RESULT', payload: { picked: 0 } });
    expect(lost.time).toBe(70);
    expect(lost.gameState!.score).toBe(500 - TIME_BONUS.crocLoss);
  });
  test('the charm says the time is always full and has no charm-time cut note', () => {
    const croc = CHARMS_LIST.find(c => c.id === 'tickTockCroc')!;
    expect(croc.finePrint).toContain('Always the full 10 seconds');
    expect('tickTockCroc' in CHARM_TIME_SECONDS).toBe(false);
  });
});
