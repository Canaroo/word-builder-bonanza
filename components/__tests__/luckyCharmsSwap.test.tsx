// @vitest-environment jsdom
// v8.19.1 (the owner): Lucky Charms never bumps a random charm out. With full slots the player taps the charm to
// swap out, or keeps theirs; with an open slot it just equips.
import { describe, it, expect, beforeAll } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import GambleCard from '../GambleCard';
import type { GambleResult } from '../GambleCard';
import { CHARMS_LIST } from '../../data/charms';
import { CHARM_SLOTS } from '../../config/gameplay';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => { (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} }); });

const plain = CHARMS_LIST.filter(c => c.effectType !== 'selection');
const drawn = plain[0];
const held = plain.slice(1, 1 + CHARM_SLOTS).map(c => c.id);

const open = (heldIds: string[], extra: Record<string, unknown> = {}) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const results: GambleResult[] = [];
  const saved: Record<string, unknown> = { phase: 'out' };
  const draw = () => root.render(<GambleCard id="luckyCharms" icon="🍀" name="Lucky Charms" onResolve={r => results.push(r)} saved={saved} onSave={(k, v) => { saved[k] = v; act(draw); }} extra={{ charmId: drawn.id, heldCharmIds: heldIds, charmUpgrades: [held[1]], ...extra }} />);
  act(draw);
  const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
  return { host, q, results, done: () => { act(() => root.unmount()); host.remove(); } };
};

describe('Lucky Charms swap choice (v8.19.1)', () => {
  it('with full slots, nothing is bumped until the player picks', () => {
    const c = open(held);
    expect(c.q('[data-testid="lucky-swap"]')).not.toBeNull();
    expect(c.host.querySelectorAll('[data-testid="lucky-drop"]').length).toBe(CHARM_SLOTS);
    expect(c.host.textContent).toContain('⭐ UPGRADED');
    expect(c.q('[data-testid="lucky-swap-go"]')).toBeNull();
    act(() => (c.host.querySelectorAll('[data-testid="lucky-drop"]')[2] as HTMLElement).click());
    act(() => c.q('[data-testid="lucky-swap-go"]')!.click());
    expect(c.results[0].charm).toEqual({ id: drawn.id, replaceId: held[2] });
    c.done();
  });
  it('keep my charms equips nothing and closes the card', () => {
    const c = open(held);
    act(() => c.q('[data-testid="lucky-keep"]')!.click());
    expect(c.results[0].charm).toBeUndefined();
    expect(c.results[0].shown).toBe(true);
    c.done();
  });
  it('with an open slot it just equips', () => {
    const c = open(held.slice(0, 2));
    expect(c.q('[data-testid="lucky-swap"]')).toBeNull();
    act(() => (c.host.querySelector('button') as HTMLElement).click());
    expect(c.results[0].charm).toEqual({ id: drawn.id, replaceId: undefined });
    c.done();
  });
});
