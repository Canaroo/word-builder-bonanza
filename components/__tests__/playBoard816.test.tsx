// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { wordFx } from '../../services/juice';
import ShuffleButton from '../ShuffleButton';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const stageWith = (n: number) => {
  const stage = document.createElement('div');
  stage.dataset.testid = 'word-stage';
  for (let i = 0; i < n; i++) {
    const t = document.createElement('div');
    t.className = 'tile-land stage-tile';
    t.innerHTML = `<span data-testid="tile">${'CAT'[i] ?? 'X'}</span>`;
    stage.appendChild(t);
  }
  document.body.appendChild(stage);
  return stage;
};

afterEach(() => { document.body.innerHTML = ''; });

describe('v8.16.0 word feedback (wordFx)', () => {
  it('copies the word tiles into the juice layer, lifting off on a valid word', () => {
    stageWith(3);
    expect(wordFx('valid')).toBe(3);
    const ghosts = document.querySelectorAll('.juice-board .juice-ghost');
    expect(ghosts).toHaveLength(3);
    ghosts.forEach(g => {
      expect(g.classList.contains('juice-ghost-good')).toBe(true);
      expect(g.classList.contains('tile-land')).toBe(false);
      expect(g.querySelector('[data-testid]')).toBeNull(); // copies never shadow the real tiles in tests
    });
    expect(document.querySelectorAll('.juice-board .juice-spark').length).toBeGreaterThan(0);
  });

  it('a long word gets a bigger burst', () => {
    stageWith(3);
    wordFx('valid');
    const small = document.querySelectorAll('.juice-spark').length;
    document.body.innerHTML = '';
    stageWith(3);
    wordFx('valid', { big: true });
    expect(document.querySelectorAll('.juice-spark').length).toBeGreaterThan(small);
  });

  it('a fake word goes red with no sparks', () => {
    stageWith(4);
    expect(wordFx('invalid')).toBe(4);
    expect(document.querySelectorAll('.juice-ghost-bad')).toHaveLength(4);
    expect(document.querySelectorAll('.juice-spark')).toHaveLength(0);
  });

  it('does nothing without a stage', () => {
    expect(wordFx('valid')).toBe(0);
  });
});

describe('v8.16.0 button kinds', () => {
  it('SHUFFLE is an oak choice button, not blue', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => { root.render(<ShuffleButton compact count={2} seconds={5} disabled={false} lowTime={false} timerRef={{ current: null }} onShuffle={() => {}} />); });
    expect(host.querySelector('button')?.getAttribute('data-kind')).toBe('choice');
    act(() => root.unmount());
  });
});
