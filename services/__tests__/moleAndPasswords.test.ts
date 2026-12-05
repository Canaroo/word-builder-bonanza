import { describe, test, expect } from 'vitest';
import { MINI_GAME_VALUES as M } from '../../config/gameplay';
import { MINI_GAMES } from '../../data/miniGames';
import { GATE_PASSWORDS, RECENT_PASSWORDS, gatePassword } from '../../data/gates';

describe('v8.22.0: Whac-A-Mole is harder', () => {
  test('moles stay up and pop faster than before, and 1 in 5 is a bad mole', () => {
    expect(M.mole.upMs + M.mole.upExtraMs).toBeLessThan(1100);
    expect(M.mole.upMs).toBeLessThan(800);
    expect(M.mole.spawnMs + M.mole.spawnExtraMs).toBeLessThan(760);
    expect(M.mole.badChance).toBe(0.2);
  });
  test('the rules warn about the bad mole', () => {
    expect(MINI_GAMES.mole.rules).toMatch(/bad mole/);
    expect(MINI_GAMES.mole.rules).toMatch(/game's over/);
  });
});

describe('v8.22.0: more Password Gate passwords', () => {
  test('over 300 passwords, all different, and a player sees them all before a repeat', () => {
    expect(GATE_PASSWORDS.length).toBeGreaterThanOrEqual(300);
    expect(new Set(GATE_PASSWORDS).size).toBe(GATE_PASSWORDS.length);
    expect(RECENT_PASSWORDS).toBe(GATE_PASSWORDS.length - 1);
    const recent: string[] = [];
    for (let i = 0; i < GATE_PASSWORDS.length; i++) recent.push(gatePassword({ recent }));
    expect(new Set(recent).size).toBe(GATE_PASSWORDS.length);
  });
});
