import { describe, it, expect } from 'vitest';
import { MAGNIFICENT_SEVEN as S } from '../../config/gameplay';
import { villageHits, villagePay } from '../miniGameRules';
import { magnificentSevenModal, createInitialGameState } from '../screens/GameScreen';
import { MINI_GAMES } from '../../data/miniGames';
import { FLAIR } from '../../data/flair';
import type { EventLogEntry } from '../../types';

// Words before the first word of level N: (N - 1) levels of GAMEPLAY words.
const wordsOnLevel = (level: number) => (level - 1) * 18;

describe('🤠 The Magnificent Seven (v8.11.0)', () => {
  it('a letter downs a bandit, a 7+ letter word counts double', () => {
    expect(villageHits('CAT')).toBe(3);
    expect(villageHits('STREAM')).toBe(6);
    expect(villageHits('RAINBOW')).toBe(14);
    expect(villageHits('ELEPHANT')).toBe(16);
  });

  it('pays per bandit, and the fiesta only for the whole gang', () => {
    expect(villagePay(0)).toEqual({ bandits: 0, cleared: false, points: 0, seconds: 0 });
    expect(villagePay(30)).toEqual({ bandits: 30, cleared: false, points: 30 * S.perBandit, seconds: 0 });
    expect(villagePay(S.bandits - 1).cleared).toBe(false);
    const full = villagePay(S.bandits + 9); // overkill is capped at the gang
    expect(full).toEqual({ bandits: S.bandits, cleared: true, points: S.bandits * S.perBandit + S.fiestaPoints, seconds: S.fiestaSeconds });
  });

  it('a 7-letter word on level 7 calls the Seven in, once a run', () => {
    const gs = createInitialGameState();
    const log: EventLogEntry[] = [];
    const m = magnificentSevenModal(gs, 'rainbow', wordsOnLevel(S.level) + 3, log, 1);
    expect(m).toMatchObject({ type: 'minigame', data: { id: 'village', event: true, word: 'RAINBOW' } });
    expect(gs.magSevenDone).toBe(true);
    expect(log[0]).toMatchObject({ name: 'The Magnificent Seven' });
    // Never twice.
    expect(magnificentSevenModal(gs, 'elephant', wordsOnLevel(S.level) + 5, log, 2)).toBeNull();
  });

  it('the last word of level 7 (the one that levels up) still counts', () => {
    const gs = createInitialGameState();
    expect(magnificentSevenModal(gs, 'rainbow', wordsOnLevel(S.level + 1) - 1, [], 1)).not.toBeNull();
  });

  it('not on other levels, and not for shorter words', () => {
    for (const level of [1, 6, 8, 12]) {
      expect(magnificentSevenModal(createInitialGameState(), 'rainbow', wordsOnLevel(level) + 2, [], 1)).toBeNull();
    }
    expect(magnificentSevenModal(createInitialGameState(), 'stream', wordsOnLevel(S.level) + 2, [], 1)).toBeNull();
    expect(createInitialGameState().magSevenDone).toBe(false);
  });

  it('its card reads its numbers from config', () => {
    const g = MINI_GAMES.village;
    expect(g.rules).toContain(`${S.bandits} bandits`);
    expect(g.rules).toContain(`${S.seconds} seconds`);
    expect(g.prize).toContain(`+${S.fiestaPoints} and +${S.fiestaSeconds} sec`);
  });

  it('the 7-letter sticker was renamed so the event keeps the name (same id and rule)', () => {
    const f = FLAIR.find(x => x.id === 'magnificentSeven')!;
    expect(f.name).toBe('Lucky Number Seven');
    expect(FLAIR.some(x => x.name === 'The Magnificent Seven')).toBe(false);
  });
});
