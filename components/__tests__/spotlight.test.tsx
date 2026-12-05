// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import { SPOTLIGHTS, nextSpotlight, spotlightSeen, markSpotlightSeen } from '../Spotlight';
import { DEEP_BLUE } from '../../config/gameplay';

describe('v8.23.0: first-time spotlights', () => {
  beforeEach(() => localStorage.clear());
  test('finds the first tagged element the player has not seen, and skips unknown keys', () => {
    document.body.innerHTML = '<div data-spotlight="notice-head"></div><button data-spotlight="deepBlue"></button><button data-spotlight="pocket"></button>';
    expect(nextSpotlight(document, [])?.key).toBe('deepBlue');
    expect(nextSpotlight(document, ['deepBlue'])?.key).toBe('pocket');
    expect(nextSpotlight(document, ['deepBlue', 'pocket'])).toBeNull();
  });
  test('seen keys are remembered per player and only once', () => {
    markSpotlightSeen('deepBlue'); markSpotlightSeen('deepBlue');
    expect(spotlightSeen()).toEqual(['deepBlue']);
  });
  test('every tap element has a label, and Deep Blue reads its uses from config', () => {
    for (const k of ['pocket', 'deepBlue', 'hold', 'piggy', 'jenga', 'notice-power', 'notice-skill']) expect(SPOTLIGHTS[k]?.text).toBeTruthy();
    expect(SPOTLIGHTS.deepBlue.text).toContain(`${DEEP_BLUE.uses} uses`);
  });
});
