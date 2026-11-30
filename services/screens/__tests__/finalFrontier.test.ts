// v8.0.1: The Final Frontier counts every 1,000 points while it's held, however the points came.
import { describe, test, expect } from 'vitest';
import { gameReducer, screenInitialState, createInitialGameState, type GameScreenState } from '../GameScreen';
import { CHARMS_LIST } from '../../../data/charms';
import { CHARM_BONUS } from '../../../config/gameplay';

const frontier = CHARMS_LIST.find(c => c.id === 'finalFrontier')!;
const start = (score: number, challengeCount = 2, charms = [frontier]): GameScreenState => ({
  ...screenInitialState, isLoading: false, time: 40,
  gameState: { ...createInitialGameState(), runSeed: 7, score, challengeCount, activeCharms: charms },
});
const setScore = (s: GameScreenState, score: number) => gameReducer(s, { type: 'UPDATE_GAME_STATE', payload: { score } });

describe('The Final Frontier', () => {
  test('a thousand crossed by any payout (a gate, a gamble, a Golden word) earns a STUCK? check', () => {
    let s = setScore(start(900), 900);           // the first change sets the mark at 0
    s = setScore(s, 1_400);                       // e.g. a gate pays 500
    expect(s.gameState.challengeCount).toBe(3);
    const entry = s.gameState.log.at(-1) as { name?: string; description?: string };
    expect(entry.name).toBe('The Final Frontier');
    expect(entry.description).toContain('Passed 1,000 points');
    expect(s.gameState.lastPowerPlayResult?.message).toContain('Final Frontier! +1 STUCK? check');
  });
  test('a big jump pays one check per thousand, up to the bank', () => {
    let s = setScore(start(500), 500);
    s = setScore(s, 3_200);
    expect(s.gameState.challengeCount).toBe(2 + 3);
    s = setScore(s, 9_000);
    expect(s.gameState.challengeCount).toBe(CHARM_BONUS.maxBankedChallenges);
    expect((s.gameState.log.at(-1) as { description?: string }).description).toContain('the most it banks');
  });
  test('each thousand pays once, even if the score goes down and back up', () => {
    let s = setScore(start(900), 900);
    s = setScore(s, 1_100);
    s = setScore(s, 800);                         // a loss (Fortune's Favor, Croc...)
    s = setScore(s, 1_200);
    expect(s.gameState.challengeCount).toBe(3);
  });
  test('points from before it was equipped don\'t pay, and dropping it clears the count', () => {
    let s = gameReducer(start(5_400, 2, []), { type: 'UPDATE_GAME_STATE', payload: { activeCharms: [frontier] } });
    expect(s.gameState.challengeCount).toBe(2);
    expect(s.gameState.frontierMark).toBe(5);
    s = setScore(s, 6_050);
    expect(s.gameState.challengeCount).toBe(3);
    s = gameReducer(s, { type: 'UPDATE_GAME_STATE', payload: { activeCharms: [] } });
    expect(s.gameState.frontierMark).toBeUndefined();
  });
  test('without the charm nothing happens', () => {
    const s = setScore(setScore(start(900, 2, []), 900), 4_000);
    expect(s.gameState.challengeCount).toBe(2);
  });
});
