import { describe, expect, test } from 'vitest';
import { finalJeopardyTotal } from '../rules';

// v7.108.2 (the owner's report): the Last Words button showed only the word's points, not word + bet.
describe('finalJeopardyTotal: what the last word pays in all', () => {
  test('a win adds the word and the bet', () => {
    expect(finalJeopardyTotal(12345, 300, 1230, true)).toEqual({ betChange: 1230, total: 1530 });
  });
  test('a miss takes the bet off the word', () => {
    expect(finalJeopardyTotal(12345, 300, 1230, false)).toEqual({ betChange: -1230, total: -930 });
  });
  test('a loss never takes the score below 0', () => {
    expect(finalJeopardyTotal(100, 50, 1000, false)).toEqual({ betChange: -150, total: -100 });
  });
  test('no bet is just the word', () => {
    expect(finalJeopardyTotal(5000, 90, 0, false)).toEqual({ betChange: 0, total: 90 });
  });
  test('score + total is what the run ends with', () => {
    const { total } = finalJeopardyTotal(12345, 300, 1230, true);
    expect(12345 + total).toBe(13875);
  });
});
