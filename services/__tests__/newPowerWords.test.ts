// @vitest-environment jsdom
// v8.9.0: five more power words (ANVIL, DECK, GOLDEN, SHINY, JOKER).
import { describe, test, expect } from 'vitest';
import { gameReducer, screenInitialState, afterGoldenRound, type GameScreenState } from '../screens/GameScreen';
import { powerWordInfo } from '../rules';
import { POWER_WORD_EFFECTS, CHARM_UPGRADE } from '../../config/gameplay';
import { SECRET_BONUSES } from '../../data/secretBonuses';
import { findPowerWordHint } from '../powerWordHint';
import { CHARMS_LIST, UPGRADABLE_CHARM_IDS } from '../../data/charms';
import type { GameState, Tile } from '../../types';

const tile = (id: string, letter: string, extra: Partial<Tile> = {}): Tile => ({ id, letter, points: 1, ...extra });
const screen = (hand: (Tile | null)[], gs: Partial<GameState> = {}): GameScreenState =>
    ({ ...screenInitialState, hand, tileBag: ['E', 'E', 'A', 'T', 'S', 'R', 'O', 'N'], time: 40, isLoading: false, gameState: { ...screenInitialState.gameState, ...gs } });

describe('the five new power words', () => {
    test('each is a dictionary-style entry with an effect, no points, and a clue that never names the word', () => {
        const want = { ANVIL: 'anvil', DECK: 'deck', GOLDEN: 'golden', SHINY: 'shiny', JOKER: 'joker' } as const;
        for (const [word, effect] of Object.entries(want)) {
            const b = SECRET_BONUSES.find(x => x.word === word)!;
            expect(b.effect).toBe(effect);
            expect(b.points).toBeUndefined();
            expect(b.hint.toUpperCase()).not.toContain(word);
        }
    });
    test('their text reads numbers from config', () => {
        const E = POWER_WORD_EFFECTS;
        expect(powerWordInfo('anvil').does).toContain(`${CHARM_UPGRADE.percent}% more`);
        expect(powerWordInfo('anvil').does).toContain(`+${E.fallbackPoints} points`);
        expect(powerWordInfo('deck').does).toContain(`${E.deckShuffles} free shuffles (up to ${E.deckMaxShuffles})`);
        expect(powerWordInfo('shiny').does).toContain(`x${E.shinyGem} gem tile`);
        expect(powerWordInfo('golden').does).toContain('★ round that scores double');
        expect(powerWordInfo('joker').does).toContain('any letter');
    });
    test('the hint finds them in a hand that can spell them', () => {
        expect(findPowerWordHint(['J', 'O', 'K', 'E', 'R', 'A', 'A', 'A'], undefined, 2)?.word).toBe('JOKER');
        expect(findPowerWordHint(['A', 'N', 'V', 'I', 'L', 'E', 'E', 'E'], undefined, 2)?.word).toBe('ANVIL');
        expect(findPowerWordHint(['A', 'N', 'V', 'I', 'L', 'E', 'E', 'E'], { minecraftAnvil: 2 }, 2)).toBeNull();
    });
});

describe('GOLDEN keeps your streak', () => {
    test('a round GOLDEN started puts the streak back and keeps the target', () => {
        expect(afterGoldenRound({ goldenPowerWord: 4, goldenRoundThreshold: 11 }, true)).toEqual({ consecutiveValidWords: 4, goldenRoundThreshold: 11, goldenPowerWord: null });
        expect(afterGoldenRound({ goldenPowerWord: 4, goldenRoundThreshold: 11 }, false)).toEqual({ consecutiveValidWords: 4, goldenRoundThreshold: 11, goldenPowerWord: null });
        // never hands back a full streak
        expect(afterGoldenRound({ goldenPowerWord: 11, goldenRoundThreshold: 11 }, true).consecutiveValidWords).toBe(10);
    });
    test('a normal Golden Round works as before: played raises the target by 5, missed does not', () => {
        expect(afterGoldenRound({ goldenPowerWord: null, goldenRoundThreshold: 11 }, true)).toEqual({ consecutiveValidWords: 0, goldenRoundThreshold: 16, goldenPowerWord: null });
        expect(afterGoldenRound({ goldenRoundThreshold: 11 }, false)).toEqual({ consecutiveValidWords: 0, goldenRoundThreshold: 11, goldenPowerWord: null });
    });
});

describe('SHINY and JOKER land on the next hand', () => {
    const hand = ['C', 'A', 'T', 'S', 'D', 'O', 'G', 'E'].map((l, i) => tile(`t${i}`, l));
    test('a waiting wild tile turns one plain tile into a ? and its letter goes back in the bag', () => {
        const s = screen(hand, { pendingWild: true, roundType: 'normal' });
        const next = gameReducer(s, { type: 'START_NEXT_ROUND' });
        const wild = next.hand.filter(t => t?.wild);
        expect(wild).toHaveLength(1);
        expect(wild[0]!.letter).toBe('?');
        expect(wild[0]!.points).toBe(0);
        expect(next.tileBag.length).toBe(s.tileBag.length + 1);
        expect(next.gameState.pendingWild).toBe(false);
    });
    test('no wild tile in a Golden Round: it waits for a normal hand', () => {
        const next = gameReducer(screen(hand, { pendingWild: true, roundType: 'golden' }), { type: 'START_NEXT_ROUND' });
        expect(next.hand.some(t => t?.wild)).toBe(false);
        expect(next.gameState.pendingWild).toBe(true);
    });
    test('picking a letter works on the wild tile (worth 0), never on a plain tile', () => {
        const s = screen([tile('w', '?', { wild: true, points: 0 }), tile('p', 'A')]);
        const set = gameReducer(s, { type: 'SET_STATIC_LETTER', payload: { tileId: 'w', letter: 'z' } });
        expect(set.hand[0]).toMatchObject({ letter: 'Z', points: 0, wild: true });
        expect(gameReducer(s, { type: 'SET_STATIC_LETTER', payload: { tileId: 'p', letter: 'Z' } }).hand[1]!.letter).toBe('A');
    });
    test('a x3 gem from SHINY lands like any gem', () => {
        const next = gameReducer(screen(hand, { pendingGem: POWER_WORD_EFFECTS.shinyGem, roundType: 'normal' }), { type: 'START_NEXT_ROUND' });
        expect(next.hand.filter(t => t?.isGem).map(t => t!.multiplier)).toEqual([3]);
    });
});

describe('ANVIL upgrades a charm outside an offer', () => {
    test('UPGRADE_CHARM with no offer upgrades an upgradable charm, even with free slots', () => {
        const c = CHARMS_LIST.find(x => UPGRADABLE_CHARM_IDS.has(x.id))!;
        const next = gameReducer(screen([], { activeCharms: [c] }), { type: 'UPGRADE_CHARM', payload: { charmId: c.id, allOffered: [] } });
        expect(next.gameState.charmUpgrades).toEqual([c.id]);
    });
});
