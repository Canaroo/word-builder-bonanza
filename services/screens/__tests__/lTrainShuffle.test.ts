// v8.0.2: L Train Shuffle pays on every valid word with an L and a T (Golden words too), up to 5 shuffles held.
import { describe, test, expect } from 'vitest';
import { gameReducer, screenInitialState, createInitialGameState, type GameScreenState } from '../GameScreen';
import { CHARMS_LIST } from '../../../data/charms';
import { CHARM_BONUS } from '../../../config/gameplay';
import { INITIAL_SHUFFLES } from '../../../constants';

const lTrain = CHARMS_LIST.find(c => c.id === 'lTrainShuffle')!;
const start = (shuffleCount = INITIAL_SHUFFLES, charms = [lTrain]): GameScreenState => ({
  ...screenInitialState, isLoading: false, time: 40,
  gameState: { ...createInitialGameState(), runSeed: 7, shuffleCount, activeCharms: charms },
});
const play = (s: GameScreenState, word: string, status: 'valid' | 'invalid' = 'valid') =>
  gameReducer(s, { type: 'UPDATE_GAME_STATE', payload: { log: [...s.gameState.log, { type: 'word', word, score: 10, status, cumulativeScore: 10 }] } } as never);

describe('L Train Shuffle', () => {
  test('the cap sits above the shuffles a run starts with', () => {
    expect(CHARM_BONUS.maxBankedShuffles).toBeGreaterThan(INITIAL_SHUFFLES);
  });
  test('an L+T word with a full starting hand of shuffles still earns one', () => {
    const s = play(start(), 'TILE');
    expect(s.gameState.shuffleCount).toBe(INITIAL_SHUFFLES + 1);
    const entry = s.gameState.log.at(-1) as { name?: string; description?: string };
    expect(entry.name).toBe(lTrain.name);
    expect(entry.description).toContain('free shuffle');
    expect(s.gameState.lastPowerPlayResult?.message).toContain('L Train Shuffle');
  });
  test('stops at the cap and says so', () => {
    const s = play(start(CHARM_BONUS.maxBankedShuffles), 'LOTS');
    expect(s.gameState.shuffleCount).toBe(CHARM_BONUS.maxBankedShuffles);
    expect((s.gameState.log.at(-1) as { description?: string }).description).toContain('the most it banks');
  });
  test('no pay for words missing L or T, invalid words, or without the charm', () => {
    expect(play(start(), 'TONE').gameState.shuffleCount).toBe(INITIAL_SHUFFLES);
    expect(play(start(), 'TILX', 'invalid').gameState.shuffleCount).toBe(INITIAL_SHUFFLES);
    expect(play(start(INITIAL_SHUFFLES, []), 'TILE').gameState.shuffleCount).toBe(INITIAL_SHUFFLES);
  });
});
