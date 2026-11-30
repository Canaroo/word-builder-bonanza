// The locker as screens show it (v7.110.0): yours from your saves, or another player's from a posted
// score. Also the one-time locker setup: only the three old run badges carry over (v7.112).
import type { LockerData } from '../components/Locker';
import type { LeaderboardEntry } from '../types';
import { getProfile } from './progression';
import { getFlairStore, earnedFlair, migrateFlair } from './flair';
import { currentPlayer, playerKey } from './players';
import { storage, STORAGE_KEYS } from './storage';

/**
 * Once per player: the three old run badges become flair (everything else is earned in a run, v7.112), and
 * flair handed out from older stats in v7.110-7.111 is taken back.
 */
export const ensureFlairMigrated = (): string[] => {
  // Raw saves: getProfile already turns the old run badges into flair and drops them from `owned`.
  const device = storage.getJSON<{ owned?: unknown } | null>(STORAGE_KEYS.profile, null);
  const mine = storage.getJSON<{ badge?: unknown } | null>(playerKey(STORAGE_KEYS.profile), null);
  const owned = Array.isArray(device?.owned) ? device!.owned.filter((x): x is string => typeof x === 'string') : [];
  return migrateFlair({ owned, badge: typeof mine?.badge === 'string' ? mine.badge : null });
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
