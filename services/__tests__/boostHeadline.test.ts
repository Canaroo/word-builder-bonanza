import { describe, it, expect } from 'vitest';
import { boostHeadline } from '../rules';

// v8.14.0: the result card's headline (and its "Take N" button) shows the level-boosted prize.
describe('boostHeadline', () => {
  it('swaps the listed amount with or without a plus', () => {
    expect(boostHeadline('TAKE 60 POINTS!', 60, 80)).toBe('TAKE 80 POINTS!');
    expect(boostHeadline('+300 POINTS', 300, 450)).toBe('+450 POINTS');
    expect(boostHeadline('TAKE A BOW! +250', 250, 300)).toBe('TAKE A BOW! +300');
  });
  it('handles thousands and leaves other numbers alone', () => {
    expect(boostHeadline('+1,500 POINTS', 1500, 2250)).toBe('+2,250 POINTS');
    expect(boostHeadline('3 WHOPPERS: +600', 600, 800)).toBe('3 WHOPPERS: +800');
    expect(boostHeadline('+1600', 600, 800)).toBe('+1600');
    expect(boostHeadline('NICE SHOT!', 60, 80)).toBe('NICE SHOT!');
  });
});
