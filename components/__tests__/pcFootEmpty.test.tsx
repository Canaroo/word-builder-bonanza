// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ParchmentRow } from '../ParchmentCard';
import { SetNote } from '../OfferModals';
import { CHARM_SETS } from '../../data/charmSets';

// v8.11.4: a charm offer passes its notes as a fragment, and when both notes are blank the footer must be truly
// empty so `.pc-foot:empty` hides it (it showed as a dark band at the bottom of every plain charm card).
describe('parchment card footer', () => {
  it('renders an empty footer when every note is blank, so CSS can hide it', () => {
    const Blank = () => null;
    const container = document.createElement('div'); document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(<ParchmentRow kind="charm" icon="🛟" name="Test" text="Rules" note={<><Blank /><Blank /></>} />));
    const foot = container.querySelector('.pc-foot');
    expect(foot).not.toBeNull();
    expect(foot!.childNodes.length).toBe(0);
    act(() => root.unmount()); container.remove();
  });

  it('a set note with nothing to say (dropping a lone set piece) leaves the footer empty too (v8.11.5)', () => {
    const id = CHARM_SETS[0].members[0];
    const container = document.createElement('div'); document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(<ParchmentRow kind="charm" icon="🛟" name="Test" text="Rules" note={<><SetNote charmId={id} after={[]} dropping /></>} />));
    expect(container.querySelector('.pc-foot')!.childNodes.length).toBe(0);
    act(() => root.unmount()); container.remove();
  });
});
