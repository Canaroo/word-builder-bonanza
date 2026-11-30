import { describe, expect, test } from 'vitest';
import { insertCoinStatus } from '../rules';
import { CHARM_BONUS } from '../../config/gameplay';
import { maxStrikesFor } from '../screens/GameScreen';

// v7.108.4 (a player thought Insert Coin wasn't working): its progress is now shown, from one helper.
describe('Insert Coin progress', () => {
  test('counts toward the 4th strike first', () => {
    const s = insertCoinStatus({ charmUses: {}, flawlessScore: 342 });
    expect(s).toMatchObject({ uses: 0, goal: CHARM_BONUS.insertCoinFirst, have: 342, next: 4, maxed: false });
    expect(s.label).toBe(`🪙 342/${CHARM_BONUS.insertCoinFirst.toLocaleString()}`);
  });
  test('then toward the 5th', () => {
    const s = insertCoinStatus({ charmUses: { strikeBank: 1 }, flawlessScore: 120 });
    expect(s).toMatchObject({ uses: 1, goal: CHARM_BONUS.insertCoinSecond, have: 120, next: 5 });
  });
  test('maxed at two extra strikes', () => {
    expect(insertCoinStatus({ charmUses: { strikeBank: 2 }, flawlessScore: 5000 })).toMatchObject({ maxed: true, label: 'MAX 5' });
  });
  test('never shows more than the goal', () => {
    expect(insertCoinStatus({ charmUses: {}, flawlessScore: 9999 }).pct).toBe(100);
  });
  test('the strikes it unlocks are the strikes the run allows', () => {
    expect(maxStrikesFor({ charmUses: {} })).toBe(3);
    expect(maxStrikesFor({ charmUses: { strikeBank: 1 } })).toBe(4);
    expect(maxStrikesFor({ charmUses: { strikeBank: 2 } })).toBe(5);
  });
});
