// v8.0.3: Ditto and Golden Ticket cards show what the charm really paid, upgrades and boosts included.
import { describe, test, expect } from 'vitest';
import { charmCardPay, charmLengthBoostFor } from '../rules';
import { CHARM_BONUS, CHARM_UPGRADE } from '../../config/gameplay';
import { CHARMS_LIST } from '../../data/charms';

describe('charmCardPay', () => {
  test('a plain charm on a short word pays its base', () => {
    expect(charmCardPay(350, { upgraded: false, lengthBoost: true, length: 4, multiplier: 1 })).toEqual({ total: 350, lines: [] });
  });
  test('an upgrade adds its percent', () => {
    const p = charmCardPay(CHARM_BONUS.ditto, { upgraded: true, lengthBoost: true, length: 4, multiplier: 1 });
    expect(p.total).toBe(Math.round(CHARM_BONUS.ditto * (100 + CHARM_UPGRADE.percent) / 100));
    expect(p.lines[0].label).toBe('Upgraded');
  });
  test('upgrade, long word and multiplier each add on the base', () => {
    const base = CHARM_BONUS.goldenTicket, pct = charmLengthBoostFor(6);
    const p = charmCardPay(base, { upgraded: true, lengthBoost: true, length: 6, multiplier: 2 });
    expect(p.total).toBe(base + Math.round(base * CHARM_UPGRADE.percent / 100) + Math.round(base * pct / 100) + base);
    expect(p.lines.map(l => l.icon)).toEqual(['⭐', '📏', '✖️']);
  });
  test('a wiped word (0 means 0) gets no boosts', () => {
    expect(charmCardPay(350, { upgraded: true, lengthBoost: true, length: 8, multiplier: 3, locked: true }).total).toBe(350);
  });
  test('Ditto reads its number from config', () => {
    expect(CHARMS_LIST.find(c => c.id === 'duckHuntCombo')!.description).toContain(`+${CHARM_BONUS.ditto} points`);
  });
});
