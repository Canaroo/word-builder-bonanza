// ♟️ Deep Blue (v8.21.0): picks the word the charm plays for you. Pure, so it can be tested.
import { assignTilesToWord } from './rackMatch';
import type { Tile } from '../types';

export interface AutoWordPick {
    word: string;
    /** Indexes into the tiles passed in, in word order. */
    indexes: number[];
    /** False when a boss rule was given and no word followed it (the plain longest word was picked). */
    fitsBoss: boolean;
}

/** Wild "?" tiles (Static, the Joker's wild tile) stay the player's to spend. */
export const autoWordUsable = (t: Tile | null | undefined): t is Tile => !!t && !t.wild && t.collector !== 'static' && t.letter !== '?';

/**
 * The longest word in `words` the usable tiles can spell; on a tie the one that scores the most. With a boss
 * rule, the longest word that follows it when there is one, else the plain pick. Words in `exclude` (secret
 * and power words) are never picked. Null when nothing of `minLength`+ letters can be spelled.
 */
export const pickAutoWord = (
    words: readonly string[],
    tiles: readonly (Tile | null)[],
    opts: { exclude?: ReadonlySet<string>; minLength?: number; score?: (word: string, tiles: Tile[]) => number; boss?: (word: string, tiles: Tile[]) => boolean } = {},
): AutoWordPick | null => {
    const letters = tiles.map(t => (autoWordUsable(t) ? t.letter : null));
    const min = opts.minLength ?? 3;
    const options: { word: string; indexes: number[]; score: number; boss: boolean }[] = [];
    for (const raw of words) {
        const word = raw.toUpperCase();
        if (word.length < min || opts.exclude?.has(word)) continue;
        const indexes = assignTilesToWord(word, letters);
        if (!indexes) continue;
        const used = indexes.map(i => tiles[i]!);
        options.push({ word, indexes, score: opts.score?.(word, used) ?? 0, boss: opts.boss ? opts.boss(word, used) : true });
    }
    if (!options.length) return null;
    const best = (list: typeof options) => [...list].sort((a, b) => b.word.length - a.word.length || b.score - a.score || (a.word < b.word ? -1 : 1))[0];
    const fitting = options.filter(o => o.boss);
    const pick = fitting.length ? best(fitting) : best(options);
    return { word: pick.word, indexes: pick.indexes, fitsBoss: fitting.length > 0 };
};
