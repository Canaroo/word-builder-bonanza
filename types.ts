
export type DurationTag = 'PERSISTENT' | 'ONE_TIME' | 'LIMITED';


export interface Tile {
  id: string;
  letter: string;
  points: number;
  isCombo?: boolean;
  multiplier?: number; // For charms/powerplays like 'Letter Upgrade'
  tempPoints?: number; // For charms like 'One Tile to Rule Them All'
  /** The power-up that set tempPoints (e.g. "Captain Planet"); shown in the score breakdown. */
  tempPointsSource?: string;
  isDuplicate?: boolean; // For Hookshot powerplay
  isSuper?: boolean; // For Mutation Protocol
  isLocked?: boolean; // For Rescue Drop powerplay
  /** A gem tile (v7.42): a word-multiplier tile earned by a long word. */
  isGem?: boolean;
  /** 💿 A Collector's Tile (v7.96.0): which kind, and the owned tile it belongs to (GameState.collectorTiles). */
  collector?: 'chrome' | 'holo' | 'static' | 'rewind';
  collectorId?: string;
  /** 🤡 JOKER's wild tile (v8.9.0): a "?" that becomes any letter you pick (worth 0), gone after this hand. */
  wild?: boolean;
}

export interface GameConfig {
  timerDuration: number;
  minWordLength: number;
}

export interface Charm {
  id:string;
  instanceId?: string;
  name:string;
  description:string;
  /** v7.89.0: edge cases kept out of the description, shown smaller under it. */
  finePrint?: string;
  flavorText:string;
  icon:string;
  subtheme: 'score' | 'tile' | 'game' | 'utility';
  maxUses?: number;
  effectType?: 'passive' | 'selection' | 'triggered' | 'immediate';
  selectionType?: 'tile_transform';
  durationTag: DurationTag;
  activate: (gameState: GameState, options?: any) => Partial<GameState>;
  /** A fragile charm (v7.70.0): shatters for the run on any invalid word or strike. */
  breaks?: true;
}


export interface PowerPlay {
  id: string;
  instanceId?: string;
  name: string;
  description: string;
  /** v7.89.0: edge cases kept out of the description, shown smaller under it. */
  finePrint?: string;
  flavorText: string;
  icon: string;
  subtheme: 'score' | 'timer' | 'rack' | 'strike' | 'utility';
  effectType: 'immediate' | 'passive' | 'next_word' | 'selection';
  selectionType?: 'letter' | 'tile_swap' | 'custom' | 'tile_transform';
  swapConfig?: { min: number, max: number };
  maxUses?: number;
  /** Too strong to repeat: once taken from an offer, it isn't offered again this run. */
  oncePerRun?: boolean;
  /** For selectionType 'letter': only these letters can be picked (e.g. 'AEIOU'). */
  selectionLetters?: string;
  durationTag: DurationTag;
  activate: (gameState: GameState, options?: any) => Partial<GameState>;
}


export interface Milestone {
  id: string;
  name: string;
  icon: string;
  scoreThreshold: number;
  reward: {
    points?: number;
  };
  configChange?: Partial<GameConfig>;
  flavorText: string;
}

export interface EasterEgg {
  id: string;
  name: string;
  description: string;
  trigger: (word: string, score: number, gameState: GameState) => boolean;
  /** For score-number bonuses: the pattern the score must match (also used to explain the bonus). */
  scorePattern?: import('./services/scoreBonus').ScorePattern;
  /** For word bonuses: the trigger word, uppercase. */
  word?: string;
  reward: {
    points?: number;
    shuffle?: number;
    message: string;
    effect?: PowerWordEffect;
    miniGame?: MiniGameId;
  };
}

