// v8.8.2 (the owner's ask): when a Word Ladder rung's clock runs out, the card says you're out and shows a word
// the tiles could have made.
import { describe, it, expect } from 'vitest';
import { ladderMissDetail, ladderAnswers } from '../miniGameRules';

describe('Word Ladder miss', () => {
  it("says you're off the ladder, that the pot is gone, and names a word that would have climbed it", () => {
    expect(ladderMissDetail(6, 1000, 'garden')).toBe("Time ran out on the 6-letter rung, so you're off the ladder and the 1,000 pot is gone. Your tiles could have made GARDEN (6 letters).");
  });
  it('the first rung has no pot to lose', () => {
    expect(ladderMissDetail(3, 0, 'CAT')).toBe("Time ran out on the 3-letter rung, so you're off the ladder. Your tiles could have made CAT (3 letters).");
  });
  it('without a word it still says you are out', () => {
    expect(ladderMissDetail(5, 500, '')).toBe("Time ran out on the 5-letter rung, so you're off the ladder and the 500 pot is gone.");
  });
  it('names a word of the rung length and, when longer, the longest', () => {
    expect(ladderMissDetail(3, 0, 'cot', 'cottage')).toBe("Time ran out on the 3-letter rung, so you're off the ladder. Your tiles could have made COT, or even COTTAGE (7 letters).");
    expect(ladderMissDetail(6, 1000, 'garden', 'garden')).toContain('could have made GARDEN (6 letters).');
  });
  it('picks a word of the rung length (the shortest that climbs it) and the longest', () => {
    expect(ladderAnswers(['tea', 'cot', 'coat', 'cottage', 'at'], 3)).toEqual({ answer: 'COT', longest: 'COTTAGE' });
    expect(ladderAnswers(['coats', 'cottage'], 4)).toEqual({ answer: 'COATS', longest: 'COTTAGE' });
    expect(ladderAnswers(['cat'], 5)).toEqual({ answer: '', longest: '' });
  });
});
