// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { setBoostFor, CHARM_SETS, setPayFor } from '../../data/charmSets';

// v8.24.0: a charm that adds to a set you've started glows; one for a set you haven't started stays quiet.
describe('set glow', () => {
  const trio = CHARM_SETS.find(s => s.members.length === 3)!;
  const [a, b, c] = trio.members;
  test('no piece held: nothing', () => expect(setBoostFor(a, [])).toBeNull());
  test('one of three held: builds, and says what it pays', () => {
    expect(setBoostFor(b, [a])).toMatchObject({ kind: 'build', pays: setPayFor(trio, 2) });
  });
  test('two of three held: completes', () => {
    expect(setBoostFor(c, [a, b])).toMatchObject({ kind: 'complete', pays: setPayFor(trio, 3) });
  });
  test('already held: nothing', () => expect(setBoostFor(a, [a])).toBeNull());
  test('a pair: the second piece completes it', () => {
    const pair = CHARM_SETS.find(s => s.members.length === 2);
    if (pair) expect(setBoostFor(pair.members[1], [pair.members[0]])?.kind).toBe('complete');
  });
});