/** One entry in data/secretBonuses.ts. See the comment at the top of that file. */
export interface SecretBonus {
  id: string;
  word?: string;
  score?: import('./services/scoreBonus').ScorePattern;
  name: string;
  description: string;
  points?: number;
  shuffle?: number;
  message: string;
  /** Clue shown in the Collection before the bonus is found. */
  hint?: string;
  media?: 'vhs' | 'cartridge' | 'cd' | 'arcade';
  source?: string;
  /** Power words: an effect on the next round (config/gameplay.ts POWER_WORD_EFFECTS). Can fire again once per level. */
  effect?: PowerWordEffect;
  /** Arcade words (v7.38.0): open this mini-game (data/miniGames.ts) instead of paying points. */
  miniGame?: MiniGameId;
}

/** The arcade mini-games a secret word can open. */
export type MiniGameId = 'pong' | 'mole' | 'claw' | 'darts' | 'goal' | 'dice' | 'bowl' | 'golf' | 'hoops'
  /** v7.46: more arcade words. */
  | 'ringToss' | 'riff' | 'striker' | 'pitStop' | 'coaster' | 'seal' | 'monte'
  /** v7.56: five more. */
  | 'lure' | 'dial' | 'wire' | 'nest' | 'leap'
  /** v7.64.0: MATH, a 10-second quiz. */
  | 'math'
  /** v7.74.0: SPIN, a Wheel of Fortune puzzle. */
  | 'wheel'
  /** v7.49: the 50,000 and 70,000 gates. */
  | 'ladder' | 'bigOne'
  /** v8.11.0: 🤠 The Magnificent Seven's Defend the Village (level 7's event). */
  | 'village'
  /** v7.76.0: the 20,000 gate. */
  | 'winners'
  /** Score gates (v7.39.0), opened by crossing a score rather than by a word. */
  | 'password' | 'bonusStage';

/** What a power word does when spelled. */
export type PowerWordEffect = 'slot' | 'freeze' | 'heal' | 'slow' | 'twin' | 'shield' | 'rewind' | 'sword' | 'spice' | 'cake'
  // v8.9.0: five more (ANVIL, DECK, GOLDEN, SHINY, JOKER)
  | 'anvil' | 'deck' | 'golden' | 'shiny' | 'joker';

export interface WordBonus {
    id: string;
    title: string;
    description: string;
    wordCount: number;
    reward: {
        points: number;
    };
}

export interface WordData {
  word: string;
  score: number;
  baseScore?: number;
  bonuses?: ScoreBonusInfo[];
  cumulativeScore?: number;
  definition?: string;
  status: 'valid' | 'invalid';
}

export type EventLogEntry = {
  type: 'event';
  id: string; // e.g., milestone.id or easter_egg.id
  name: string;
  description: string;
  scoreChange: number;
  cumulativeScore: number;
  icon: string;
};

export type WordLogEntry = WordData & {
  type: 'word';
};

export interface GameOverLogEntry {
  type: 'game_over';
  id: string;
  reason: 'time' | 'strikes';
  finalHand: string[];
  activeBuffs: { name: string; icon: string; }[];
  cumulativeScore: number;
}

export type LogEntry = WordLogEntry | EventLogEntry | GameOverLogEntry;


/** Seconds a run added to its time bank, by source, plus how many Golden Rounds paused the bank. */
export interface TimeLedger {
  words: number;
  powerUps: number;
  shuffles: number;
  goldenRounds: number;
}

/** A boss round in progress: which boss, which boss level of the run (1st, 2nd...), and progress. */
export interface BossRound {
  id: string;
  number: number;
  wordsLeft: number;
  hits: number;
  /** Grudge Match: rounds in a row this boss had got away from the player when the round began. */
  grudge?: number;
}

export interface GameState {
  score: number;
  log: LogEntry[];
  longestWord: string;
  foundEasterEggs: EasterEgg[];
  gameConfig: GameConfig;
  strikes: number;
  shuffleCount: number;
  challengeCount: number;
  challengeActive: boolean;
  
  wordMilestoneProgress: {
    count: number;
    nextUnlock: number;
  };
  
  powerPlayProgress: {
    /** Legacy score-digit streak; no longer drives offers. */
    targetDigit: number | null;
    streak: number;
    turnsSinceLastOffer: number;
    /** Letters played toward the PowerPlay meter (config/gameplay.ts). */
    letters?: number;
  };
  /** Valid words in a row toward winning back a strike. */

