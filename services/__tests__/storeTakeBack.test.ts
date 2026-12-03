import { describe, it, expect } from 'vitest';
import { takeBackBlock, type StoreLine } from '../../data/videoStore';

const line = (id: string, d: number, at: number) => ({ label: id, d, trade: { id, up: false, buff: false, at } } as unknown as StoreLine);

describe('v8.11.7: take-backs never blocked before Done', () => {
  it("the owner's case: two trade-ins (10 → 14 → 18), one taken back (14), the other still comes back", () => {
    const first = line('a', 4, 10), second = line('b', 4, 14);
    expect(takeBackBlock(first, 18, [])).toBeNull();
    expect(takeBackBlock(second, 14, [])).toBeNull();
  });
  it('works even when seconds were spent elsewhere, as long as the clock stays above 0', () => {
    expect(takeBackBlock(line('a', 4, 10), 5, [])).toBeNull();
    expect(takeBackBlock(line('a', 4, 10), 4, [])).toMatch(/Return a checkout first/);
  });
  it('still refuses a full set of slots or a charm already held', () => {
    expect(takeBackBlock(line('a', 4, 10), 30, [{ id: 'a' }])).toMatch(/already have/);
    expect(takeBackBlock(line('a', 4, 10), 30, [1, 2, 3, 4, 5].map(i => ({ id: `c${i}` })))).toMatch(/slots are full/);
  });
});
