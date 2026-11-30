// v8.1.0: a big haul shows the rarest item first, then offers to stick the rest on at once.
import { describe, test, expect } from 'vitest';
import { revealOrder, revealRank, REVEAL_CHOICE_FROM, type Step } from '../LockerReveal';
import { FLAIR, yearOf } from '../../data/flair';
import { BOSSES } from '../../data/bosses';

const flair = (tier: 'easy' | 'mid' | 'hard'): Step => ({ kind: 'flair', flair: FLAIR.find(f => f.tier === tier && yearOf(f) === 1)! });
const bling = (tier: 'early' | 'mid' | 'late'): Step => ({ kind: 'bling', boss: BOSSES.find(b => b.tier === tier)!, win: { id: BOSSES.find(b => b.tier === tier)!.id, level: 3, hits: 6, need: 6 } as never });

describe('locker reveal order', () => {
  test('the choice starts at 3 items', () => { expect(REVEAL_CHOICE_FROM).toBe(3); });
  test('the rarest item goes first, the rest keep their order', () => {
    const steps = [bling('early'), flair('easy'), flair('mid'), flair('hard')];
    const out = revealOrder(steps);
    expect(out[0]).toBe(steps[3]);
    expect(out.slice(1)).toEqual([steps[0], steps[1], steps[2]]);
  });
  test('a late boss pin beats a mid sticker; a tie goes to the pin', () => {
    expect(revealOrder([flair('mid'), bling('late')])[0].kind).toBe('bling');
    expect(revealRank(bling('mid'))).toBeGreaterThan(revealRank(flair('mid')));
  });
  test('one item is left alone', () => {
    const s = [flair('easy')];
    expect(revealOrder(s)).toEqual(s);
  });
});
