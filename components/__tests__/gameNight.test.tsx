// @vitest-environment jsdom
// v7.101.0 / v7.102.0: the Game Night start screen logo and the parchment cards.
import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import LogoRack, { FAN_CHARM_IDS } from '../LogoRack';
import { ParchmentRow, kindFor, typeLineFor } from '../ParchmentCard';
import { CHARMS_LIST } from '../../data/charms';
import { POWER_PLAYS_LIST, INSTANT_POWER_PLAY_IDS, TIME_CARD_IDS } from '../../data/powerPlays';

let root: Root | null = null; let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const render = (el: React.ReactElement) => {
  if (!root) { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); }
  act(() => root!.render(el));
  return { container: host!, rerender: (e: React.ReactElement) => act(() => root!.render(e)) };
};

describe('the logo rack (v7.101.0)', () => {
  it('spells WORD NERD in tiles in front of the fan, and names the game for screen readers', () => {
    const { container } = render(<LogoRack />);
    expect(container.querySelector('h1')?.textContent).toBe('Word Nerd');
    const rows = [...container.querySelectorAll('.logo-rack > div')].map(r => [...r.querySelectorAll('.rack-tile i')].map(i => i.textContent).join(''));
    expect(rows).toEqual(['WORD', 'NERD']);
    // The rack is drawn after the fan and its class keeps it in front (z-index 7 in index.css).
    const fan = container.querySelector('[data-testid="logo-fan"]')!;
    expect(fan.compareDocumentPosition(container.querySelector('.logo-rack')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('fans five real charms', () => {
    for (const id of FAN_CHARM_IDS) expect(CHARMS_LIST.some(c => c.id === id)).toBe(true);
    const { container } = render(<LogoRack />);
    expect(container.querySelectorAll('[data-testid="logo-fan"] .pcard')).toHaveLength(5);
  });
});

describe('parchment cards (v7.102.0)', () => {
  it('frames each kind of item', () => {
    expect(kindFor(CHARMS_LIST.find(c => c.id === 'stonks')!, false)).toBe('charm');
    expect(kindFor(CHARMS_LIST.find(c => c.breaks)!, false)).toBe('fragile');
    const time = POWER_PLAYS_LIST.find(p => TIME_CARD_IDS.has(p.id))!;
    const instant = POWER_PLAYS_LIST.find(p => INSTANT_POWER_PLAY_IDS.has(p.id) && !TIME_CARD_IDS.has(p.id))!;
    const pocket = POWER_PLAYS_LIST.find(p => !INSTANT_POWER_PLAY_IDS.has(p.id) && !TIME_CARD_IDS.has(p.id))!;
    expect(kindFor(time, true)).toBe('time');
    expect(kindFor(instant, true)).toBe('instant');
    expect(kindFor(pocket, true)).toBe('powerPlay');
    expect(typeLineFor(instant, 'instant')).toEqual(['PowerPlay', 'Fires on pick']);
  });
  it('shows the rules, fine print and flavor, and is a button only when it can be picked', () => {
    const c = CHARMS_LIST.find(x => x.finePrint)!;
    const { container, rerender } = render(<ParchmentRow kind="charm" icon={c.icon} name={c.name} text={c.description} fine={c.finePrint} flavor={c.flavorText} />);
    expect(container.textContent).toContain(c.description);
    expect(container.querySelector('[data-testid="fine-print"]')?.textContent).toBe(c.finePrint);
    expect(container.querySelector('.pc-flavor')?.textContent).toBe(c.flavorText);
    expect(container.querySelector('button')).toBeNull();
    rerender(<ParchmentRow kind="charm" icon={c.icon} name={c.name} text={c.description} onClick={() => {}} compact />);
    expect(container.querySelector('button.pcard')).toBeTruthy();
    expect(container.querySelector('.pc-flavor')).toBeNull();
  });
});