  powerSurgeProgress: number;

  activeCharms: Charm[];
  availablePowerPlays: PowerPlay[];
  unlockedMilestoneIds: string[];
  unlockedWordBonusIds: string[];
  
  // Charm and PowerPlay states
  charmUses: { [charmId: string]: number };
  powerPlayUses: { [powerPlayId: string]: number };
  /** Once-per-run PowerPlays already taken this run (swapping one away unused frees it again). */
  oncePerRunTaken?: string[];
  activePowerPlays: { 
    [powerPlayId: string]: any;
  };
  powerPlayToActivate: PowerPlay | null;
  availableCharms: Charm[];
  charmToActivate: Charm | null;
  powerPlayOffer: PowerPlay[];
  lastPowerPlayResult?: { message: string; scoreChange: number; } | null;
  highestScoringWord: WordData | null;
  activeBuffs: (Charm | PowerPlay)[];

  powerPlayCooldowns: { [id: string]: number };
  charmCooldowns: { [id: string]: number };

  letterMultipliers: { [letter: string]: number };
  wordMultipliersByLetter: { [letter: string]: number };

  // Specific Charm/PowerPlay States
  flawlessScore: number;
  pianoManEncoreActive: boolean;
  glitchActive: boolean;
  wordsThisRound: number;
  lastSubmissionTime: number; 
  consecutiveSuccesses: number;
  /** Golden Snitch catches this run; it flies away after the last one. */
  snitchCatches?: number;
  /** Identifies this run (kept in saves) for "in one run" daily missions. */
  runId?: string;
  /** A Daily Run (v7.30): the day, its number, seed and whether it's practice; rng is the tile stream's saved position. */
  daily?: { key: string; number: number; seed: number; practice: boolean; rng?: number } | null;
  /** Multiplicity: the last PowerPlay used (once-per-run and pick-and-fire ones aren't tracked). */
  lastPowerPlayUsed?: string;
  /** Mixtape charm: the letter the next word must start with, and how many links so far. */
  mixtapeChain?: { next: string; links: number } | null;
  /** Gotta Catch 'Em All: vowels caught so far, and whether all five were caught this run. */
  pokedexVowels?: string;
  pokedexComplete?: boolean;
  /** Survivor charm: words left that earn its bonus after a strike. */
  survivorWords?: number;
  /** We Were on a Break!: a shuffle happened, so the next valid word scores extra. */
  breakReady?: boolean;
  /** I'm Ready!: the last level whose first word already paid out. */
  readyLevel?: number;
  /** The boss round in progress, if any (data/bosses.ts). */
  boss?: BossRound | null;
  /** Bosses faced this run, so a run doesn't repeat one until the pool runs out. */
  bossesFaced?: string[];
  /** Cross the Road charm: 5+ letter words in a row so far. */
  frogStreak?: number;
  /** Happy Little Accidents: the level its free mistake was last used on. */
  happyAccidentLevel?: number;
  /** Supermarket Sweep: seconds on the clock when the current hand was dealt. */
  roundStartClock?: number;
  /** Sesame Street: this level's letter of the day, and the level it was picked for. */
  sesameLetter?: { letter: string; level: number };
  /** Power words: the level each one last fired at (they can fire again once per level). */
  powerWordLevels?: Record<string, number>;
  /** ❄️ Seconds the clock stays frozen at the start of the next round. */
  freezeLeft?: number;
  /** Score gates already opened this run (v7.39.0), e.g. [10000]. */
  gatesPassed?: number[];
  /** 🦥 Words left with the clock at half speed. */
  slowWords?: number;
  /** REWIND (a power word): the level whose clock runs one speed step slower. */
  rewindLevel?: number;
  /** SPICE (a power word): the next word scores POWER_WORD_EFFECTS.spiceMultiplier. */
  spiceNext?: boolean;
  /** Bosses beaten (6 hits) this run, for the run's stats. */
  bossesBeaten?: number;
  /** v7.110.0: Boss Bling won this run, for the locker reveal at the end. */
  /** v8.2.0: the comic burst for the last boss fight word (BossBurst). `at` keeps a resume from replaying it. */
  bossFx?: { kind: 'hit' | 'miss' | 'ko'; word: string; line: string; at: number };
  blingWon?: { id: string; level: number; hits: number; need: number; grudge?: boolean; words?: number }[];
  /** v7.110.0: the level the run's first strike landed on (Perfect Attendance flair). */
  firstStrikeLevel?: number;
  /** v7.110.0: a full charm trio was held at some point (Three Amigos flair). */
  fullTrioHeld?: boolean;
  /** v7.111.0 (Sophomore Year flair): the most charms and Collector's Tiles held at once, and the first shuffle's level. */
  maxCharmsHeld?: number;
  maxCollectorTiles?: number;
  firstShuffleLevel?: number;
  /** v7.112.0 (Junior and Senior Year flair): each strike's level, the first PowerPlay's level, play time (ms)
   *  when each level was reached, the most complete charm sets held at once, every Collector's Tile kind owned. */
  strikeLevels?: number[];
  firstPowerPlayLevel?: number;
  levelMs?: Record<number, number>;
  maxCompleteSets?: number;
  /** v8.0.1: The Final Frontier's last counted thousand (score / 1000), set when it's equipped. */
  frontierMark?: number;
  collectorKinds?: string[];
  /** Boss Bling seconds waiting for the next round (they skip the per-level shrink). */
  pendingBadgeTime?: number;
  longestStreak: number;
  multiverseTimeBonus: number;
  /** PowerPlay seconds for next round (In Time, Pop Quiz): paid in full, no level shrink (v7.40.2). */
  ppTimeBonus?: number;
  /** Power word seconds for next round (Slot, Rewind at level 1): these still shrink by level. */
  powerWordTimeBonus?: number;
  duckHuntComboState: { streakLetters: Set<string> | null, streakCount: number };
  drMarioCureStreak: number;
  powerStarResidualActive: boolean;
  warioTimeDebt: number;
  /** Seconds Ludicrous Speed takes off the clock at the start of the next round. */
  ludicrousTimeCost?: number;
  /** Seconds the last valid word earns for the time bank, added when the next round starts. */
  pendingTimeBonus?: number;
  /** Where this run's time came from, for the Game Over recap. */
  timeLedger?: TimeLedger;
  /** Neuralyzer (v7.35) lined up the next charm offer; cleared when the offer opens. */
  neuralyzerOffer?: boolean;
  /** Ids of equipped charms that have been upgraded (CHARM_UPGRADE): their point bonuses pay more. */
  charmUpgrades?: string[];
  /** Bones (v7.44): ids of the ghosts met this run. */
  bonesMet?: string[];
  /** Fork in the Road (v7.43): the route picked at the last fork, and the level it was picked at. */
  route?: { choice: 'easy' | 'danger'; level: number; /** v7.59.0: cooled off from the Danger Zone mid-stretch */ bailed?: boolean } | null;
  /** I Feel the Need… for Speed (v7.66.0): fast 4+ letter words in a row, and when the last word landed (play ms). */
  speedStreak?: number;
  speedLastMs?: number | null;
  /** v7.59.0 (unused since v7.66.0, the Fork is gone): the clock when the level started. */
  levelClock?: { start: number; delta: number | null } | null;
  /** Hold Slot (v7.43): the tile parked there (survives new hands and shuffles). */
  holdTile?: Tile | null;
  /** Tick-Tock Croc (v7.51.0): valid words since it was equipped or last surfaced. */
  crocWords?: number;
  /** CTU Safe House (v7.67): the level its clock rescue last fired on (once a level). */
  ctuLevel?: number;
  /** 🎬 Genre Levels (v7.96.0): stars per genre (data/videoStore.ts), and words toward the next star. */
  genreStars?: Record<string, number>;
  genrePlays?: Record<string, number>;
  /** 💿 Collector's Tiles owned this run. `fresh` lands on the very next hand (then returnChance a hand). */
  collectorTiles?: { id: string; kind: 'chrome' | 'holo' | 'static' | 'rewind'; fresh?: boolean }[];
  /** v7.99.1: what each Collector's Tile kind has done this run (points, seconds, words it was used in). */
  collectorEarned?: Partial<Record<'chrome' | 'holo' | 'static' | 'rewind', { points: number; seconds: number; words: number }>>;
  /** 📼 The Video Store: the last level it opened on. */
  storeLevel?: number;
  /** Fragile charms that shattered this run (never offered again). */
  shatteredCharms?: string[];
  /** v7.91.0: the level each heads-up card (power word) was last shown on, so it shows once a level. */
  headsUp?: Record<string, number>;
  /** v7.87.0: valid words each fragile charm has lasted (by id); it breaks at FRAGILE.lifeWords. */
  fragileWords?: Record<string, number>;
  /** ♟️ Deep Blue (v8.21.0): taps left (DEEP_BLUE.uses when equipped), and the valid-word count at the last tap or equip. */
  deepBlueUses?: number;
  deepBlueSince?: number;
  /** 🧭 Jack Sparrow's Compass (v8.25.0): the secret word whose tiles are lit, until the next valid word. */
  compass?: { word: string } | null;
  /** ⏯️ Click (v8.25.0): the level its pause was last used on (once per level). */
  clickLevel?: number;
  /** Major Award: valid words played since it was equipped. */
  majorAwardWords?: number;
  /** 🐷 Hamm's Piggy Bank (v7.73.0): what's saved in it. */
  piggyBank?: number;
  /** Greatest Hits (v7.52.0): the word lengths whose record already paid this run (3 = GOLD...). */
  hitsClaimed?: number[];
  /** Quack Attack (v7.54.0): QUA's fourth play already paid this run. */
  quackDone?: boolean;
  /** 🤠 The Magnificent Seven (v8.11.0): the level-7 event already rode in this run. */
  magSevenDone?: boolean;
  /** Blue Steel (v7.57): ZOO's fourth play has armed or used the x5, once a run. */
  blueSteelDone?: boolean;
  /** Last Words (v7.42): the parting-word card has been shown this run. */
  lastWordsDone?: boolean;
  /** Head Start: seconds added to this run's starting clock (shown until the first word). */
  headStart?: number;
  /** Skill Shot: the level it was lit for, the lit tile, and levels hit in a row. */
  skillShot?: { level: number; tileId: string; streak: number } | null;
  /** Gem Tiles: the word multiplier of a gem waiting to land in the next hand (0: none). */
  pendingGem?: number;
  /** 🤡 JOKER (v8.9.0): a wild tile lands in the next normal hand (this hand only). */
  pendingWild?: boolean;
  /** 🌟 GOLDEN (v8.9.0): the Golden Round streak to restore after the round the power word started
   * (so it doesn't cost the streak or raise the next target). */
  goldenPowerWord?: number | null;
  /** Power word hint: the level it was given on and the power word (secret bonus id); one hint a level. */
  /** v7.97.0: `lit` once the player paid to light its tiles (kept with the run, so a resume stays lit). */
  powerHint?: { level: number; id: string; lit?: boolean } | null;
  /** Mystery Tape: the id of the PowerPlay hidden face down in the current offer (null: none). */
  mysteryTapeId?: string | null;
  /** v7.61.0: the PowerPlay taken from a Mystery Tape, which pays MYSTERY_TAPE.usePoints when used. */
  tapeBonusId?: string | null;
  /** Phoenix Down: the charm has appeared in an offer this run (it appears once). */
  phoenixOffered?: boolean;
  /** Phoenix Down: the continue card has been shown this run, and whether it was bought. */
  continueOffered?: boolean;
  continued?: boolean;
  /** How the run ended, and the seconds the clock actually ran (usage stats). */
  endReason?: 'strikes' | 'time';
  playMs?: number;
  /** The time bank, set aside while a Golden Round runs on its own clock. */
  bankedTime?: number | null;
  powerWordUsed?: boolean;
  perfectChainProgress: number;
  groundhogDayCharges: number;

