import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { summarize, type StoredStat } from '../stats';

const ev = (e: Record<string, unknown>): StoredStat => ({ timestamp: 1_800_000_000_000, ...e } as unknown as StoredStat);

describe('charm_use stat (Deep Blue, v8.21.1)', () => {
    it('counts placed words, empty taps, breaks and boss fits', () => {
        const s = summarize([
            ev({ type: 'charm_use', charm: 'deepBlue', level: 2, length: 7, left: 2 }),
            ev({ type: 'charm_use', charm: 'deepBlue', level: 3, length: 0, left: 2 }),
            ev({ type: 'charm_use', charm: 'deepBlue', level: 3, length: 6, left: 1, boss: 'cobraCommander', fits: true }),
            ev({ type: 'charm_use', charm: 'deepBlue', level: 4, length: 5, left: 0, boss: 'magneto', fits: false }),
        ]);
        expect(s.charmUses.deepBlue).toEqual({ placed: 3, none: 1, broke: 1, lengths: [7, 6, 5], boss: 2, fits: 1 });
    });

    it('the Firebase rules allow the event and every field it sends', () => {
        const doc = readFileSync('docs/LEADERBOARD.md', 'utf8');
        expect(doc).toMatch(/\|store\|charm_use\)\$/);
        for (const f of ['charm', 'length', 'left', 'fits', 'boss', 'level']) expect(doc).toContain(`"${f}":`);
    });
});
