import { describe, it, expect } from 'vitest';
import { SECRET_BONUSES } from '../../data/secretBonuses';
import { powerWordInfo } from '../rules';

// v8.20.2 (the owner's rule): a clue never shows its own word. The Collection shows the hint before a
// find, and the power word heads-up card shows the effect text and prize while the word is still in hand.
const stemOf = (w: string) => w.replace(/(ING|ES|ED|S)$/, '');
const leaks = (word: string, text: string) => {
  // Matched at the start of a word (CAKE in "cakes", not RED in "poured"); word-inside-word puns like
  // "breakfast" for FAST still need a read by eye (see the add-game-content skill).
  const t = text.toUpperCase();
  const stem = stemOf(word);
  const at = (s: string) => new RegExp(`(^|[^A-Z])${s}`).test(t);
  return at(word) || (stem.length >= 3 && at(stem));
};

describe('clues never give away their word', () => {
  const words = SECRET_BONUSES.filter(b => b.word);
  it('no hint contains its word or stem', () => {
    const bad = words.filter(b => leaks(b.word!.toUpperCase(), b.hint ?? '')).map(b => b.word);
    expect(bad).toEqual([]);
  });
  it("no power word's card text or prize contains its word", () => {
    const bad = words.filter(b => b.effect).filter(b => {
      const i = powerWordInfo(b.effect!);
      return leaks(b.word!.toUpperCase(), i.does) || leaks(b.word!.toUpperCase(), i.prize);
    }).map(b => b.word);
    expect(bad).toEqual([]);
  });
  it('every power word and arcade word has a hand-written hint', () => {
    expect(words.filter(b => (b.effect || b.miniGame) && !b.hint?.trim()).map(b => b.word)).toEqual([]);
  });
});
