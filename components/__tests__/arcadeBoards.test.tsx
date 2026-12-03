// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import MiniGameCard from '../MiniGames';
import type { MiniGameId } from '../../types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  (window as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16);
  (window as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
});

// v8.13.0: the eight games of arcade batch 1 open straight onto their new boards (the saved phase skips the intro).
const BOARDS: [MiniGameId, string][] = [
  ['pong', 'pong-board'], ['mole', 'mole-board'], ['darts', 'darts-board'], ['goal', 'goal-board'],
  ['bowl', 'bowl-board'], ['golf', 'golf-board'], ['hoops', 'hoops-board'], ['monte', 'monte-board'],
  // v8.14.0: arcade batch 2.
  ['ringToss', 'ringtoss-board'], ['riff', 'riff-board'], ['striker', 'striker-board'], ['pitStop', 'pit-board'],
  ['coaster', 'coaster-board'], ['seal', 'seal-board'], ['lure', 'lure-board'], ['dial', 'dial-board'],
  ['wire', 'wire-board'], ['nest', 'nest-board'], ['leap', 'leap-board'], ['math', 'math-board'],
  ['dice', 'dice-board'], ['claw', 'claw-board'],
];

describe('arcade boards (v8.13.0)', () => {
  for (const [id, testId] of BOARDS) {
    it(`${id} draws its board, a status strip and fills the card`, () => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const root = createRoot(host);
      act(() => root.render(<MiniGameCard id={id} title={id} saved={{ phase: 'play' }} onSave={() => {}} onDone={() => {}} />));
      const board = host.querySelector(`[data-testid=${testId}]`)!;
      expect(board).not.toBeNull();
      expect(board.className).toContain('arcade-board');
      expect(board.className).toContain('ev-grow');
      expect(host.querySelector('[data-testid=game-hud]')).not.toBeNull();
      act(() => root.unmount());
      host.remove();
    });
  }

  it('Find the Lady deals real cards: the queen of hearts face up first', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<MiniGameCard id="monte" title="Find the Lady" saved={{ phase: 'play' }} onSave={() => {}} onDone={() => {}} />));
    const queen = host.querySelector('[aria-label="The queen"]')!;
    expect(queen.textContent).toContain('Q');
    expect(queen.textContent).toContain('♥');
    expect(host.querySelectorAll('[aria-label="A plain card"]')).toHaveLength(2);
    act(() => root.unmount());
  });
});
