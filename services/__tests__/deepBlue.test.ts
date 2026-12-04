import { describe, it, expect } from 'vitest';
import { pickAutoWord, autoWordUsable } from '../autoWord';
import { gameReducer, screenInitialState, type GameScreenState } from '../screens/GameScreen';
import { CHARMS_LIST, UPGRADABLE_CHARM_IDS } from '../../data/charms';
import { DEEP_BLUE } from '../../config/gameplay';
import type { Tile } from '../../types';

// v8.21.0 (the owner's design): ♟️ Deep Blue plays the longest word in the hand; 3 uses, then it breaks.
const tile = (letter: string, i: number, extra: Partial<Tile> = {}): Tile => ({ id: `t${i}`, letter, points: 1, ...extra } as Tile);
const hand = (letters: string, extra: Record<number, Partial<Tile>> = {}) => letters.split('').map((l, i) => tile(l, i, extra[i]));

describe('pickAutoWord', () => {
  const words = ['PLANETS', 'PLANET', 'PLANTS', 'PLANE', 'CAT', 'AT'];
  it('picks the longest word the tiles can spell, in word order', () => {
    const tiles = hand('STENALPX');
    const pick = pickAutoWord(words, tiles)!;
    expect(pick.word).toBe('PLANETS');
    expect(pick.indexes.map(i => tiles[i].letter).join('')).toBe('PLANETS');
  });
  it('breaks a tie by score', () => {
    const pick = pickAutoWord(['ABC', 'XYZ'], hand('ABCXYZ'), { score: w => (w === 'XYZ' ? 30 : 5) })!;
    expect(pick.word).toBe('XYZ');
  });
  it('never picks an excluded (secret or power) word', () => {
    expect(pickAutoWord(words, hand('STENALPX'), { exclude: new Set(['PLANETS', 'PLANET']) })!.word).toBe('PLANTS');
  });
  it('leaves wild and Static tiles alone', () => {
    expect(autoWordUsable(tile('?', 0, { wild: true }))).toBe(false);
    expect(autoWordUsable(tile('E', 0, { collector: 'static' }))).toBe(false);
    // Without the E (a Static tile set to E), PLANET and PLANETS can't be spelled.
    expect(pickAutoWord(words, hand('STENALPX', { 2: { collector: 'static' } }))!.word).toBe('PLANTS');
  });
  it('in a boss fight picks the longest word that follows the rule, else the longest', () => {
    const noS = (w: string) => !w.includes('S');
    expect(pickAutoWord(words, hand('STENALPX'), { boss: noS })).toMatchObject({ word: 'PLANET', fitsBoss: true });
    expect(pickAutoWord(words, hand('STENALPX'), { boss: () => false })).toMatchObject({ word: 'PLANETS', fitsBoss: false });
  });
  it('null when nothing of 3+ letters fits', () => {
    expect(pickAutoWord(words, hand('QZXJVKWY'))).toBeNull();
  });
});

describe('Deep Blue the charm', () => {
  const charm = CHARMS_LIST.find(c => c.id === DEEP_BLUE.charmId)!;
  it('exists, reads its uses from config and is not upgradable', () => {
    expect(charm.icon).toBe('♟️');
    expect(charm.description).toContain(`${DEEP_BLUE.uses} uses`);
    expect(UPGRADABLE_CHARM_IDS.has(charm.id)).toBe(false);
  });

  const start = (): GameScreenState => {
    const h = hand('CATXQZJV');
    return {
      ...screenInitialState, time: 40, hand: [h[0], null, h[2], h[3], h[4], h[5], h[6], h[7]],
      buildRow: [{ tile: h[1], originalIndex: 1 }, ...Array(screenInitialState.buildRow.length - 1).fill(null)],
      gameState: { ...screenInitialState.gameState, activeCharms: [charm], activeBuffs: [charm] as never, deepBlueUses: DEEP_BLUE.uses },
    };
  };
  it('sends the stage back, places the word and spends a use', () => {
    const next = gameReducer(start(), { type: 'DEEP_BLUE_PLAY', payload: { word: 'CAT', indexes: [0, 1, 2], fitsBoss: true } });
    expect(next.buildRow.filter(Boolean).map(b => b!.tile.letter).join('')).toBe('CAT');
    expect(next.hand.filter(Boolean).map(t => t!.letter).join('')).toBe('XQZJV');
    expect(next.gameState.deepBlueUses).toBe(DEEP_BLUE.uses - 1);
    expect(next.gameState.activeCharms.map(c => c.id)).toContain('deepBlue');
    expect(next.modalContent).toBeNull();
  });
  it('breaks on its last use: gone for the run, with a card', () => {
    const s = start();
    const next = gameReducer({ ...s, gameState: { ...s.gameState, deepBlueUses: 1 } }, { type: 'DEEP_BLUE_PLAY', payload: { word: 'CAT', indexes: [0, 1, 2], fitsBoss: true } });
    expect(next.buildRow.filter(Boolean)).toHaveLength(3);
    expect(next.gameState.activeCharms.map(c => c.id)).not.toContain('deepBlue');
    expect(next.gameState.shatteredCharms).toContain('deepBlue');
    expect(JSON.stringify(next.modalContent)).toContain('DEEP BLUE SHUT DOWN');
  });
  it('does nothing without the charm', () => {
    const s = start();
    const plain = { ...s, gameState: { ...s.gameState, activeCharms: [] } };
    expect(gameReducer(plain, { type: 'DEEP_BLUE_PLAY', payload: { word: 'CAT', indexes: [0, 1, 2], fitsBoss: true } })).toBe(plain);
  });
});
