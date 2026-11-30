// @vitest-environment jsdom
// v8.3.0: one card closes the run: why it ended, Last Words, Final Jeopardy and the quote.
import { describe, test, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import RunOverCard, { RUN_OVER_QUOTES } from '../RunOverCard';

const html = (ending: React.ComponentProps<typeof RunOverCard>["ending"]) => renderToString(<RunOverCard ending={ending} onClose={() => {}} />).replace(/<!-- -->/g, "");

describe('RunOverCard', () => {
  test('a won bet shows the word, both amounts, the sum, the total and the quote', () => {
    const h = html({ reason: 'time', lastWords: { word: 'ZEE', points: 171, bet: 890, won: true, betChange: 890, category: '5+ LETTERS', total: 1061 } });
    expect(h).toContain('ZEE');
    expect(h).toContain('+171');
    expect(h).toContain('+890');
    expect(h).toContain('+1,061');
    expect(h).toContain('Take +1,061');
    expect(h).toContain('Mic dropped.');
    expect(h).toContain('so are the points of our lives');
  });
  test('a missed bet with no word says why, the cost and a word that fit', () => {
    const h = html({ reason: 'time', lastWords: { points: 0, bet: 620, won: false, betChange: -620, category: 'B, C, M OR P', fitWord: 'EXACT', timedOut: true, total: -620 } });
    expect(h).toContain('clock ran out on B, C, M OR P');
    expect(h).toContain('EXACT');
    expect(h).toContain('Accept −620');
    expect(h).not.toContain('No last words this time');
  });
  test('strikes with no Last Words: the strike quote and a plain button, no plaque', () => {
    const h = html({ reason: 'strikes' });
    expect(h).toContain("Three Strikes, You");
    expect(h).toContain(RUN_OVER_QUOTES.strikes.slice(1, 30));
    expect(h).toContain('See your score');
    expect(h).not.toContain('last words</');
  });
});
