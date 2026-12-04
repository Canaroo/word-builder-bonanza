// v8.20.1 (the owner's ask): Sesame Street's letter of the day shows on the board, not only in Gear.
import { describe, test, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PowerPlayTrackers, { sesameStatus } from '../PowerPlayTrackers';
import { CHARM_BONUS } from '../../config/gameplay';
import type { GameState } from '../../types';

const gs = (extra: Partial<GameState> = {}) => ({ activeCharms: [{ id: 'sesameStreet' }], activePowerPlays: {}, log: [], sesameLetter: { letter: 'N', level: 3 }, ...extra }) as unknown as GameState;

describe('Sesame Street on the board', () => {
  test('the chip shows the letter and what it pays', () => {
    const html = renderToStaticMarkup(<PowerPlayTrackers gameState={gs()} onStand={() => {}} />);
    expect(html).toContain('data-testid="sesame-chip"');
    expect(html).toContain('LETTER OF THE DAY · +' + CHARM_BONUS.sesameStreet);
    expect(html).toMatch(/>N</);
  });
  test('an upgrade shows in the amount; no charm, no chip', () => {
    expect(sesameStatus(gs({ charmUpgrades: ['sesameStreet'] }))!.points).toBe(Math.round(CHARM_BONUS.sesameStreet * 1.5));
    expect(sesameStatus(gs({ activeCharms: [] }))).toBeNull();
    expect(renderToStaticMarkup(<PowerPlayTrackers gameState={gs({ activeCharms: [] })} onStand={() => {}} />)).not.toContain('sesame-chip');
  });
});
