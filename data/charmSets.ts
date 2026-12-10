import { CHARM_SET_BONUS } from '../config/gameplay';

// Charm sets (v7.41): hold every charm in a themed set and each valid word earns a set bonus, on
// its own score line. Sets are built mostly from charms the usage stats show nobody picks, so
// they have a job. Members are charm ids (ids never change; names can).
export interface CharmSet {
  id: string;
  name: string;
  icon: string;
  members: string[];
  flavorText: string;
}

export const CHARM_SETS: CharmSet[] = [
  { id: 'hyruleHeroes', name: 'Hyrule Heroes', icon: '🗡️', members: ['triforceOfCourage', 'hyruleHustle'], flavorText: "It's dangerous to go alone. Take both." },
  { id: 'centralPerk', name: 'Central Perk', icon: '☕', members: ['pivot', 'weWereOnABreak'], flavorText: "They'll be there for you." },
  { id: 'dinoDna', name: 'Dino DNA', icon: '🦖', members: ['cleverGirl', 'iceAgeBonus'], flavorText: 'Bingo! Dino DNA.' },
  { id: 'asYouWish', name: 'As You Wish', icon: '👑', members: ['inigosRevenge', 'battleOfWits', 'trueLove'], flavorText: 'Inconceivable! All three.' },
  { id: 'fightNight', name: 'Fight Night', icon: '🥊', members: ['littleMac', 'finishHim', 'doubleDragon'], flavorText: 'Round one. Fight!' },
  { id: 'saturdayMorning', name: 'Saturday Morning', icon: '📺', members: ['turtlePower', 'titansGo', 'scoobyStack'], flavorText: 'Cereal, pajamas, cartoons till noon.' },
  { id: 'greatestHits', name: 'Billy Joel Night', icon: '🎹', members: ['pianoManEncore', 'italianRestaurantEnding', 'weDidntStartTheFire'], flavorText: 'Sing us a song, you’re the piano man.' },
  { id: 'gameShowNetwork', name: 'Game Show Network', icon: '🎤', members: ['doubleDare', 'supermarketSweep', 'theValve'], flavorText: 'Survey says: all three!' },
  { id: 'familyPhoto', name: 'Family Photo', icon: '🏠', members: ['nicolesGrace', 'christiansHoodieMode', 'lenaOfTheLostLights'], flavorText: 'Everybody squeeze in. Say cheese!' },
];

/** Points a completed set pays on every valid word (by how many charms it takes). */
export const setBonusFor = (set: CharmSet): number =>
  set.members.length >= 3 ? CHARM_SET_BONUS.trio : CHARM_SET_BONUS.pair;

/**
 * What a set pays a word with this many of its charms held (v7.61.0): a pair needs both; a trio
 * pays `trioPartial` with two and `trio` with all three. 0 otherwise.
 */
export const setPayFor = (set: CharmSet, held: number): number =>
  held >= set.members.length ? setBonusFor(set)
    : set.members.length >= 3 && held >= 2 ? CHARM_SET_BONUS.trioPartial : 0;

/** Sets that pay with these charms held, and what each pays a word. */
export const payingSets = (charmIds: readonly string[]): { set: CharmSet; held: number; points: number; complete: boolean }[] =>
  CHARM_SETS.map(set => {
    const held = set.members.filter(m => charmIds.includes(m)).length;
    return { set, held, points: setPayFor(set, held), complete: held === set.members.length };
  }).filter(s => s.points > 0);

/** The set the player is furthest along (for the chip above the hand), or null with none started. */
export const leadingSet = (charmIds: readonly string[]) => {
  let best: { set: CharmSet; held: number; points: number; complete: boolean } | null = null;
  for (const set of CHARM_SETS) {
    const held = set.members.filter(m => charmIds.includes(m)).length;
    if (held === 0) continue;
    const row = { set, held, points: setPayFor(set, held), complete: held === set.members.length };
    if (!best || row.points > best.points || (row.points === best.points && held / set.members.length > best.held / best.set.members.length)) best = row;
  }
  return best;
};

/** The sets a charm belongs to (usually one). */
export const setsWith = (charmId: string): CharmSet[] => CHARM_SETS.filter(s => s.members.includes(charmId));

/**
 * v8.24.0 (the owner's ask: a charm that adds to a set you've started should stand out): what taking this charm does
 * for a set the player already holds part of. 'complete' finishes a set, 'build' moves one along; null when it
 * starts nothing new (no piece held yet, or the charm is held already). The strongest set wins.
 */
export const setBoostFor = (charmId: string, heldIds: readonly string[]): { kind: 'build' | 'complete'; set: CharmSet; pays: number } | null => {
  if (heldIds.includes(charmId)) return null;
  let best: { kind: 'build' | 'complete'; set: CharmSet; pays: number } | null = null;
  for (const set of setsWith(charmId)) {
    const held = set.members.filter(m => heldIds.includes(m)).length;
    if (held === 0) continue;
    const after = held + 1;
    const pick = { kind: (after >= set.members.length ? 'complete' : 'build') as 'build' | 'complete', set, pays: setPayFor(set, after) };
    if (!best || (pick.kind === 'complete' && best.kind === 'build') || (pick.kind === best.kind && pick.pays > best.pays)) best = pick;
  }
  return best;
};

/** Sets fully held with these charms. */
export const completedSets = (charmIds: readonly string[]): CharmSet[] =>
  CHARM_SETS.filter(s => s.members.every(m => charmIds.includes(m)));

/** How a set stands with these charms held: which members are in and which are missing. */
export const setProgress = (set: CharmSet, charmIds: readonly string[]) => {
  const held = set.members.filter(m => charmIds.includes(m));
  return { held, missing: set.members.filter(m => !charmIds.includes(m)), complete: held.length === set.members.length };
};

/**
 * Charms that would move a started set along: members still missing from a set the player holds
 * part of. Charm offers lean toward these (CHARM_SET_BONUS.pullChance), since two named charms
 * out of 100 would rarely meet by luck.
 */
export const setPullCandidates = (charmIds: readonly string[]): string[] => {
  const out: string[] = [];
  for (const set of CHARM_SETS) {
    const p = setProgress(set, charmIds);
    if (p.held.length > 0 && !p.complete) p.missing.forEach(m => { if (!out.includes(m)) out.push(m); });
  }
  return out;
};

/**
 * 🧑‍🤝‍🧑 The Breakfast Club (v8.25.0): up to 3 set pieces to offer. Pieces that grow a set the player has started
 * come first (a piece that finishes a set before one that builds it), then first pieces of other sets.
 * `available` is the charms that could be offered right now (not held, not broken...); `rand` shuffles ties.
 */
export const breakfastClubOffer = <C extends { id: string }>(heldIds: readonly string[], available: readonly C[], rand: () => number = Math.random, count = 3): C[] => {
  const pick = new Map(available.map(c => [c.id, c]));
  const shuffled = <T,>(list: T[]) => list.map(x => ({ x, k: rand() })).sort((a, b) => a.k - b.k).map(p => p.x);
  const rank = (id: string) => { const b = setBoostFor(id, heldIds); return b ? (b.kind === 'complete' ? 0 : 1) : 2; };
  const members = shuffled(CHARM_SETS.flatMap(s => s.members).filter(id => pick.has(id) && !heldIds.includes(id)));
  const order = [...new Set(members)].sort((a, b) => rank(a) - rank(b));
  return order.slice(0, count).map(id => pick.get(id)!);
};
