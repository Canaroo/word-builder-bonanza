// @vitest-environment jsdom
// v8.20.0 (the owner's ask): covered squares are a silver foil the player rubs off. jsdom has no canvas,
// so here a click reveals at once (the fallback a keyboard press uses too).
import { describe, test, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { readFileSync } from 'fs';
import { createRoot, type Root } from 'react-dom/client';
import ScratchCard, { FOIL_CLEAR } from '../ScratchCard';
import type { ScratchPrize } from '../../services/scratch';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const squares: ScratchPrize[] = [
  { kind: 'points', amount: 100 }, { kind: 'time', amount: 10 }, { kind: 'skull' },
  { kind: 'shuffle', amount: 2 }, { kind: 'points', amount: 300 }, { kind: 'challenge', amount: 1 },
  { kind: 'time', amount: 5 }, { kind: 'skull' }, { kind: 'points', amount: 200 },
];
let root: Root | null = null; let host: HTMLDivElement;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; });
const mount = (el: React.ReactElement) => { host = document.createElement('div'); document.body.appendChild(host); act(() => { root = createRoot(host); root.render(el); }); };

describe('scratch-off foil (v8.20.0)', () => {
  test('every covered square has a foil; a revealed one loses it', () => {
    mount(<ScratchCard level={1} squares={squares} onDone={() => {}} />);
    expect(host.querySelectorAll('[data-testid="scratch-foil"]')).toHaveLength(9);
    act(() => (host.querySelectorAll('[data-testid="scratch-square"]')[0] as HTMLButtonElement).click());
    expect(host.querySelectorAll('[data-testid="scratch-foil"]')).toHaveLength(8);
    expect(host.textContent).toContain("YOU'RE HOLDING");
  });
  test('a saved card comes back with its scratched squares uncovered', () => {
    mount(<ScratchCard level={1} squares={squares} saved={{ opened: [4] }} onDone={() => {}} />);
    expect(host.querySelectorAll('[data-testid="scratch-foil"]')).toHaveLength(8);
  });
  test('the reveal needs a fair share of the silver rubbed off', () => {
    expect(FOIL_CLEAR).toBeGreaterThanOrEqual(0.3);
    expect(FOIL_CLEAR).toBeLessThanOrEqual(0.6);
  });
  test('Shuffles has its own colour on the Time Earned bar, not the yellow next to Words', () => {
    const src = readFileSync('services/screens/GameOverScreen.tsx', 'utf8');
    const row = src.split('\n').find(l => l.includes("key: 'shuffles'"))!;
    expect(row).not.toMatch(/yellow|#d8b26a/);
  });
});
