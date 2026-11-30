// Between-runs progress kept on this device: the daily streak, streak freezes, and the badges
// and titles the player owns and wears. Credits themselves stay in App (STORAGE_KEYS.lexCoins);
// functions here say what to charge or pay, and the caller moves the coins.
import { storage, STORAGE_KEYS } from './storage';
import { DAILY_RESET_HOUR, STREAK_FREEZE, POWER_WORD_BONUS } from '../config/progression';
import { COSMETICS, STREAK_MILESTONES, cosmeticById, type CosmeticKind, type StreakMilestone } from '../data/cosmetics';
import { bossById } from '../data/bosses';
import { playerKey } from './players';
import { idCardStats } from './career';
import { flairFromBadge, flairBadgeId } from '../data/flair';
import { hasFlair, earnedFlair } from './flair';

export interface StreakState {
  count: number;
  best: number;
  /** Day key (see dayKey) of the last day a run was finished. */
  lastDay: string | null;
  freezes: number;
  /** Milestone days already rewarded (rewards are paid once, ever). */
  milestonesClaimed: number[];
}

export interface Profile {
  owned: string[];
  badge: string | null;
  title: string | null;
  streak: StreakState;
  /** Boss Bling (Boss Badges before v7.110): ids of the bosses beaten at least once, in the order earned. */
  bossBadges: string[];
}

const EMPTY_PROFILE: Profile = {
  owned: [],
  badge: null,
  title: null,
  streak: { count: 0, best: 0, lastDay: null, freezes: 0, milestonesClaimed: [] },
  bossBadges: [],
};

const pad = (n: number) => String(n).padStart(2, '0');

