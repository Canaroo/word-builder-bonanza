// v7.105.0: plain notices become event cards; their look comes from their words.
import { describe, it, expect } from 'vitest';
import { eventLook } from '../eventLook';

describe('eventLook', () => {
  it('frames time, chains, Golden Rounds and losses by what they say', () => {
    const frozen = eventLook('❄️ Frozen!', "The clock won't move for the first 10 seconds of your next hand.");
    expect(frozen.theme).toBe('ice');
    expect(frozen.title).toBe('Frozen!');
    expect(frozen.hero).toBe('❄️');
    expect(frozen.stat).toEqual({ value: '10', label: 'sec' });
    const chain = eventLook('⛓️ PERFECT 4-CHAIN! ⛓️', "Four 4-letter words in a row! You've earned a massive 444 point bonus!");
    expect(chain.theme).toBe('bronze');
    expect(chain.title).toBe('PERFECT 4-CHAIN!');
    expect(chain.stat).toEqual({ value: '+444', label: 'points' });
    expect(chain.action).toBe('Collect +444');
    const gold = eventLook('🌟 GOLDEN ROUND! 🌟', 'Your streak unlocked a Golden Round: one word, scored big.\n\n- 30-second clock (your time bank waits)\n- No strikes\n- Your word scores in full (charms too), then x2');
    expect(gold.theme).toBe('gold');
    expect(gold.golden).toBe(true);
    expect(gold.stat).toBeUndefined();
    expect(gold.rows.map(r => r.icon)).toEqual(['⏱', '🛡️', '✖']);
    expect(gold.intro).toMatch(/^Your streak unlocked/);
    expect(eventLook("⏰ Time's Up! ⏰", 'It seems the clock was not on your side.').theme).toBe('red');
    // v7.107.1: one plus sign, and a points notice is a gain.
    const catchAll = eventLook("📕 Gotta Catch 'Em All!", 'You caught all five vowels! +300 points and +10 sec on your next hand.');
    expect(catchAll.stat).toEqual({ value: '+300', label: 'points' });
    expect(catchAll.action).toBe('Collect +300');
    expect(catchAll.theme).toBe('green');
  });
  it('uses reward points first, and a quiet look for plain info', () => {
    const r = eventLook('🎉 Nice!', 'Something good happened.', { reward: { points: 250 } });
    expect(r.theme).toBe('green');
    expect(r.stat).toEqual({ value: '+250', label: 'points' });
    const info = eventLook('How it works', 'Read this.');
    expect(info.theme).toBe('arcane');
    expect(info.hero).toBe('📜');
    expect(info.action).toBe('Continue');
    expect(eventLook('🔮 TEX', 'A secret.', null, 'word-bonus').kicker).toBe('Secret word');
  });
});

describe('a zero is not a prize (v8.9.0)', () => {
    it('"worth 0 points" gets no plaque and a plain Continue', () => {
        const look = eventLook('🤡 Wild card!', "Your next hand gets a wild ? tile. It's worth 0 points and only lasts that hand.");
        expect(look.stat).toBeUndefined();
        expect(look.action).toBe('Continue');
    });
});