  // Golden Round State
  roundType: 'normal' | 'golden';
  consecutiveValidWords: number;
  goldenRoundThreshold: number;
  goldenTileId?: string | null;

  // New state for weighted item selection
  runSeed: number;
  offerHistory: { id: string; score: number }[][];
  itemStats: { [id: string]: { offered: number; lastOfferedTurn: number; } };
  sessionOfferCounts: { [id: string]: number };
  totalOffersMade: number;
}

export interface LeaderboardEntry {
  id?: string;
  name: string;
  score: number;
  rank?: number;
  date: string;
  /** Equipped badge and title (cosmetic ids) and daily streak when the score was posted. */
  badge?: string | null;
  title?: string | null;
  streak?: number;
  /** Boss Bling collected (different bosses beaten), when the score was posted. */
  bosses?: number;
  /** The player's ID card stats when the score was posted (missing on older scores). */
  card?: IdCardStats;
  /** Posted from a Daily Run. */
  daily?: boolean;
  /** v7.110.0: flair ids and Boss Bling (boss ids) earned, for visiting their locker. */
  flair?: string[];
  bling?: string[];
}

/** The stats on a player's ID card (services/career.ts). Sent with each score as a snapshot. */
export interface IdCardStats {
  /** Finished runs. */
  runs: number;
  /** Best score in one run. */
  best: number;
  /** Average score per finished run. */
  avg: number;
  /** Furthest level reached. */
  level: number;
  /** Highest-scoring word and its score ('' and 0 until there is one). */
  word: string;
  wordScore: number;
  /** Longest word played. */
  longest: string;
  /** Secret bonuses found. */
  secrets: number;
}

