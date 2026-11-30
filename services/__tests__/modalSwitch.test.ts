import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

// v7.109.2 (the owner's crash on a fresh run): a new `case` slotted into a stacked group made every heads-up card fall
// through into the boss intro. A case that renders its own card must never sit right under another case label.
describe('renderModal switch', () => {
  test('the boss intro is not stacked under another case', () => {
    const src = readFileSync('services/screens/GameScreenView.tsx', 'utf8');
    expect(src).not.toMatch(/case '[a-z-]+':\s*\n\s*case 'boss-intro':/);
  });
  test('heads-up and genre-up still share the heads-up card', () => {
    const src = readFileSync('services/screens/GameScreenView.tsx', 'utf8');
    expect(src).toMatch(/case 'heads-up':\s*\n\s*case 'genre-up':/);
  });
});
