// The locker as screens show it (v7.110.0): yours from your saves, or another player's from a posted
// score. Also the one-time award of flair older saves already prove.
import type { LockerData } from '../components/Locker';
import type { LeaderboardEntry } from '../types';
import { getProfile } from './progression';
import { getFlairStore, earnedFlair, migrateFlair } from './flair';
import { getCareer } from './career';
import { getPersonalBest } from './personalBest';
import { getCollection } from './collection';
import { currentPlayer, playerKey } from './players';
import { cachedWinsFor } from './dailyChamps';
import { storage, STORAGE_KEYS } from './storage';

/** Awards what the current player's saves already prove, once (it waits for their next locker reveal). */
export const ensureFlairMigrated = (): string[] => {
  const p = getProfile();
  const c = getCareer();
  // Raw saves: getProfile already turns the old run badges into flair and drops them from `owned`.
  const device = storage.getJSON<{ owned?: unknown } | null>(STORAGE_KEYS.profile, null);
  const mine = storage.getJSON<{ badge?: unknown } | null>(playerKey(STORAGE_KEYS.profile), null);
  const owned = Array.isArray(device?.owned) ? device!.owned.filter((x): x is string => typeof x === 'string') : [];
  return migrateFlair({
    best: getPersonalBest(), highestLevel: c.highestLevel, runs: c.runs, bosses: p.bossBadges.length,
    secrets: Object.keys(getCollection()).length, dailyWins: cachedWinsFor(currentPlayer().name),
    owned, badge: typeof mine?.badge === 'string' ? mine.badge : null,
  });
};

export const myLocker = (): LockerData => {
  ensureFlairMigrated();
  const p = getProfile();
  const s = getFlairStore();
  return { name: currentPlayer().name, flair: earnedFlair(s), bling: p.bossBadges, worn: p.badge, mine: true, earnedAt: s.earned, facts: s.bling };
};

/** A posted score's locker (empty lists on scores from before v7.110). */
export const entryLocker = (e: LeaderboardEntry): LockerData =>
  ({ name: e.name, flair: e.flair ?? [], bling: e.bling ?? [], worn: e.badge ?? null });
