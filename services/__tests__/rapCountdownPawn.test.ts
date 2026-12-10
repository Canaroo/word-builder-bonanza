// v8.7.0: 📺 Yo! MTV Raps, 🔡 Countdown and 🤝 Pawn Stars.
import { describe, it, expect } from 'vitest';
import { gameReducer, screenInitialState, type GameScreenState } from '../screens/GameScreen';
import { POWER_PLAY_VALUES as V } from '../../config/gameplay';
import { POWER_PLAYS_LIST, PRIZE_POWER_PLAY_IDS } from '../../data/powerPlays';
import { CHARMS_LIST } from '../../data/charms';
import { GAMBLE_CARD_IDS } from '../../components/GambleCard';
import { lastValidWord, rhymeEnding, rhymesWith, countdownCanCall, pawnPrice } from '../rules';
import type { Tile } from '../../types';

const tile = (id: string, letter: string, points: number): Tile => ({ id, letter, points } as Tile);

describe('the three v8.7.0 PowerPlays', () => {
  it('exist, pay prizes that grow with the level, and have icons nothing else uses', () => {
    for (const id of ['yoMtvRaps', 'countdownLetters', 'pawnStars']) {
      const pp = POWER_PLAYS_LIST.find(p => p.id === id)!;
      expect(pp).toBeTruthy();
      expect(PRIZE_POWER_PLAY_IDS.has(id)).toBe(true);
      const sameIcon = [...POWER_PLAYS_LIST, ...CHARMS_LIST].filter(x => x.icon === pp.icon);
      expect(sameIcon.map(x => x.id)).toEqual([id]);
    }
    expect(GAMBLE_CARD_IDS).toEqual(expect.arrayContaining(['countdownLetters', 'pawnStars']));
    // Charms and PowerPlays stay even (the owner's goal), within one between drops: v8.21.0's Deep Blue made it
    // v8.25.0: 122 / 123, so the next PowerPlay evens it out.
    expect(Math.abs(POWER_PLAYS_LIST.length - CHARMS_LIST.length)).toBeLessThanOrEqual(1);
  });
});

describe('📺 Yo! MTV Raps', () => {
  it('a rhyme ends in the same last two letters, and the same word again does not count', () => {
    expect(rhymesWith('HAT', 'CAT')).toBe(true);
    expect(rhymesWith('dream', 'TEAM')).toBe(true);
    expect(rhymesWith('WATER', 'LATER')).toBe(true);
    expect(rhymesWith('CAT', 'CAT')).toBe(false);
    expect(rhymesWith('DOG', 'CAT')).toBe(false);
    expect(rhymesWith('HAT', '')).toBe(false);
    expect(rhymeEnding('LATER')).toBe('ER');
  });
  it('reads the last valid word, skipping fake ones', () => {
    const log = [
      { type: 'word', status: 'valid', word: 'later' },
      { type: 'event' },
      { type: 'word', status: 'invalid', word: 'xqz' },
    ];
    expect(lastValidWord(log)).toBe('LATER');
    expect(lastValidWord([])).toBe('');
  });
});

describe('🔡 Countdown', () => {
  it('always leaves room for the minimum vowels and consonants', () => {
    expect(countdownCanCall([], 'vowel')).toBe(true);
    expect(countdownCanCall([], 'consonant')).toBe(true);
    // 6 consonants and no vowels: the last 2 calls must be vowels.
    const six = ['B', 'C', 'D', 'F', 'G', 'H'];
    expect(countdownCanCall(six, 'consonant')).toBe(false);
    expect(countdownCanCall(six, 'vowel')).toBe(true);
    // 5 vowels: the last 3 must be consonants.
    const five = ['A', 'E', 'I', 'O', 'U'];
    expect(countdownCanCall(five, 'vowel')).toBe(false);
    expect(countdownCanCall(five, 'consonant')).toBe(true);
    expect(countdownCanCall(['A', 'E', 'B', 'C', 'D', 'F', 'G', 'H'], 'vowel')).toBe(false);
  });
  it('the called letters become the whole hand, and the old tiles go back in the bag', () => {
    const start: GameScreenState = {
      ...screenInitialState, tileBag: ['Z'],
      hand: [tile('a', 'Q', 10), null, tile('b', 'X', 8), ...Array(screenInitialState.hand.length - 3).fill(null)],
      buildRow: [{ tile: tile('c', 'J', 8), index: 1 } as any, ...Array(7).fill(null)],
    };
    const s = gameReducer(start, { type: 'REPLACE_HAND', payload: { letters: [...'STARLINE'] } });
    expect(s.hand.filter(Boolean).map(t => t!.letter).join('')).toBe('STARLINE');
    expect(s.buildRow.every(x => x === null)).toBe(true);
    expect([...s.tileBag].sort()).toEqual(['J', 'Q', 'X', 'Z']);
  });
});

describe('🤝 Pawn Stars', () => {
  it('pays per letter point, at the value the tile shows', () => {
    expect(pawnPrice([tile('q', 'Q', 10)])).toBe(10 * V.pawnPerPoint);
    expect(pawnPrice([tile('q', 'Q', 10), tile('z', 'Z', 10), tile('e', 'E', 1)])).toBe(21 * V.pawnPerPoint);
    expect(pawnPrice([{ ...tile('a', 'A', 1), tempPoints: 20 }])).toBe(20 * V.pawnPerPoint);
  });
  it('sold tiles leave the hand and the word row', () => {
    const start: GameScreenState = {
      ...screenInitialState,
      hand: [tile('a', 'Q', 10), tile('b', 'E', 1), ...Array(screenInitialState.hand.length - 2).fill(null)],
      buildRow: [{ tile: tile('c', 'Z', 10), index: 2 } as any, ...Array(7).fill(null)],
    };
    const s = gameReducer(start, { type: 'SELL_TILES', payload: { ids: ['a', 'c'] } });
    expect(s.hand.filter(Boolean).map(t => t!.letter)).toEqual(['E']);
    expect(s.buildRow.every(x => x === null)).toBe(true);
  });
});
