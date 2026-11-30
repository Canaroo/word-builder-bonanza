import { describe, it, expect } from 'vitest';
import { calculateScore } from '../gameUtils';
import { createInitialGameState } from '../screens/GameScreen';
import { boardGoldSquare, reachesBoardStar, itemMultiplierIn, prizeFor } from '../rules';
import { POWER_PLAY_VALUES } from '../../config/gameplay';
import { POWER_PLAYS_LIST, PRIZE_POWER_PLAY_IDS } from '../../data/powerPlays';
import type { GameState, Tile } from '../../types';

// 🎲 Board Game Night (v8.5.0): the word row is a board for the next 10 words.
const B = POWER_PLAY_VALUES.boardGameNight;
const POINTS: Record<string, number> = { A: 1, D: 2, I: 1, L: 1, R: 1, Z: 10, E: 1, T: 1, S: 1 };
const tiles = (word: string): Tile[] => [...word].map((letter, i) => ({ id: `${letter}${i}`, letter, points: POINTS[letter] ?? 1 }) as Tile);
const withBoard = (words = B.words): GameState => ({ ...createInitialGameState(), activePowerPlays: { boardGameNight: { words } } } as GameState);

describe('Board Game Night', () => {
  it('is a pocket PowerPlay that lasts 10 words and grows its prize with the level', () => {
    const pp = POWER_PLAYS_LIST.find(p => p.id === 'boardGameNight')!;
    expect(pp).toBeTruthy();
    expect(pp.effectType).toBe('next_word');
    expect(PRIZE_POWER_PLAY_IDS.has('boardGameNight')).toBe(true);
    expect(pp.activate(createInitialGameState()).activePowerPlays?.boardGameNight).toEqual({ words: B.words });
    // The text reads its numbers from config.
    expect(pp.description).toContain(`next ${B.words} words`);
    expect(pp.description).toContain(`+${B.goldPerPoint} for each point`);
    expect(pp.description).toContain(`x${B.starMultiplier}`);
  });

  it('pays the gold square for the 3rd tile\'s points, growing with the level', () => {
    expect(boardGoldSquare(tiles('LIZARD'), 1)).toEqual({ letter: 'Z', value: 10, points: 100 });
    expect(boardGoldSquare(tiles('RAZED'), 6)?.points).toBe(prizeFor(100, 6));
    expect(boardGoldSquare(tiles('TEA'), 1)).toEqual({ letter: 'A', value: 1, points: 10 });
    expect(boardGoldSquare(tiles('AT'), 1)).toBeNull();
    // A tile showing a changed value (Captain Planet, Pimp My Tile...) pays what it shows.
    const boosted = tiles('CAT'); boosted[2] = { ...boosted[2], tempPoints: 20 };
    expect(boardGoldSquare(boosted, 1)?.points).toBe(200);
  });

  it('doubles a word that reaches the 6th square, added to the length bonus', () => {
    expect(reachesBoardStar(5)).toBe(false);
    expect(reachesBoardStar(6)).toBe(true);
    const plain = calculateScore('LIZARD', tiles('LIZARD'), createInitialGameState());
    const board = calculateScore('LIZARD', tiles('LIZARD'), withBoard());
    const line = board.bonuses.find(b => b.name.startsWith('🎲 Board Game Night'));
    expect(line?.description).toMatch(/^x2/);
    // 16 tile points: length x2 alone is 32; length x2 + board x2 = x4 is 64.
    expect(plain.totalScore).toBe(32);
    expect(board.totalScore).toBe(64);
  });

  it('counts as a multiplier on charm points, like multiplier tiles', () => {
    const board = calculateScore('LIZARD', tiles('LIZARD'), withBoard());
    expect(itemMultiplierIn(board.bonuses)).toBe(B.starMultiplier);
  });

  it('does nothing for a 5-letter word, in a Golden Round, or when not active', () => {
    expect(calculateScore('RAZED', tiles('RAZED'), withBoard()).bonuses.some(b => b.name.startsWith('🎲'))).toBe(false);
    const golden = { ...withBoard(), roundType: 'golden' } as GameState;
    expect(calculateScore('LIZARD', tiles('LIZARD'), golden).bonuses.some(b => b.name.startsWith('🎲'))).toBe(false);
    expect(calculateScore('LIZARD', tiles('LIZARD'), createInitialGameState()).bonuses.some(b => b.name.startsWith('🎲'))).toBe(false);
  });
});
