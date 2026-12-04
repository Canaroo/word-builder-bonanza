// v8.19.2 (the owner's call): the full "POWER WORD IN THIS HAND!" card shows once per power word per run; after that
// the same word only gets the yellow notice in the rail. The rule lives in GameScreen's heads-up effect.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, '../screens/GameScreen.tsx'), 'utf8');

describe('power word heads-up once per run (v8.19.2)', () => {
  it('keys the card on the power word, not only the level', () => {
    expect(src).toContain('const key = `pw_${powerHint.id}`;');
    expect(src).toContain('if (seen[key] !== undefined) {');
    expect(src).toContain('headsUp: { ...seen, power: hintLevel, [key]: hintLevel }');
  });
});
