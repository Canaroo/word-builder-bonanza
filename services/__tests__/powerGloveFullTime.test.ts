// v8.8.1: while Power Glove is held, words add their full time until the clock passes 75 (normally 60).
import { describe, it, expect } from 'vitest';
import { taxWordTime, wordTaxAboveFor, bonusTime } from '../rules';
import { GAMEPLAY, POWER_GLOVE_FULL_TIME_UNTIL } from '../../config/gameplay';
import { CHARMS_LIST } from '../../data/charms';

const glove = { activeCharms: [{ id: 'powerGlove' }] };

describe('Power Glove: full word time until 75', () => {
  it('moves the half-time line from 60 to 75 only while the glove is held', () => {
    expect(GAMEPLAY.timeBank.overflowAbove).toBe(60);
    expect(POWER_GLOVE_FULL_TIME_UNTIL).toBe(75);
    expect(wordTaxAboveFor(null)).toBe(60);
    expect(wordTaxAboveFor({ activeCharms: [{ id: 'stonks' }] })).toBe(60);
    expect(wordTaxAboveFor(glove)).toBe(75);
  });

  it('the examples in the charm text: a 5-letter word at 70 seconds adds +5 with the glove, +2 without', () => {
    expect(taxWordTime(5, 70)).toBe(2);
    expect(taxWordTime(5, 70, wordTaxAboveFor(glove))).toBe(5);
    expect(taxWordTime(7, 65, wordTaxAboveFor(glove))).toBe(7);
    expect(taxWordTime(5, 80, wordTaxAboveFor(glove))).toBe(2); // over 75 it still halves
    expect(taxWordTime(7, 45)).toBe(7);                          // under 60 nothing changes
  });

  it('charm time keeps the normal 60 line', () => {
    // bonusTime halves above 60 whatever charms are held; the glove only changes word time.
    expect(bonusTime(10, 70, 1)).toBe(5);
  });

  it('the charm text reads its numbers from config', () => {
    const pg = CHARMS_LIST.find(c => c.id === 'powerGlove')!;
    expect(pg.description).toContain(`passes ${POWER_GLOVE_FULL_TIME_UNTIL}`);
    expect(pg.description).toContain(`normally ${GAMEPLAY.timeBank.overflowAbove}`);
  });
});
