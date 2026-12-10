// @vitest-environment jsdom
// v8.25.0 drop: 10 PowerPlays and 10 charms picked by the owner from the Dec 10 stats review.
import { describe, test, expect } from 'vitest';
import { gameReducer, screenInitialState, snapFragile, storeShelf, storeRestockCost, type GameScreenState } from '../GameScreen';
import { POWER_PLAYS_LIST, TIME_CARD_IDS, PRIZE_POWER_PLAY_IDS } from '../../../data/powerPlays';
import { CHARMS_LIST, UPGRADABLE_CHARM_IDS } from '../../../data/charms';
import { breakfastClubOffer, CHARM_SETS } from '../../../data/charmSets';
import { GAMBLE_CARD_IDS } from '../../../components/GambleCard';
import { CHARM_BONUS, FRAGILE, POWER_PLAY_VALUES as V, VIDEO_STORE } from '../../../config/gameplay';
import { calculateScore } from '../../gameUtils';
import * as gameUtils from '../../gameUtils';
import { RACK_SIZE } from '../../../constants';
import { elevenMultiplier, chutesMultiplier, digivolveAt, dreamTeamPoints, natural20Pay, nineToFivePay, rstPrice, pocketSize, ITEM_MULTIPLIER_LINES } from '../../rules';
import { boggleNeighbors, canExtend, traceWord, bogglePoints, dealBoggle } from '../../boggle';
import type { GameState, Tile, WordLogEntry } from '../../../types';

const pp = (id: string) => POWER_PLAYS_LIST.find(p => p.id === id)!;
const charm = (id: string) => CHARMS_LIST.find(c => c.id === id)!;
const tiles = (w: string) => w.split('').map((letter, i) => ({ id: `t${i}`, letter, points: 1 })) as Tile[];
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ type: 'word', word: 'CAT', status: 'valid', score: 5, baseScore: 5, bonuses: [], definition: '', cumulativeScore: 5 * (i + 1) }) as WordLogEntry);
const gs = (over: Partial<GameState> = {}): GameState => ({ ...screenInitialState.gameState, ...over });
const start = (over: Partial<GameState> = {}, time = 40): GameScreenState => {
    const { hand, tileBag } = gameUtils.dealNewHand(gameUtils.createTileBag());
    const padded = Array(RACK_SIZE).fill(null);
    hand.forEach((t, i) => (padded[i] = t));
    return { ...screenInitialState, isLoading: false, hand: padded, tileBag, time, gameState: gs(over) };
};
const line = (r: ReturnType<typeof calculateScore>, name: string) => r.bonuses.find(b => b.name.startsWith(name));

const NEW_PP = ['toolTime', 'goToEleven', 'shazam', 'breakfastClub', 'chutesAndLadders', 'nineToFive', 'jackSparrowsCompass', 'demolitionMan', 'minuteToWinIt', 'boggleBlitz'];
const NEW_CHARMS = ['digivolve', 'dreamTeam', 'rickyBobby', 'larasIdol', 'rstVideo', 'castAway', 'natural20', 'chooseYourOwnAdventure', 'click', 'tardis'];

describe('the 20 new items', () => {
    test('all exist, and their icons are used by nothing else', () => {
        for (const id of NEW_PP) expect(pp(id), id).toBeTruthy();
        for (const id of NEW_CHARMS) expect(charm(id), id).toBeTruthy();
        const icons = [...POWER_PLAYS_LIST, ...CHARMS_LIST].map(i => i.icon);
        for (const item of [...NEW_PP.map(pp), ...NEW_CHARMS.map(charm)]) expect(icons.filter(i => i === item.icon), item.name).toHaveLength(1);
    });
    test('kinds: time cards, prizes, cards, upgradable and fragile', () => {
        expect(['demolitionMan', 'minuteToWinIt'].every(id => TIME_CARD_IDS.has(id))).toBe(true);
        expect(['nineToFive', 'toolTime', 'jackSparrowsCompass', 'boggleBlitz'].every(id => PRIZE_POWER_PLAY_IDS.has(id))).toBe(true);
        expect(GAMBLE_CARD_IDS).toEqual(expect.arrayContaining(['minuteToWinIt', 'boggleBlitz']));
        expect(['digivolve', 'castAway', 'natural20'].every(id => UPGRADABLE_CHARM_IDS.has(id))).toBe(true);
        expect(UPGRADABLE_CHARM_IDS.has('dreamTeam')).toBe(false);
        expect(charm('rickyBobby').breaks && charm('larasIdol').breaks).toBe(true);
        expect(ITEM_MULTIPLIER_LINES).toEqual(expect.arrayContaining(['🎚️ These Go to Eleven', '🛝 Chutes and Ladders']));
    });
    test("descriptions never name a power word (they're secrets)", () => {
        expect(pp('shazam').description).not.toMatch(/\b(HEAL|SNOW|SLOT|SLOW|TWIN|RINGS|REWIND|SWORD|SPICE|CAKE|ANVIL|DECK|GOLDEN|SHINY|JOKER)\b/);
        expect(charm('dreamTeam').finePrint).not.toMatch(/ANVIL/);
    });
});