/** Player bling sent with a score. */
export interface PlayerFlair {
  badge: string | null;
  title: string | null;
  streak: number;
  /** Boss Bling collected (different bosses beaten, ever). */
  bosses?: number;
  /** ID card stats at the time of posting. */
  card?: IdCardStats;
  /** The score came from a Daily Run (shown as 📅 on the Top 50). */
  daily?: boolean;
  /** v7.110.0: flair ids and Boss Bling (boss ids) earned, so others can visit the locker. */
  flair?: string[];
  bling?: string[];
}

export interface ScoreBonusInfo {
  name: string;
  description: string;
  source?: 'tile' | 'word' | 'game';
}

export interface ScoreCalculationResult {
  totalScore: number;
  baseScore: number;
  bonuses: ScoreBonusInfo[];
  /** Word score after tile modifiers, before word multipliers; later multipliers add to this. */
  scoreBeforeMultiplier?: number;
  /** Combined word multiplier applied to scoreBeforeMultiplier. */
  wordMultiplier?: number;
  /** A cap (Schrute Bucks, Wordionaire) fixed the score; later bonuses must not change it. */
  capped?: boolean;
}

export interface FinalGameState {
  score: number;
  log: LogEntry[];
  longestWord: string;
  foundEasterEggs: EasterEgg[];
  activeCharms: Charm[];
  unlockedWordBonusIds: string[];
  activeBuffs: (Charm | PowerPlay)[];
  highestScoringWord: WordData | null;
  longestStreak: number;
  timeLedger?: TimeLedger;
  saveTimestamp?: string;
  isPinned?: boolean;
  isViewed?: boolean;
}

export interface Pack {
  id: string;
  name: string;
  description: string;
  cost: number;
  /** Earned by reaching this streak length instead of bought. */
  streakDay?: number;
  tileClass: string;
  themeClass: string;
  frameClass: string;
  previewClass: string;
}

export interface MissedWord {
  word: string;
  definition: string;
  timestamp: number;
}

export interface PowerWordData {
  powerWord: string;
  definition: string;
  spinTimestamp: number;
}
