// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import GambleCard, { GAMBLE_CARD_IDS } from '../GambleCard';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  (window as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16);
  (window as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
});

// v8.15.0: the gamble cards share one template. These open on a picture that fills the card (.gb-stage on an
// .arcade-board with ev-grow), and say their rules as chips or a parchment line.
const STAGED = ['letsMakeADeal', 'dealOrNoDeal', 'noWhammies', 'minesweeper', 'priceIsRight', 'psychicFriends', 'draftDay',
  'cardSharks', 'plinko', 'hotTubTimeMachine', 'wildcard', 'shakeItLikeAPolaroid', 'warioWarp', 'missionImpossible',
  'fifthGrader', 'chickenDinner', 'fortunesFavor'];

const render = (id: string) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const hand = [...'TOURSAEP'].map((letter, i) => ({ id: `t${i}`, letter, points: 1 }));
  act(() => root.render(<GambleCard id={id} icon="🎲" name={id} onResolve={() => {}} hand={hand as any} saved={{}} onSave={() => {}} extra={{ clock: 40, level: 3 }} />));
  return { host, done: () => { act(() => root.unmount()); host.remove(); } };
};

describe('gamble card template (v8.15.0)', () => {
  it('every staged id is a real gamble card', () => {
    for (const id of STAGED) expect(GAMBLE_CARD_IDS).toContain(id);
  });
  for (const id of STAGED) {
    it(`${id} draws a stage that fills the card, with its rules`, () => {
      const { host, done } = render(id);
      const stage = host.querySelector('.gb-stage')!;
      expect(stage).not.toBeNull();
      expect(stage.className).toContain('arcade-board');
      expect(stage.className).toContain('ev-grow');
      expect(host.querySelector('.ev-chips, .gb-rule')).not.toBeNull();
      done();
    });
  }
  it('no gamble card uses a neon pink button any more', () => {
    for (const id of GAMBLE_CARD_IDS) {
      const { host, done } = render(id);
      for (const b of host.querySelectorAll('button')) expect(b.className).not.toMatch(/neon-pink|ff2d95/);
      done();
    }
  });
});
