// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { burst, popNumber, sparkVectors, pointOf, hit } from '../juice';
import ArcadeButton, { KIND_LOOK } from '../../components/ArcadeButton';
import GameHud from '../../components/GameHud';
import GameIcon from '../../components/GameIcon';
import { GAME_ICONS } from '../../data/gameIcons';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const render = (el: React.ReactElement) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, unmount: () => act(() => root.unmount()) };
};

const setReduced = (on: boolean) => {
  (window as any).matchMedia = (q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} });
};

describe('juice kit (v8.12.0)', () => {
  beforeEach(() => { document.body.innerHTML = ''; setReduced(false); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());

  it('sparks spread all the way round', () => {
    const v = sparkVectors(8, 40, () => 0.5);
    expect(v).toHaveLength(8);
    expect(v.some(p => p.dx > 0)).toBe(true);
    expect(v.some(p => p.dx < 0)).toBe(true);
    expect(v.every(p => Math.hypot(p.dx, p.dy + 10) <= 60)).toBe(true);
  });

  it('a burst draws sparks in one layer and cleans them up', () => {
    expect(burst({ x: 10, y: 20 }, { count: 6 })).toBe(6);
    const layer = document.querySelector('[data-testid=juice-layer]')!;
    expect(layer.querySelectorAll('.juice-spark')).toHaveLength(6);
    vi.advanceTimersByTime(1500);
    expect(layer.querySelectorAll('.juice-spark')).toHaveLength(0);
  });

  it('numbers pop at an element and fade', () => {
    const el = document.createElement('button');
    el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 40, height: 20 } as DOMRect);
    expect(pointOf(el)).toEqual({ x: 120, y: 60 });
    const pop = popNumber(el, '+50', 'good')!;
    expect(pop.textContent).toBe('+50');
    expect(pop.className).toContain('juice-good');
    vi.advanceTimersByTime(1200);
    expect(document.querySelector('.juice-pop')).toBeNull();
  });

  it('reduced motion skips sparks but still shows the number', () => {
    setReduced(true);
    hit({ x: 0, y: 0 }, '−50', 'bad');
    expect(document.querySelectorAll('.juice-spark')).toHaveLength(0);
    expect(document.querySelector('.juice-pop')?.textContent).toBe('−50');
  });
});

describe('button kinds (v8.12.0)', () => {
  it('each kind keeps its meaning', () => {
    expect(KIND_LOOK.main).toEqual({ color: 'yellow', variant: 'solid' });
    expect(KIND_LOOK.go.color).toBe('green');
    expect(KIND_LOOK.risk.color).toBe('red');
    expect(KIND_LOOK.choice.color).toBe('oak');
    expect(KIND_LOOK.link.variant).toBe('text');
  });

  it('a kind overrides colour and variant', () => {
    const { host, unmount } = render(<><ArcadeButton kind="choice" color="pink">Higher</ArcadeButton><ArcadeButton kind="quiet">Skip</ArcadeButton></>);
    const [a, b] = host.querySelectorAll('button');
    expect(a.dataset.kind).toBe('choice');
    expect(a.className).toContain('enamel-btn');
    expect(a.className).not.toContain('e0679f');
    expect(b.className).toContain('ring-2');
    expect(b.className).not.toContain('enamel-btn');
    unmount();
  });
});

describe('game HUD (v8.12.0)', () => {
  it('shows the value, whole seconds and a draining bar', () => {
    const { host, unmount } = render(<GameHud ms={7200} total={10000} warnBelow={3000}><span>+120</span></GameHud>);
    const hud = host.querySelector('[data-testid=game-hud]')!;
    expect(hud.textContent).toContain('+120');
    expect(hud.querySelector('[role=timer]')!.getAttribute('aria-label')).toBe('8 seconds left');
    expect((hud.querySelector('.gh-bar > span') as HTMLElement).style.width).toBe('72%');
    expect(hud.className).not.toContain('gh-warn');
    unmount();
  });

  it('turns to a warning under the line', () => {
    const { host, unmount } = render(<GameHud ms={900} total={10000} warnBelow={3000}><span>+0</span></GameHud>);
    expect(host.querySelector('.game-hud')!.className).toContain('gh-warn');
    expect(host.querySelector('[role=timer]')!.getAttribute('aria-label')).toBe('1 second left');
    unmount();
  });
});

describe('game icons (v8.12.0)', () => {
  it('every icon is real SVG drawn in the text colour', () => {
    const names = Object.keys(GAME_ICONS);
    expect(names.length).toBeGreaterThanOrEqual(40);
    for (const n of names) expect(GAME_ICONS[n as keyof typeof GAME_ICONS]).toMatch(/fill="currentColor"/);
  });

  it('is decorative unless it has a label', () => {
    const { host, unmount } = render(<><GameIcon name="duck" /><GameIcon name="trophy-cup" label="Trophy" /></>);
    const [a, b] = host.querySelectorAll('svg');
    expect(a.getAttribute('aria-hidden')).toBe('true');
    expect(b.getAttribute('role')).toBe('img');
    expect(b.getAttribute('aria-label')).toBe('Trophy');
    unmount();
  });
});
