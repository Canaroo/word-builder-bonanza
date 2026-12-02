// Power words: secret words with an effect on the next round.
import { describe, test, expect } from 'vitest';
import { slotPayout, powerWordReady, twinSeconds } from '../rules';
import { POWER_WORD_EFFECTS } from '../../config/gameplay';
import { SECRET_BONUSES } from '../../data/secretBonuses';

describe('the slot machine', () => {
    test('v8.10.0: always pays +3, +5 or +10 sec at 50 / 35 / 15% (was 1 / 3 / 10)', () => {
        expect([0, 0.49, 0.5, 0.84, 0.85, 0.999].map(r => slotPayout(r).seconds)).toEqual([3, 3, 5, 5, 10, 10]);
        expect(POWER_WORD_EFFECTS.slot.reduce((s, p) => s + p.chance, 0)).toBeCloseTo(1);
        const average = POWER_WORD_EFFECTS.slot.reduce((s, p) => s + p.seconds * p.chance, 0);
        expect(average).toBeCloseTo(4.75);
    });
});

describe('TWIN (v8.10.0)', () => {
    test('x3 the word time of the longest word so far, up to 20 sec', () => {
        // level 1: 4 letters earn 3 sec, 5 letters 5, 7 letters 10
        expect(twinSeconds(['CAT', 'TWIN'], 1)).toEqual({ word: 'TWIN', base: 3, seconds: 9 });
        expect(twinSeconds(['ZAX', 'PLANE', 'TWIN'], 1)).toEqual({ word: 'PLANE', base: 5, seconds: 15 });
        expect(twinSeconds(['GRAVITY', 'TWIN'], 1).seconds).toBe(20); // 10 x 3 = 30, capped
    });
    test('a short high-scoring word no longer means 0 seconds', () => {
        expect(twinSeconds(['ZAX', 'TWIN'], 5).seconds).toBeGreaterThan(0);
    });
});

describe('once per level', () => {
    test('a power word can fire again only at a later level', () => {
        expect(powerWordReady(undefined, 'oceansSlot', 1)).toBe(true);
        expect(powerWordReady({ oceansSlot: 2 }, 'oceansSlot', 2)).toBe(false);
        expect(powerWordReady({ oceansSlot: 2 }, 'oceansSlot', 3)).toBe(true);
    });
});

describe('the power word entries', () => {
    test('fifteen power words, one per effect; HEAL pays its fallback from config, not as a flat reward', () => {
        const power = SECRET_BONUSES.filter(b => b.effect);
        expect(Object.fromEntries(power.map(b => [b.word, b.effect]))).toEqual({ SLOT: 'slot', SNOW: 'freeze', HEAL: 'heal', SLOW: 'slow', TWIN: 'twin', RINGS: 'shield', REWIND: 'rewind', SWORD: 'sword', SPICE: 'spice', CAKE: 'cake', ANVIL: 'anvil', DECK: 'deck', GOLDEN: 'golden', SHINY: 'shiny', JOKER: 'joker' });
        expect(power.every(b => !b.points)).toBe(true);
    });
});

describe("Scrooge's Money Bin, harder (v8.10.0)", () => {
    test('coins fall 25% faster and almost half the drops are hazards', async () => {
        const { POWER_PLAY_VALUES } = await import('../../config/gameplay');
        expect(POWER_PLAY_VALUES.moneyBinCoins.map(c => c.fallMs)).toEqual([1800, 1275, 825]);
        expect(POWER_PLAY_VALUES.moneyBinHazardShare).toBe(0.45);
        expect(POWER_PLAY_VALUES.moneyBinMaxSeconds).toBe(15);
    });
});