/** The game's "day": it rolls over at the daily reset hour (8 AM), not midnight. */
export const dayKey = (date: Date = new Date()): string => {
  const d = new Date(date.getTime() - DAILY_RESET_HOUR * 3_600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Whole days from one day key to another (b - a). */
export const daysBetween = (a: string, b: string): number => {
  const toUtc = (k: string) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
};

/** When the next daily reset happens. */
export const nextResetAt = (now: Date = new Date()): Date => {
  const next = new Date(now);
  next.setHours(DAILY_RESET_HOUR, 0, 0, 0);
  if (now.getHours() >= DAILY_RESET_HOUR) next.setDate(next.getDate() + 1);
  return next;
};

/**
 * The profile is split by who owns what: shop purchases (`owned`) belong to the device and live in
 * the original profile key; the rest (equipped bling, streak, Boss Badges) belongs to the current
 * player (services/players.ts). For the device's first player both are the same key.
 */
export const getProfile = (): Profile => {
  const device = storage.getJSON<Partial<Profile> | null>(STORAGE_KEYS.profile, null);
  const saved = storage.getJSON<Partial<Profile> | null>(playerKey(STORAGE_KEYS.profile), null);
  const owned = device && Array.isArray(device.owned) ? device.owned.filter(id => cosmeticById(id)) : [];
  if (!saved || typeof saved !== 'object') return { ...structuredClone(EMPTY_PROFILE), owned };
  return {
    owned,
    badge: wornBadge(saved.badge),
    title: cosmeticById(saved.title)?.kind === 'title' ? saved.title! : null,
    streak: { ...EMPTY_PROFILE.streak, ...(saved.streak ?? {}) },
    bossBadges: Array.isArray(saved.bossBadges) ? [...new Set(saved.bossBadges.filter(id => bossById(id)))] : [],
  };
};

/**
 * The badge a player wears: a shop or streak badge, or earned flair (`f_<id>`). The three run badges
 * from before flair (v7.49-7.57) read as their flair.
 */
const wornBadge = (badge: unknown): string | null => {
  if (typeof badge !== 'string') return null;
  const flair = flairFromBadge(badge);
  // A worn flair must still be earned (v7.112 took back flair from older stats). An old run badge
  // (b_quackPack...) stays: it becomes that flair when the player's locker is set up.
  if (flair) return badge.startsWith('f_') && !hasFlair(flair.id) ? null : flairBadgeId(flair.id);
  return cosmeticById(badge)?.kind === 'badge' ? badge : null;
};

const saveProfile = (p: Profile) => {
  const key = playerKey(STORAGE_KEYS.profile);
  if (key !== STORAGE_KEYS.profile) {
    // Another player: their identity under their own key, purchases back into the device's.
    const { owned, ...identity } = p;
    const device = storage.getJSON<Partial<Profile> | null>(STORAGE_KEYS.profile, null) ?? {};
    storage.setJSON(STORAGE_KEYS.profile, { ...device, owned });
    storage.setJSON(key, identity);
  } else {
    storage.setJSON(STORAGE_KEYS.profile, p);
  }
};

/**
 * The streak as it stands today: still alive if the last run was today or yesterday, or if
 * the missed days can be covered by freezes (they're spent on the next finished run).
 */
export const currentStreak = (p: Profile = getProfile(), today: string = dayKey()): number => {
  const { count, lastDay, freezes } = p.streak;
  if (!lastDay) return 0;
  const gap = daysBetween(lastDay, today);
  if (gap <= 1) return count;
  return gap - 1 <= freezes ? count : 0;
};

/** True when today's streak day is already banked (a run was finished today). */
export const playedToday = (p: Profile = getProfile(), today: string = dayKey()): boolean => p.streak.lastDay === today;

export interface StreakUpdate {
  count: number;
  extended: boolean;
  freezesUsed: number;
  /** The old streak was lost (too many missed days for the freezes held). */
  reset: boolean;
  milestones: StreakMilestone[];
}

/** Call once per finished run. Extends the streak at most once a day and pays new milestones. */
export const recordRunFinished = (today: string = dayKey()): StreakUpdate => {
  const p = getProfile();
  const s = p.streak;
  let freezesUsed = 0;
  let reset = false;
  let extended = false;
  if (s.lastDay !== today) {
    const gap = s.lastDay ? daysBetween(s.lastDay, today) : 1;
    if (s.count === 0 || gap === 1) {
      s.count += 1;
    } else if (gap > 1 && gap - 1 <= s.freezes) {
      freezesUsed = gap - 1;
      s.freezes -= freezesUsed;
      s.count += 1;
    } else {
      reset = s.count > 0;
      s.count = 1;
    }
    s.lastDay = today;
    s.best = Math.max(s.best, s.count);
    extended = true;
  }
  const milestones = STREAK_MILESTONES.filter(m => m.day <= s.count && !s.milestonesClaimed.includes(m.day));
  for (const m of milestones) {
    s.milestonesClaimed.push(m.day);
    for (const id of [m.title, m.badge]) if (id && !p.owned.includes(id)) p.owned.push(id);
  }
  saveProfile(p);
  return { count: s.count, extended, freezesUsed, reset, milestones };
};

export const nextMilestone = (count: number): StreakMilestone | undefined => STREAK_MILESTONES.find(m => m.day > count);

/** Buy a streak freeze. Returns the cost to charge, or 0 if it can't be bought. */
export const buyFreeze = (coins: number): number => {
  const p = getProfile();
  if (p.streak.freezes >= STREAK_FREEZE.maxHeld || coins < STREAK_FREEZE.cost) return 0;
  p.streak.freezes += 1;
  saveProfile(p);
  return STREAK_FREEZE.cost;
};

/** Buy a shop cosmetic and wear it. Returns the cost to charge, or 0 if it can't be bought. */
export const buyCosmetic = (id: string, coins: number): number => {
  const item = cosmeticById(id);
  const p = getProfile();
  if (!item || item.cost === undefined || p.owned.includes(id) || coins < item.cost) return 0;
  p.owned.push(id);
  p[item.kind] = id;
  saveProfile(p);
  return item.cost;
};

/** Wear an owned badge or title (null takes it off). Earned flair can be worn as a badge (`f_<id>`, v7.110). */
export const equipCosmetic = (kind: CosmeticKind, id: string | null): Profile => {
  const p = getProfile();
  const flair = kind === 'badge' && id ? flairFromBadge(id) : undefined;
  if (id === null || (flair && hasFlair(flair.id)) || (p.owned.includes(id) && cosmeticById(id)?.kind === kind)) {
    p[kind] = id;
    saveProfile(p);
  }
  return p;
};

/** The daily Power Word's bonus at this streak length. */
export const powerWordBonusFor = (streak: number): number =>
  Math.min(POWER_WORD_BONUS.max, POWER_WORD_BONUS.base + POWER_WORD_BONUS.perStreakDay * Math.max(0, streak));

/** What other players see: equipped bling, streak, Boss Bling, flair and the ID card, for the leaderboard. */
export const publicFlair = (p: Profile = getProfile()) => ({
  badge: p.badge,
  title: p.title,
  streak: currentStreak(p),
  bosses: p.bossBadges.length,
  card: idCardStats(),
  flair: earnedFlair(),
  bling: [...p.bossBadges],
});

/** Beating a boss: adds its Boss Bling the first time. Returns whether it's new and the total. */
export const recordBossBadge = (id: string): { isNew: boolean; total: number } => {
  const p = getProfile();
  if (!bossById(id)) return { isNew: false, total: p.bossBadges.length };
  const isNew = !p.bossBadges.includes(id);
  if (isNew) {
    p.bossBadges = [...p.bossBadges, id];
    saveProfile(p);
  }
  return { isNew, total: p.bossBadges.length };
};

export const ALL_COSMETIC_IDS = COSMETICS.map(c => c.id);