describe('rules', () => {
    test('These Go to Eleven: x the level, from x2 to x11', () => {
        expect([1, 2, 6, 11, 20].map(elevenMultiplier)).toEqual([2, 2, 6, 11, 11]);
    });
    test('Chutes and Ladders: x2, x3, x4 while each word is longer', () => {
        expect(chutesMultiplier({ step: 0, last: 0 }, 3)).toBe(2);
        expect(chutesMultiplier({ step: 1, last: 3 }, 4)).toBe(3);
        expect(chutesMultiplier({ step: 1, last: 4 }, 4)).toBe(0);
        expect(chutesMultiplier({ step: 2, last: 4 }, 6)).toBe(4);
        expect(chutesMultiplier(undefined, 6)).toBe(0);
    });
    test('Digivolve!, Dream Team, Natural 20, 9 to 5, RST Video, TARDIS', () => {
        expect([1, 3, 4, 6, 7, 15].map(l => digivolveAt(l).points)).toEqual([20, 20, 50, 50, 100, 100]);
        expect([0, 1, 3, 9].map(dreamTeamPoints)).toEqual([0, 25, 75, CHARM_BONUS.dreamTeamMax]);
        expect([1, 14, 15, 19, 20].map(natural20Pay)).toEqual([0, 0, 40, 40, 400]);
        expect([0, 4, 18, 30].map(nineToFivePay)).toEqual([0, 100, 450, 450]);
        expect([rstPrice(8, true), rstPrice(5, true), rstPrice(8, false)]).toEqual([4, 3, 8]);
        expect([pocketSize({ activeCharms: [] }), pocketSize({ activeCharms: [{ id: 'tardis' }] })]).toEqual([1, 2]);
    });
});

describe('scoring', () => {
    test('These Go to Eleven multiplies the next word by the level', () => {
        const r = calculateScore('cat', tiles('CAT'), gs({ log: words(90), activePowerPlays: { goToEleven: true } as any }));
        expect(line(r, '🎚️ These Go to Eleven')?.description).toBe('x6 Word Score (level 6)');
        expect(r.totalScore).toBe(3 * 6);
    });
    test('Chutes and Ladders only pays a longer word', () => {
        const armed = (step: number, last: number) => gs({ activePowerPlays: { chutesAndLadders: { step, last } } as any });
        expect(line(calculateScore('cart', tiles('CART'), armed(1, 3)), '🛝')?.description).toMatch(/^x3/);
        expect(line(calculateScore('cat', tiles('CAT'), armed(1, 3)), '🛝')).toBeUndefined();
    });
    test('Digivolve, Dream Team and Cast Away pay flat points under their own names', () => {
        const r = calculateScore('cat', tiles('CAT'), gs({ log: words(60), activeCharms: [charm('digivolve'), charm('dreamTeam'), charm('castAway'), charm('chaosTheory')], charmUpgrades: ['chaosTheory', 'digivolve'] }));
        expect(line(r, 'Digivolve! (Greymon)')?.description).toBe('+50 pts');
        expect(line(r, 'The Dream Team')?.description).toBe('+50 pts');
        expect(line(r, 'Cast Away')?.description).toBe(`+${CHARM_BONUS.castAway} pts`);
        expect(line(calculateScore('cat', tiles('CAT'), gs({ activeCharms: [charm('dreamTeam')] })), 'The Dream Team')).toBeUndefined();
    });
});

