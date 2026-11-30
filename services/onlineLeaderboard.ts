// Online leaderboard on Firebase Realtime Database, over its plain REST API (fetch + JSON).
// No Firebase SDK or live socket: just the same web requests a browser makes when it opens the
// database URL, which work on networks where the SDK's websocket is slow or blocked.
import { IdCardStats, LeaderboardEntry, PlayerFlair } from '../types';
import { cosmeticById } from '../data/cosmetics';
import { flairById, flairFromBadge, flairBadgeId } from '../data/flair';
import { bossById } from '../data/bosses';
import { BOSSES } from '../data/bosses';

const LEADERBOARD_PATH = 'leaderboard';
/** A Daily Run's board for one game day (v7.30), e.g. daily/2026-11-09. */
export const dailyPath = (key: string): string => `daily/${key}`;
export const TOP_N = 50;
const TIMEOUT_MS = 8000;

const env = import.meta.env;
const databaseURL = String(env.VITE_FIREBASE_DATABASE_URL ?? '').replace(/\/+$/, '');

/** Online play is on when the database is configured and VITE_LEADERBOARD isn't "local". */
export const isOnlineLeaderboardEnabled = (): boolean =>
    env.VITE_LEADERBOARD !== 'local' && !!databaseURL;

/** A failed online request, with a short reason the board can show ("timed out", "permission denied"). */
export class LeaderboardError extends Error {
    constructor(public reason: string, public status = 0) {
        super(`Online leaderboard: ${reason}`);
    }
}

const request = async (path: string, init?: RequestInit): Promise<any> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res: Response;
    try {
        res = await fetch(`${databaseURL}/${path}`, { ...init, signal: controller.signal });
    } catch (e) {
        throw new LeaderboardError(controller.signal.aborted ? 'timed out' : 'no connection');
    } finally {
        clearTimeout(timer);
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new LeaderboardError(String(body?.error ?? `error ${res.status}`).toLowerCase(), res.status);
    return body;
};

const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), max) : 0);
const cardWord = (v: unknown) => (typeof v === 'string' && /^[A-Z]{1,15}$/.test(v) ? v : '');

/** A posted ID card snapshot, or undefined if it's missing or malformed. */
export const toCard = (c: any): IdCardStats | undefined => {
    if (!c || typeof c !== 'object' || typeof c.runs !== 'number') return undefined;
    return {
        runs: count(c.runs, 1_000_000), best: count(c.best, 10_000_000), avg: count(c.avg, 10_000_000),
        level: Math.max(1, count(c.level, 9999)), word: cardWord(c.word), wordScore: count(c.wordScore, 10_000_000),
        longest: cardWord(c.longest), secrets: count(c.secrets, 999),
    };
};

export const toEntry = (id: string, row: any): LeaderboardEntry | null => {
    const ms = typeof row?.timestamp === 'number' ? row.timestamp
        : typeof row?.date === 'number' ? row.date
        : Date.parse(String(row?.date ?? ''));
    if (typeof row?.name !== 'string' || typeof row?.score !== 'number') return null;
    return {
        id, name: row.name, score: row.score, date: Number.isFinite(ms) ? new Date(ms).toISOString() : '',
        // Bling is only shown if it's a real item (anything else in the database is ignored).
        badge: flairFromBadge(row.badge) ? flairBadgeId(flairFromBadge(row.badge)!.id) : cosmeticById(row.badge)?.kind === 'badge' ? row.badge : null,
        title: cosmeticById(row.title)?.kind === 'title' ? row.title : null,
        streak: Number.isInteger(row.streak) && row.streak > 0 ? Math.min(row.streak, 9999) : 0,
        bosses: Number.isInteger(row.bosses) && row.bosses > 0 ? Math.min(row.bosses, BOSSES.length) : 0,
        card: toCard(row.card),
        daily: row.daily === true,
        // v7.110.0: what's in their locker (missing on older scores).
        ...(typeof row.flair === 'string' ? { flair: idList(row.flair, id => !!flairById(id)) } : {}),
        ...(typeof row.bling === 'string' ? { bling: idList(row.bling, id => !!bossById(id)) } : {}),
    };
};

/** A comma-joined id list from the database, known ids only, no repeats. */
const idList = (v: string, known: (id: string) => boolean): string[] => [...new Set(v.split(',').filter(known))];

