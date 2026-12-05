import { describe, it, expect } from 'vitest';
import { rivalRateFor, rivalScore, wordPointsIn } from '../rules';
import { POWER_PLAY_VALUES as V } from '../../config/gameplay';
import { dealShelf, COLLECTOR_TILES } from '../../data/videoStore';
import { CHARMS_LIST } from '../../data/charms';
import { POWER_PLAYS_LIST } from '../../data/powerPlays';

describe('Smell Ya Later! rival pace (v8.21.2)', () => {
    it('paces on word points only, not gates, gambles or secrets', () => {
        const log = [
            { type: 'word', status: 'valid', score: 40 },
            { type: 'word', status: 'invalid', score: 0 },
            { type: 'event', scoreChange: 1000 },
            { type: 'word', status: 'valid', score: 60 },
        ];
        expect(wordPointsIn(log)).toBe(100);
    });

    it('an early race can be won: the reported 18 vs 264', () => {
        // Level 1: 6 words for 60 points in 40 seconds (1.5 a second). Old rules: 15 a second.
        const rate = rivalRateFor(60, 40_000);
        expect(rate).toBe(1.2);
        // The reported race: three words for 18 over about 17.6 seconds. Gary now has about 21, not 264.
        expect(rivalScore(17.6, rate)).toBe(21);
        // Playing at your usual pace beats him: 1.5 a second x 17.6 = 26 > 21.
        expect(Math.round(1.5 * 17.6)).toBeGreaterThan(rivalScore(17.6, rate));
    });

    it('a late-game race scales with you, at 80% of your pace', () => {
        expect(rivalRateFor(12_000, 200_000)).toBe(60 * V.rivalPace);
    });
});

describe('Video Store never offers what you already have (v8.21.2)', () => {
    const rank = (seed: number) => (tag: string) => (([...tag].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 100003, seed * 7919)) % 10007) / 10007;
    it('skips Collector\'s Tile kinds already owned', () => {
        const owned = ['chrome', 'holo', 'static'];
        for (let seed = 0; seed < 500; seed++) {
            const tile = dealShelf({ rank: rank(seed), charms: CHARMS_LIST, powerPlays: POWER_PLAYS_LIST, genreStars: {}, collectorOwned: 3, collectorKinds: owned }).find(t => t.kind === 'tile');
            if (tile) expect(tile.id).toBe('rewind');
        }
    });
    it('falls back to a PowerPlay when every kind is owned', () => {
        const kinds = COLLECTOR_TILES.map(c => c.kind);
        for (let seed = 0; seed < 200; seed++) {
            const shelf = dealShelf({ rank: rank(seed), charms: CHARMS_LIST, powerPlays: POWER_PLAYS_LIST, genreStars: {}, collectorOwned: 2, collectorKinds: kinds });
            expect(shelf.some(t => t.kind === 'tile')).toBe(false);
            expect(shelf.some(t => t.kind === 'powerPlay')).toBe(true);
        }
    });
});

import { storeCharmPool, storePowerPlayPool, storeShelf } from '../screens/GameScreen';
import { createInitialGameState } from '../screens/GameScreen';

describe('Store pools leave out held items (v8.21.2)', () => {
    it('no held charm, pocket PowerPlay, running PowerPlay or owned tile kind', () => {
        const gs = createInitialGameState();
        const charm = CHARMS_LIST.find(c => c.id === 'stonks')!;
        const pocket = POWER_PLAYS_LIST.find(p => p.id === 'surveySays')!;
        const state = { ...gs, activeCharms: [charm], availablePowerPlays: [pocket], activePowerPlays: { yoMtvRaps: { words: 3 } },
            collectorTiles: [{ id: 'c1', kind: 'chrome' as const }] };
        expect(storeCharmPool(state).some(c => c.id === 'stonks')).toBe(false);
        const pps = storePowerPlayPool(state).map(p => p.id);
        expect(pps).not.toContain('surveySays');
        expect(pps).not.toContain('yoMtvRaps');
        for (let level = 2; level < 200; level += 2) {
            for (const t of storeShelf({ ...state, runSeed: level * 13 }, level, 0)) {
                if (t.kind === 'tile') expect(t.id).not.toBe('chrome');
                if (t.kind === 'charm') expect(t.id).not.toBe('stonks');
                if (t.kind === 'powerPlay') expect(['surveySays', 'yoMtvRaps']).not.toContain(t.id);
            }
        }
    });
});

import { dealScratch } from '../scratch';
describe('Scratch-offs skip owned Collector\'s Tile kinds (v8.21.2)', () => {
    it('only deals kinds you do not have', () => {
        let seed = 1;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 2000; i++) {
            const t = dealScratch(rand, { heldCharmIds: [], slotOpen: true, pocketEmpty: true, tileOk: true, ownedTileKinds: ['chrome', 'holo', 'static'] }).find(p => p.kind === 'tile');
            if (t && t.kind === 'tile') expect(t.id).toBe('rewind');
        }
    });
});