describe('reducer', () => {
    test('TARDIS: a second PowerPlay joins the pocket; a third replaces the oldest', () => {
        const a = pp('konamiCode'), b = pp('bigHeadMode'), c = pp('redrum');
        let s = start({ activeCharms: [charm('tardis')], availablePowerPlays: [a] });
        s = gameReducer(s, { type: 'CHOOSE_POWER_PLAY', payload: { powerPlay: b, allOffered: [b] } });
        expect(s.gameState.availablePowerPlays.map(p => p.id)).toEqual(['konamiCode', 'bigHeadMode']);
        s = gameReducer(s, { type: 'CHOOSE_POWER_PLAY', payload: { powerPlay: c, allOffered: [c] } });
        expect(s.gameState.availablePowerPlays.map(p => p.id)).toEqual(['bigHeadMode', 'redrum']);
        const plain = gameReducer(start({ availablePowerPlays: [a] }), { type: 'CHOOSE_POWER_PLAY', payload: { powerPlay: b, allOffered: [b] } });
        expect(plain.gameState.availablePowerPlays.map(p => p.id)).toEqual(['bigHeadMode']);
    });
    test('Demolition Man: freeze up to 20, never under 5 left; thaw pays +50%', () => {
        const dm = pp('demolitionMan');
        const frozen = gameReducer(start({ availablePowerPlays: [dm] }, 40), { type: 'DEMOLITION_FREEZE', payload: { powerPlay: dm } });
        expect(frozen.time).toBe(40 - V.demolitionMax);
        expect(frozen.gameState.availablePowerPlays).toEqual([]);
        const thawed = gameReducer(frozen, { type: 'DEMOLITION_THAW' });
        expect(thawed.time).toBe(20 + 30);
        expect(thawed.gameState.activePowerPlays.demolitionMan).toBeUndefined();
        const low = gameReducer(start({ availablePowerPlays: [dm] }, 12), { type: 'DEMOLITION_FREEZE', payload: { powerPlay: dm } });
        expect(low.time).toBe(V.demolitionKeep);
    });
    test('Click pauses the clock once per level', () => {
        const s = start({ activeCharms: [charm('click')] });
        const once = gameReducer(s, { type: 'CLICK_PAUSE' });
        expect(once.gameState.freezeLeft).toBe(CHARM_BONUS.clickSeconds);
        const again = gameReducer({ ...once, gameState: { ...once.gameState, freezeLeft: 0 } }, { type: 'CLICK_PAUSE' });
        expect(again.gameState.freezeLeft).toBe(0);
        expect(gameReducer(start(), { type: 'CLICK_PAUSE' }).gameState.freezeLeft ?? 0).toBe(0);
    });
    test('Cast Away blocks a shuffle, but not a correct STUCK? call', () => {
        const s = start({ activeCharms: [charm('castAway')], shuffleCount: 3 });
        const payload = { hand: s.hand, tileBag: s.tileBag, isFree: false };
        expect(gameReducer(s, { type: 'PERFORM_SHUFFLE', payload })).toBe(s);
        expect(gameReducer(s, { type: 'PERFORM_SHUFFLE', payload: { ...payload, isFree: true, isFromChallengeWin: true } })).not.toBe(s);
    });
    test('RST Video halves shelf prices and makes restocks free', () => {
        const member = gs({ activeCharms: [charm('rstVideo')] }), plain = gs();
        const a = storeShelf(member, 2, 0), b = storeShelf(plain, 2, 0);
        a.forEach((t, i) => expect(t.price).toBe(Math.ceil(b[i].price / 2)));
        expect(storeRestockCost(member, 3)).toBe(0);
        expect(storeRestockCost(plain, 0)).toBe(VIDEO_STORE.restockBase);
    });
    test("Ricky Bobby and Lara's Idol break by their own rule, with a card", () => {
        const out = snapFragile(gs({ activeCharms: [charm('rickyBobby'), charm('chaosTheory')] }), [{ id: 'rickyBobby', why: 'too slow' }]);
        expect(out.gameState.activeCharms.map(c => c.id)).toEqual(['chaosTheory']);
        expect(out.gameState.shatteredCharms).toContain('rickyBobby');
        expect(JSON.stringify(out.card)).toContain('RICKY BOBBY BROKE');
        expect(FRAGILE.rickyBobbyAbove).toBe(20);
    });
});

describe('The Breakfast Club', () => {
    test('offers the piece that completes a started set first, then pieces that build one', () => {
        const pair = CHARM_SETS.find(s => s.members.length === 2)!;
        const trio = CHARM_SETS.find(s => s.members.length === 3)!;
        const held = [pair.members[0], trio.members[0]];
        const offer = breakfastClubOffer(held, CHARMS_LIST, () => 0.5);
        expect(offer).toHaveLength(3);
        expect(offer[0].id).toBe(pair.members[1]);
        expect(trio.members.slice(1)).toContain(offer[1].id);
        expect(offer.every(c => !held.includes(c.id))).toBe(true);
    });
});

describe('Boggle', () => {
    test('touching squares, tracing and pay', () => {
        expect(boggleNeighbors(0).sort((a, b) => a - b)).toEqual([1, 4, 5]);
        expect(boggleNeighbors(5)).toHaveLength(8);
        expect(canExtend([0], 5)).toBe(true);
        expect(canExtend([0], 2)).toBe(false);
        expect(canExtend([0, 5], 0)).toBe(false);
        const grid = 'CATSXXXXXXXXXXXX'.split('');
        expect(traceWord(grid, 'CATS')).toEqual([0, 1, 2, 3]);
        expect(traceWord(grid, 'TACT')).toBeNull();
        expect([2, 3, 4, 5, 6, 7, 9].map(bogglePoints)).toEqual([0, 40, 70, 120, 200, 300, 300]);
        let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 20; i++) {
            const g = dealBoggle(rand);
            expect(g).toHaveLength(16);
            expect(g.includes('Q')).toBe(false);
            const v = g.filter(l => 'AEIOU'.includes(l)).length;
            expect(v >= 4 && v <= 7).toBe(true);
        }
    });
});
