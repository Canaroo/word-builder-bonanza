// @vitest-environment jsdom
// v8.4.0: game cards answer the first tap, and Gump Luck shows its own result (no repeat "You got" card).
import { describe, test, expect } from 'vitest';
import { GUARDLESS_MODALS } from '../ModalTapGuard';
import { prizeFor } from '../../services/rules';
import { POWER_PLAY_VALUES as V } from '../../config/gameplay';

describe('Gump Luck', () => {
  test('gamble cards have no READ ME tap guard', () => { expect(GUARDLESS_MODALS.has('gamble')).toBe(true); });
  test('explainer cards keep it', () => { expect(GUARDLESS_MODALS.has('info')).toBe(false); expect(GUARDLESS_MODALS.has('minigame')).toBe(false); });
  test('the box shows the points the level really pays', () => { expect(prizeFor(V.gumpLuckPoints, 6)).toBeGreaterThan(V.gumpLuckPoints); });
});
