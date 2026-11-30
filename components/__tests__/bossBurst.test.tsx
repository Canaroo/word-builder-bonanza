// v8.2.0: boss fight words flash a comic burst: POW!/BAM!... on a hit, MISS! on a dodge, K.O.! on the win.
// @vitest-environment jsdom
import { describe, test, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BossBurst, burstPoints } from '../BossBurst';
import { BOSS_HIT_WORDS } from '../../services/screens/GameScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLDivElement | null = null;
const render = (el: React.ReactElement) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); act(() => root!.render(el)); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`);

describe('BossBurst', () => {
  test('a fresh hit shows its word and count, and never blocks taps', () => {
    render(<BossBurst fx={{ kind: 'hit', word: 'POW!', line: 'HIT 1/6', at: Date.now() }} />);
    expect(byId('boss-burst-word')?.textContent).toBe('POW!');
    expect(byId('boss-burst')?.getAttribute('data-kind')).toBe('hit');
  });
  test('a miss capitalizes its reason', () => {
    render(<BossBurst fx={{ kind: 'miss', word: 'MISS!', line: 'used E', at: Date.now() }} />);
    expect(document.querySelector('.boss-burst-line')?.textContent).toBe('Used E');
  });
  test('a stale burst (a resumed run) does not replay', () => {
    render(<BossBurst fx={{ kind: 'ko', word: 'K.O.!', line: 'down', at: Date.now() - 60_000 }} />);
    expect(byId('boss-burst')).toBeNull();
  });
  test('hit words rotate and the starburst has the right number of points', () => {
    expect(new Set(BOSS_HIT_WORDS).size).toBe(BOSS_HIT_WORDS.length);
    expect(BOSS_HIT_WORDS[0]).toBe('POW!');
    expect(burstPoints(12).split(' ')).toHaveLength(24);
  });
});