/** Top scores, highest first. */
const list = async (path: string = LEADERBOARD_PATH): Promise<LeaderboardEntry[]> => {
    const data = await request(`${path}.json?orderBy=%22score%22&limitToLast=${TOP_N}`);
    const rows = Object.entries(data ?? {})
        .map(([id, row]) => toEntry(id, row))
        .filter((e): e is LeaderboardEntry => e !== null);
    return rows.sort((a, b) => b.score - a.score).map((e, i) => ({ ...e, rank: i + 1 }));
};

/**
 * The most recently submitted scores, newest first (v7.39.6, the Recent board). It asks the
 * database for the newest 50 by timestamp; until the rules index `timestamp` (".indexOn"), that
 * query is refused, so it reads the whole board and sorts it here instead (small enough for now).
 */
const listRecent = async (path: string = LEADERBOARD_PATH): Promise<LeaderboardEntry[]> => {
    let data: unknown;
    try {
        data = await request(`${path}.json?orderBy=%22timestamp%22&limitToLast=${TOP_N}`);
    } catch (e) {
        if (!(e instanceof LeaderboardError && e.status === 400)) throw e;
        data = await request(`${path}.json`);
    }
    const time = (e: LeaderboardEntry) => Date.parse(e.date) || 0;
    return Object.entries(data ?? {})
        .map(([id, row]) => toEntry(id, row))
        .filter((e): e is LeaderboardEntry => e !== null)
        .sort((a, b) => time(b) - time(a))
        .slice(0, TOP_N)
        .map((e, i) => ({ ...e, rank: i + 1 }));
};

/**
 * Writes { name, score, timestamp } plus the player's badge, title, streak, Boss Bling count, ID card
 * snapshot and locker (flair and Boss Bling ids), and returns the new entry's id. If the database rules
 * reject the extra fields, it tries again without the newest ones (the locker, the card, then the Boss
 * Bling count, for rules not updated yet),
 * then with the score alone, so nothing is lost.
 */
const submit = async (name: string, score: number, flair?: PlayerFlair, path: string = LEADERBOARD_PATH): Promise<string> => {
    // The server fills in the timestamp, so the rules can check it against its own clock.
    const base = { name, score, timestamp: { '.sv': 'timestamp' } };
    const extras: Record<string, unknown> = {};
    if (flair?.badge) extras.badge = flair.badge;
    if (flair?.title) extras.title = flair.title;
    if (flair?.streak) extras.streak = flair.streak;
    if (flair?.bosses) extras.bosses = flair.bosses;
    if (flair?.card) extras.card = flair.card;
    if (flair?.daily) extras.daily = true;
    if (flair?.flair?.length) extras.flair = flair.flair.join(',');
    if (flair?.bling?.length) extras.bling = flair.bling.join(',');
    const post = (body: object) => request(`${path}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    // Only a rules rejection is worth retrying with fewer fields.
    const rejected = (e: unknown) => e instanceof LeaderboardError && (e.status === 400 || e.status === 401 || e.status === 403);
    // Newest fields first, so rules that predate them still get everything else: the locker (flair, bling
    // and a worn flair badge, v7.110), daily, card, bosses.
    const { flair: _f, bling: _b, ...withoutLocker } = extras;
    const lockerless = String(withoutLocker.badge ?? '').startsWith('f_') ? (({ badge: _w, ...rest }) => rest)(withoutLocker) : withoutLocker;
    const { daily, ...withoutDaily } = lockerless;
    const { card, ...withoutCard } = withoutDaily;
    const { bosses, ...withoutBosses } = withoutCard;
    const attempts = [extras, lockerless, withoutDaily, withoutCard, withoutBosses]
        .filter((x, i, all) => Object.keys(x).length && (i === 0 || Object.keys(x).length < Object.keys(all[i - 1]).length));
    for (const fields of attempts) {
        try {
            return (await post({ ...base, ...fields })).name;
        } catch (e) {
            if (!rejected(e)) throw e;
            console.warn(`Leaderboard rejected ${Object.keys(fields).join('/')}; trying with fewer fields.`, e);
        }
    }
    return (await post(base)).name;
};

/** v7.99.0: the Daily Challenge boards from `firstDay` on, for Daily Champ wins. */
const dailyBoardsFrom = async (firstDay: string): Promise<Record<string, Record<string, { name?: unknown; score?: unknown }>>> =>
    (await request(`daily.json?orderBy=%22%24key%22&startAt=%22${encodeURIComponent(firstDay)}%22`)) ?? {};

export const onlineLeaderboard = { list, listRecent, submit, dailyBoardsFrom };
