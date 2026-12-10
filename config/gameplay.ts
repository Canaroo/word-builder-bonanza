// Gameplay tuning knobs. Change these to rebalance the game; the rules in
// services/rules.ts read from here. See docs/GAMEPLAY_REVIEW.md for the reasoning.

export const GAMEPLAY = {
  timeBank: {
    /** Seconds on the clock when a run starts (and after Groundhog's Day). */
    start: 60,
    /** The bank can't grow past this, so time can't be hoarded forever. */
    max: 90,
    /** Seconds lost for an invalid word (on top of the strike). */
    invalidPenalty: 5,
    /** Seconds added for a valid word, by length. Longer words use the last entry. */
    secondsByLength: { 3: 2, 4: 3, 5: 5, 6: 7, 7: 10 } as Record<number, number>,
    /** Overflow tax: above this many seconds, a word adds only half its time (rounded down). */
    overflowAbove: 60,
    /** From this level on, 3-letter words add no time. */
    shortWordTimeStopsAtLevel: 3,
    /** Seconds a shuffle adds: shuffles are the player's limited time lifeline. */
    shuffleTimeBonus: 5,
    stuckWinSeconds: 10,   // v7.98.1 (the owner's call): a correct STUCK? call (no word in the tiles) gives this instead of the shuffle's seconds
    /**
     * Bonus time from charms follows the clock rules too: it is halved above overflowAbove (like
     * word time) and shrinks 5% per level after the first, down to half. PowerPlay time always
     * pays the full amount on its card (v7.40.1), and so do shuffles.
     */
    bonusShrinkPerLevel: 0.05,
    bonusMinScale: 0.5,
    /** Shuffle is press-and-hold for this long, so a stray tap can't spend a shuffle. */
    shuffleHoldMs: 450,
    /** At or below this many seconds, the Shuffle button pulses (and first-timers get a tip). */
    lifelineHintBelow: 15,
  },

  /**
   * Speed-up levels: every this many valid words the level goes up. Each level the clock ticks
   * faster, words pay a little less time, and the PowerPlay meter gets longer. The squeeze is
   * gentle up to lateFromLevel, then steeper, so strong players feel the pressure late in a run.
   */
  levels: {
    wordsPerLevel: 18,
    /** Levels after this one use the steeper "late" rates below (level 7 starts at word 108). */
    lateFromLevel: 6,
    /** Extra clock speed per level (0.05 = 5% faster each level), then per late level. */
    speedUpPerLevel: 0.05,
    lateSpeedUpPerLevel: 0.07,
    /** The normal ramp stops here (level 17); OVERTIME (below) keeps going past it. */
    maxSpeed: 2.0,
  },

  /**
   * Overtime (v7.47): from this level the squeeze keeps going instead of leveling off (the
   * normal ramps stop at level 15-17). Each level from here on adds `clockPerLevel` to the clock
   * speed (up to `clockCap`) and takes `wordTimePerLevel` off the share of time words earn (down
   * to `wordTimeFloor`). Simulated (stats from Nov 12-15, top runs reaching level 18-24): a top
   * player's median run ends at level 17 instead of 21 (best 10%: 18 instead of 24); a strong
   * player's at 14 instead of 15; typical runs (median level 3) never reach it.
   */
  overtime: { fromLevel: 12, clockPerLevel: 0.04, clockCap: 2.4, wordTimePerLevel: 0.02, wordTimeFloor: 0.55 },

  /**
   * Level tiers: a name and color for each stretch of levels, shown on the level badge and the
   * timer's glow. They start where the rules change: 3-letter words stop paying (3), the PowerPlay
   * meter grows (4), the late squeeze (lateFromLevel + 1 = 7).
   */
  levelTiers: [
    { fromLevel: 1, name: 'WARM-UP', tone: 'cyan' },
    { fromLevel: 4, name: 'HEATING UP', tone: 'yellow' },
    { fromLevel: 7, name: 'OVERDRIVE', tone: 'orange' },
    { fromLevel: 11, name: 'MELTDOWN', tone: 'red' },
  ] as readonly { fromLevel: number; name: string; tone: 'cyan' | 'yellow' | 'orange' | 'red' }[],

  /** After lateFromLevel, words earn this share less time per level (a 7-letter word: 10s, then 9s at level 8…), down to min. */
  wordTimeShrink: { perLateLevel: 0.04, min: 0.65 },

  /** Golden Snitch charm: valid words in a row for each catch. After the last catch it flies away. */
  snitchCatchTargets: [5, 8, 12] as readonly number[],
  snitchBonus: 500,

  /** The Golden Round's own clock. Running out ends the Golden Round, not the run. */
  goldenRoundSeconds: 30,
  /**
   * v7.60.0: the Golden word scores like any word (tiles, length, charms, upgrades, long-word boost),
   * then the whole word is multiplied: x`multiplier`, or x`tileMultiplier` with the Golden Tile. It
   * used to be raw tile points x2 (x6 with the tile), no charms or length: a median of 108 points,
   * about half a normal word from level 7 on (208).
   */
  goldenRound: { multiplier: 2, tileMultiplier: 4, chipFrom: 3 },

  /** Word score multiplier by length (a smooth curve instead of one jump at 5). */
  lengthMultipliers: { 4: 1.25, 5: 1.5, 6: 2, 7: 2.5, 8: 3 } as Record<number, number>,

  /** Tiles in hand after dealing or refilling. Power-ups can push the rack up to RACK_SIZE. */
  handSize: 8,

  /** Letters played to fill the PowerPlay meter and earn an offer (at level 1). */
  powerPlayMeterLetters: 25,
  /** The meter gets longer with level: from fromLevel, + perLevel letters (perLateLevel after lateFromLevel), up to max. */
  powerPlayMeterGrowth: { fromLevel: 4, perLevel: 5, perLateLevel: 6, max: 60 },
  /** Fallback: also offer a PowerPlay every this many words. */
  powerPlayEveryWords: 35,
} as const;

// Charm bonus values. Charm descriptions (data/charms.ts) read these too, so the text
// and the rules always match. Percentages are % of the word's score.
// PowerPlay costs and values.
export const POWER_PLAY_VALUES = {
  buyAVowelCost: 100,
  // Fluncle is Proud (v7.96.8, the owner's ask: picked 12 of 73 offers, 16% against a 27% average, while
  // the +10 sec Detour was picked 84%): a sure prize (grows with the level) plus PowerPlay time (full at any level).
  fluncleProud: 400,
  fluncleSeconds: 8,
  rareLetters: 'JKQXZ',    // Hold Onto Your Butts: these tiles score x3 on the next word
  rareLetterMultiplier: 3,
  // Combo Breaker: for the next few words, each word this long scores the multiplier; a shorter
  // word scores 0 and breaks the combo (the PowerPlay ends).
  comboBreakerMinLength: 4,
  comboBreakerMultiplier: 3,
  comboBreakerWords: 3,
  // v8.7.0 (the owner's picks): 🎤 Yo! MTV Raps: for the next rapWords valid words, a word that ends in the same last
  // rapEnding letters as the word before it (CAT → HAT) pays rapPoints (a prize). Simulated: a random hand can match a
  // random word's ending 33% of the time, so a planner (-ER, -ED, -ES endings) lands 2-3 of 4, a casual player about 1.
  rapWords: 4, rapEnding: 2, rapPoints: 150,
  // 🔡 Countdown: call vowel or consonant countdownCalls times to build your next hand (at least countdownMinVowels
  // vowels and countdownMinConsonants consonants), then your next valid word pays countdownPerLetter a letter (a prize).
  countdownCalls: 8, countdownMinVowels: 2, countdownMinConsonants: 3, countdownPerLetter: 50,
  // 💰 Pawn Stars: sell up to pawnMax tiles from your hand for pawnPerPoint a letter point (a prize); they're gone until
  // the next hand. Simulated: the 3 tiles left out of a hand's best word average 6.8 points (about +170); a Q or Z +250.
  pawnMax: 3, pawnPerPoint: 25,
  // v8.25.0 drop (the owner's picks from the Dec 10 stats review). Points marked "prize" grow with the level.
  toolTimeFallback: 300,         // 🛠️ Tool Time: a free charm upgrade; with nothing to upgrade, this prize instead
  elevenMin: 2,                  // 🎚️ These Go to Eleven: the next word scores x the level, at least this...
  elevenMax: 11,                 // ...and at most this
  chutesMultipliers: [2, 3, 4],  // 🛝 Chutes and Ladders: 3 words, each longer than the last, score these
  nineToFivePerWord: 25,         // 🕔 9 to 5: this many points for every word played this level (a prize)
  compassFallback: 200,          // 🧭 Jack Sparrow's Compass: no secret word in your tiles pays this prize
  // 🥶 Demolition Man: freeze up to demolitionMax seconds of the clock (never leaving under demolitionKeep);
  // thawing gives them back plus demolitionBonus (50%), and they thaw by themselves when the clock hits 0.
  demolitionMax: 20, demolitionKeep: 5, demolitionBonus: 0.5,
  // ⏲️ Minute to Win It: spell different words from your tiles for minuteSeconds; each adds minutePerWord, up to minuteMax.
  minuteSeconds: 15, minutePerWord: 2, minuteMax: 15,
  // 🔲 Boggle Blitz: a 4x4 grid for boggleSeconds; words of touching letters pay by length (a prize). Simulated over
  // 1,500 grids (47 everyday words each, median): 4 short words ~+215, 7 words ~+500, 10 with the 3 longest ~+920.
  boggleSeconds: 30, bogglePoints: { 3: 40, 4: 70, 5: 120, 6: 200, 7: 300 } as Record<number, number>, boggleMinWords: 15,
  // 🐠 Fish Are Friends, Not Food (v8.6.0, the owner's pick): 30 seconds at the pond. Drag the hook to a depth; a
  // fish that swims into it is reeled into your bucket (fishReelMs). You start with fishStart fish (fishStartVowels
  // of them vowels); the bucket holds fishBucket. Spell words with the catch: each pays fishPerPoint x the letters'
  // points x the length bonus (x2 with a ⭐ golden fish), plus fishPerCatch for every fish you land. A 🐡 pufferfish
  // tangles the line for fishTangleMs; a 👢 boot is junk. Common letters swim slowly, rare ones fast (fishSwimMs).
  // Simulated (600 games each): casual ~+214, good ~+438, expert ~+799 at level 1 (prizes grow with the level).
  fishSeconds: 30, fishStart: 4, fishStartVowels: 2, fishBucket: 8, fishPerPoint: 12, fishPerCatch: 10,
  fishEveryMs: 650, fishSwimMs: { common: 5200, mid: 4000, rare: 2600 }, fishReelMs: 500,
  fishGoldChance: 0.05, fishPufferChance: 0.12, fishBootChance: 0.08, fishTangleMs: 2000,
  // 🍝 Cloudy with a Chance of Letters (v8.6.0, the owner's pick): letters rain into an 8x6 board for 30 seconds,
  // one every rainDropMs[0] ms at the start down to rainDropMs[1] at the end (about 44). Tap an empty spot to steer
  // the falling letter into that column; tap letters anywhere on the board to spell. Each word pays rainPerPoint x
  // the letters' points x the length bonus (x2 with a ⭐ gold letter); a 🍝 meatball letter clears its whole row.
  // A column that overflows ends the storm early, points kept. Simulated: casual ~+252 (tops out 8%), good ~+539,
  // expert ~+665.
  rainSeconds: 30, rainCols: 8, rainRows: 6, rainDropMs: [1000, 450] as [number, number], rainPerPoint: 5,
  rainGoldChance: 0.05, rainMeatballChance: 0.04,
  // 🎲 Board Game Night (v8.5.0, the owner's pick of the Hot Spots idea): for the next `words` valid words
  // the word row is a board of 8 squares. The tile on square `goldSquare` pays `goldPerPoint` for each
  // point it shows (a prize, grows with the level); a word that reaches square `starSquare` scores
  // x`starMultiplier` (added to the length bonus like any word multiplier, charm points too).
  boardGameNight: { words: 10, goldSquare: 3, goldPerPoint: 10, starSquare: 6, starMultiplier: 2 },
  // Continue?: when the clock hits 0, keep playing for this share of your score.
  // v7.89.0 (the owner: flat numbers over percents): Continue? costs a flat amount, never below 0. It was 20% of
  // the score capped at 2,000: 1,528 on average over 113 clock-out run ends.
  continueCost: 1500,
  // Act Clear!: cash in clock seconds for points, but always keep a few on the clock.
  actClearMaxSeconds: 15,        // v7.35: was 20 s at 20 points each (never picked in 23 offers)
  actClearPointsPerSecond: 40,
  actClearKeepSeconds: 10,
  // Blue Shell Surprise: next word wins the multiplier, or the shell backfires for a loss.
  blueShellWinChance: 0.65,
  blueShellMultiplier: 4,
  blueShellLoss: 100,
  doubleOrNothingWinChance: 0.6, // otherwise the word scores 0
  nuclearOptionMultiplier: 3,    // next word, on top of the fresh hand
  // ⭕ Center Square (v7.74.0, Hollywood Squares): a 3x3 board of conditions for your next 10
  // words. Each word claims one open square it matches (one per word, so a full board needs 9
  // words); the center is always 6+ letters. Each line pays, the full board pays more. Simulated
  // (one square per word): a casual player ~2.9 lines (~225), a full board 1% of the time; a player
  // who plays for the board ~7 lines, full 63% (~845). Prizes grow with the level.
  centerSquareWords: 10,
  centerSquareLine: 75,
  centerSquareFull: 500,
  // v7.79.0 (the owner's redesign: the board above the tiles crowded the screen): the values above
  // only settle boards armed in older saves. Center Square is now its own card that opens on pick:
  // a fresh 8-tile hand (used tiles refill, no shuffle), 9 turns, 60 seconds, the run's clock paused.
  // Each word fills the hardest open square it fits; a fake word or a word that fits nothing uses
  // the turn. Flat pay per square (a prize, grows with the level), no line or full-board bonus.
  // Simulated (9 turns, common words, no clock): any-word play 5.6 squares (~340), aiming at the
  // hard squares 7.6 (~460), full board 44% (540). The 60 s clock pulls real players below that.
  centerSquareTurns: 9,
  centerSquareSeconds: 60,
  centerSquarePerSquare: 60,
  // v7.79.1 (the owner's ask): each finished line of three (row, column or diagonal) pays more, and
  // so does a full board. Simulated: any-word play ~1.7 lines (~425 in all), a realistic aimer (~7
  // words in 60 s) ~3.1 lines (~535), an expert using all 9 words ~5.2 lines and a full board 34% of
  // the time (~820). A full board pays 540 + 400 + 300 = 1,240 at level 1.
  centerSquareLineBonus: 50,
  centerSquareFullBonus: 300,
  // 📊 Survey Says! (v7.74.0, Family Feud): spell the board's answers from your tiles. The board's
  // slots are the lengths of the longest everyday words the tiles can spell (top answer first).
  surveySeconds: 25,
  surveyStrikes: 3,
  surveyPrizes: [200, 150, 100, 75, 50],   // by slot, top answer first
  surveyClear: 200,                        // all five found
  surveyMinTop: 5,                         // a board's top answer has at least this many letters (else a fresh board is dealt)
  // Fortune's Favor (v7.72.5: a Magic 8-Ball card, shake it 3 times): same odds and amounts as before.
  fortuneLose: 200, fortuneLoseChance: 0.4,       // "Outlook not so good"
  fortuneWin: 250,                               // 50%
  fortuneJackpot: 500, fortuneJackpotChance: 0.1, // "Without a doubt"
  fortuneShakes: 3,
  gumpLuckPoints: 75,            // one of Gump Luck's four outcomes
  gumpLuckChocolates: 6,         // v7.67.1: chocolates in the box (tap one to unwrap it)
  spaceInvaderMultiplier: 3,     // Space Invader: 50% for this...
  spaceInvaderCap: 5,            // ...or the word is capped at this many points
  // v7.25 gambles. Expected values sat near Fluncle's old sure +300 so a gamble is worth the risk.
  // Let's Make a Deal: each round, two doors hold these prizes and one hides a Zonk that wipes
  // the pot. Bank after any win, or play the next round (bigger prizes). EV if you play all 3: ~340.
  // v7.68.0 (the owner's design): one row of doors, 4 prizes and 1 Zonk, opened one at a time.
  // It used to be 3 rounds of 3 doors, and a win's message named where the Zonk was in that round.
  // Banking after 2-3 doors averages about 330 (the old best play was about 340).
  doorPrizes: [150, 200, 300, 450],
  doorSweepBonus: 500,     // finding all 4 prizes (1 time in 5)
  // Deal or No Deal: you hold one of these cases (equal odds, average 425). Each round more cases
  // open and the Banker offers this share of the average of what's left. Deal, or go on.
  dealCases: [0, 25, 100, 200, 400, 750, 1500],
  dealOpenPerRound: [2, 2, 1],
  dealBankerFactors: [0.6, 0.75, 0.9],
  whammyPot: 150,                                // No Whammies!: each spin adds this...
  whammyChance: 0.2,                             // ...unless a Whammy wipes the pot
  whammySpins: 3,
  // v7.39.1: the board's cash squares. A safe landing pays one of these (chances among safe spins),
  // averaging the same +150 a spin as before: 12.5 + 30 + 30 + 37.5 + 40 = 150.
  whammyCash: [{ points: 50, chance: 0.25 }, { points: 100, chance: 0.3 }, { points: 150, chance: 0.2 }, { points: 250, chance: 0.15 }, { points: 400, chance: 0.1 }],
  plinko: [{ points: 0, chance: 0.2 }, { points: 100, chance: 0.35 }, { points: 300, chance: 0.25 }, { points: 700, chance: 0.15 }, { points: 2000, chance: 0.05 }],
  // Minesweeper: pick squares one at a time. Each safe square adds the next step of the ladder to
  // the pot; the mine wipes it. Bank any time. Best stop is around 5-6 picks (EV ~370).
  minesweeperSquares: 9,                         // one is a mine
  minesweeperLadder: [100, 125, 150, 200, 250, 300, 400, 500],
  hotTub: [{ seconds: 25, chance: 0.35 }, { seconds: 10, chance: 0.45 }, { seconds: -8, chance: 0.2 }],
  // WILDCARD (v7.50.0): a wheel of four. The owner's odds: 30 / 30 / 30 / 10. The points grow with
  // the level like other prizes; the free tile is any letter, added to this hand only; the strike
  // is a real strike (a shield blocks it, and it can end the run).
  wildcard: [
    { kind: 'time', seconds: 5, chance: 0.3 },
    { kind: 'points', points: 500, chance: 0.3 },
    { kind: 'tile', chance: 0.3 },
    { kind: 'strike', chance: 0.1 },
  ] as { kind: 'time' | 'points' | 'tile' | 'strike'; seconds?: number; points?: number; chance: number }[],
  // Daily Double (v7.58.0: a flat bet, was 10% of the score with limits): bet this much (never more
  // than you have) that your next word has dailyDoubleLetters+ letters; a win pays dailyDoubleWin (a
  // prize, grows with the level). About 72% of hands can spell 5+ letters: worth about +230 a play.
  dailyDoubleBet: 200,
  dailyDoubleWin: 400,
  dailyDoubleLetters: 5,
  popQuizSeconds: 5,                             // Pop Quiz, Hotshot: play your next word this fast...
  popQuizPoints: 300,                            // ...for this
  popQuizBonusSeconds: 5,                        // ...and this
  popQuizPenaltySeconds: 10,                     // or lose this
  // Mission: Impossible: time now for a promise. Two 5+ letter words in a row happen in about 63%
  // of random hands, so keeping it takes some effort; breaking it costs more than it gave.
  missionImpossibleSeconds: 20,
  missionImpossibleWords: 2,
  missionImpossibleLetters: 5,
  missionImpossiblePenalty: 15,
  donkeyKongMultiplier: 3,       // one tile of the fresh hand becomes this word multiplier
  // v7.28 PowerPlays. A typical word scores about 14 points (p50; p90 ~44), and the gamble EVs
  // above sit near 300, so rewards here aim for the same 150-400 range.
  // Tamagotchi: each 4+ letter word feeds the pet and its pot grows by step x feed number
  // (20, 40, 60...). A 3-letter word or a strike and it runs off with the pot.
  tamagotchiWords: 6,
  tamagotchiLetters: 4,
  tamagotchiStep: 20,
  // The Price Is Right: bid that your next word scores at least this much; hit it for the prize.
  // A miss costs half the prize (v7.28.3), so overbidding is a real risk, not a free roll.
  priceIsRightBids: [{ bid: 15, prize: 100, miss: 50 }, { bid: 30, prize: 200, miss: 100 }, { bid: 50, prize: 300, miss: 150 }, { bid: 80, prize: 450, miss: 225 }],
  // Time Capsule: the next word scores 0 now and comes back this many times over, this many words later.
  timeCapsuleMultiplier: 4,
  timeCapsuleWords: 4,
  // REDRUM (v7.58.0): the next word scores x redrumBase, or x redrumMultiplier if it's redrumLetters+
  // letters and also a word backward (STAR/RATS). It was x4 on reversible words only (2.2% of words)
  // over 3 words, and was used 0 times in 33 offers.
  redrumWords: 1,
  redrumLetters: 4,
  redrumBase: 2,
  redrumMultiplier: 5,
  jackassMultiplier: 3,          // Jackass: take a strike for time (TIME_BONUS.jackass) and this on the next word
  hadoukenHits: 2,               // Hadouken!: this many boss-rule misses count as hits
  over9000Words: 3,              // It's Over 9000!: charm points pay double for this many words
  draftDayTiles: 3,              // Draft Day: packs of this many tiles replace your lowest-value tiles
  draftDayPacks: 3,
  // Smell Ya Later!: a rival earns points per second while you play your next few words. Since
  // v7.47.1 he races at your own pace: your points per second of play this run (score / seconds
  // the clock ran) x rivalPace, never below rivalPointsPerSecond. At a flat 3 a second he scored
  // about 37 in a race where players scored about 380 (Nov 12-15: median 31 points a second).
  // v8.21.2: he paces on your word points only, at 80% of your pace, never below 1 a second (was
  // your whole score incl. gates and gambles, x1, never below 15: early races couldn't be won).
  rivalPointsPerSecond: 1,
  rivalPace: 0.8,
  rivalWords: 3,
  rivalPrize: 250,
  birdBoxSeconds: 3,             // Bird Box: tiles flip face down after this many seconds...
  birdBoxMultiplier: 4,          // ...and the next word scores this
  // Winner Winner Chicken Dinner: the letters of your words add up. Stand any time; over 21 busts.
  blackjackTarget: 21,
  blackjackPayouts: [{ min: 21, points: 400 }, { min: 19, points: 200 }, { min: 17, points: 100 }],
  // v7.67.1 (the owner's pick): Chicken Dinner is a hand of blackjack against the dealer, played on
  // the spot (it was a card a word, stand by tapping a chip: picked 5 of 26 offers, used 4 times).
  // The old per-word game still settles for saved runs. The dealer stands on 17. Prizes grow with the level.
  blackjackWin: 300,       // beat the dealer (or the dealer busts)
  blackjackNatural: 500,   // 21 with your first two cards
  blackjackPush: 100,      // a tie
  blackjackDealerStands: 17,
  blackjackDeck: 16,       // cards dealt up front and saved, so a quit can't redeal
  // Card Sharks: higher or lower on cards 2-14 (A high). The pot after each right call; a tie is a free pass.
  cardSharksLadder: [50, 125, 225, 375, 600],
  // v7.29.1 reworks of PowerPlays nobody picked (stats: 0 picks in 24-35 offers each).
  warioWarpPoints: 300,          // Wario Warp: this many points now...
  warioWarpSeconds: 10,          // ...for this many seconds off the next round (was +100 for 10 s)
  moneyBinScore: 40,             // Scrooge's Money Bin: a next word scoring this much...
  moneyBinCredits: 3,            // ...earns these credits (was: lose 500 points for 1 credit)
  zapperMultiplier: 3,           // Duck Hunt: the tile you shoot is replaced by one worth this many times its points
  // v7.35 reworks of PowerPlays nobody picked (0 picks in 20-40 offers each; ids kept for stats).
  thanosGiftPoints: 500,         // Gift From Thanos: this now; your next word of thanosGiftLetters+ letters scores 0
  thanosGiftLetters: 4,          // (v7.36.7: was 400 and any next word, so a throwaway 3-letter word paid for it)
  schruteBucksWords: 5,          // Schrute Bucks (v7.36.7, a beet farm): your next this many valid words...
  schruteBucksPerLetter: 25,     // ...earn this many points per B, E or T, paid with each word (v7.58: was banked until the last word)
  schruteBucksLetters: 'BET',
  // v7.55.0 reworks (ids kept; each was picked about 1 time in 25). Point prizes grow with the level.
  ludicrousSpeedMultiplier: 2,   // Ludicrous Speed: for ludicrousSeconds the clock freezes and words score this
  ludicrousSeconds: 15,
  ludicrousSpeedCost: 4,         // (old version; kept for saves armed before v7.55.0)
  polaroidSeconds: 5,            // Shake It Like a Polaroid: tap to shake for this long...
  polaroidShakesPerStep: 5,      // ...every this many shakes...
  polaroidPoints: 25,            // ...pays this, up to polaroidMax
  polaroidMax: 300,
  duckSeconds: 10,               // Duck Hunt: ducks fly for this long; each one shot pays duckPoints
  duckPoints: 50,
  // v7.66.2 (the owner: too easy, every duck was a sure hit): a bird crosses in duckFlightMs (was
  // 2,400) and zigzags duckZigzag% of the sky's height (was a 4% wobble); one launches every
  // duckEveryMs; duckDoveChance of them are 🕊️ doves, and the 🐕 dog pops up duckDogs times for
  // duckDogMs. Hitting a dove or the dog costs duckPenalty. Modelled (a player who taps ahead of the
  // duck, 180-250 ms reaction): old 100% of ducks hit; now 60-83%. 1.4 s and a 12% zigzag gave 26-32%.
  duckFlightMs: 1800,
  duckZigzag: 8,
  duckEveryMs: 600,
  duckDoveChance: 0.3,
  duckDogs: 3,
  duckDogMs: 900,
  duckPenalty: 50,
  // Scrooge's Money Bin (v7.55.1, the owner's call: Credits came too easily elsewhere to matter):
  // coins rain for moneyBinSeconds, worth 1, 2 or 3 seconds each; the faster a coin falls, the more
  // it's worth. About 22 seconds fall in all; a catch is capped at moneyBinMaxSeconds.
  moneyBinSeconds: 8,
  // v8.10.0 (the owner: a little harder): every coin falls 25% faster (was 2400 / 1700 / 1100 ms).
  moneyBinCoins: [{ seconds: 1, fallMs: 1800, weight: 0.5 }, { seconds: 2, fallMs: 1275, weight: 0.3 }, { seconds: 3, fallMs: 825, weight: 0.2 }],
  moneyBinMaxSeconds: 15,
  // v7.83.0 (the owner's ask: make it harder): bombs and bolts fall in with the coins. Each one you
  // tap costs a second. About a third of the drops are hazards, falling at the same speeds as the
  // coins, often right next to the coin before them; drops come faster, so there are as many coins
  // as before. The bolt is grey and coin-sized: look before you tap.
  moneyBinEveryMs: 300,
  moneyBinHazardShare: 0.45, // v8.10.0: was 0.35
  moneyBinHazardSeconds: 1,
  moneyBinHazards: ['💣', '🔩'],
  moneyBinMaxCredits: 6, // (the v7.55.0 Credits version; unused)
  warioBags: [{ points: 300, seconds: 5 }, { points: 600, seconds: 10 }, { points: 900, seconds: 15 }],
  missionWords: 3,               // Mission: Impossible: pull off the mission within this many words for missionPrize
  missionPrize: 400,
  moreThanMeetsMultiplier: 3,    // More Than Meets the Eye: the first word using the new combo tile scores this
  shakeTileMultiplier: 2,        // Shake It Like a Polaroid: one redrawn tile is this word multiplier
  shapeshifterPoints: 10,        // Shapeshifter's Tongue: the chosen letter's tile is worth this
  hookshotMultiplier: 3,         // Hookshot: the twin tile is worth this many times its points
  boostWords: 3,                 // Extreme Makeover (Polish): words it lasts (was 5; multipliers now cover charm points)
  // Psychic Friends Network (v7.54.0, reworked: the tile peek was used 3 times ever): call your next
  // word's length. Prizes follow how often an 8-tile hand can spell it (3: 99%, 4: 94%, 5: 72%,
  // 6: 41%, 7+: 10%), so every call is worth roughly 50-200 on average. No cost for a miss.
  // Inception (v7.62.0): for the next inceptionWords words, each everyday word of 3+ letters hiding
  // inside yours (CARPET: CAR, CARP, PET) pays inceptionPerWord (a prize: grows with the level).
  // Word-list stats: 79% of 5-letter words hide one (1.3 on average), 6 letters 1.8, 7 letters 2.4.
  inceptionWords: 3,
  inceptionPerWord: 50,
  // Jenga! (v7.62.0): block N pays jengaStep x N into the tower (50, 100, 150...), up to jengaBlocks
  // blocks (+1,050). Cash out any time from the chip; a word under jengaMinLetters letters, an
  // invalid word or a strike topples it (the pot is lost). A prize: grows with the level.
  // Are You Smarter Than a 5th Grader? (v7.65.0): fires on pick. 10 seconds of times tables, 4 answer
  // buttons; each right answer climbs a rung of the ladder (the prize is the rung you end on), a
  // wrong one drops you a rung. 2-9 tables first, up to 12 after fifthGraderHardAfter right.
  // At about 2 s an answer: 4 right +250, 5 +400, 6 +600 (a prize: grows with the level).
  fifthGraderSeconds: 10,
  fifthGraderLadder: [50, 100, 150, 250, 400, 600, 800, 1000],
  fifthGraderGrades: ['1st Grade', '1st Grade', '2nd Grade', '2nd Grade', '3rd Grade', '3rd Grade', '4th Grade', '5th Grade'],
  fifthGraderHardAfter: 3,
  jengaStep: 50,
  jengaBlocks: 6,
  jengaMinLetters: 4,
  jengaHoldMs: 600,     // hold the 🧱 chip this long to cash out (a stray tap can't)
  psychicCalls: [
    { letters: 3, prize: 50 }, { letters: 4, prize: 100 }, { letters: 5, prize: 250 },
    { letters: 6, prize: 500 }, { letters: 7, prize: 1500, orMore: true },
  ] as { letters: number; prize: number; orMore?: boolean }[],
};

// Seconds from the time PowerPlays and charms (before the bonus-time rules above).
// Fragile charms (v7.70.0, the owner's design, after Hollow Knight's): very strong charms that
// shatter for the rest of the run on ANY invalid word or strike. Nothing protects them (shields,
// Plot Armor, Chubbs, Happy Little Accidents), so strong players can't
// cheese them, and every fragile charm held breaks together.
export const FRAGILE = {
  // v7.87.0 (the owner's call: too strong to keep all run): every fragile charm breaks after this many
  // valid words, as well as on any invalid word or strike. Hamm pays out his savings when he wears out.
  lifeWords: 5,
  glassJoeMultiplier: 2,      // 🥊 Glass Joe: every word x2
  majorAwardBase: 50,         // 🦵 Major Award: +50 on the first word...
  majorAwardStep: 25,         // ...+25 more for every...
  majorAwardEvery: 1,         // ...word it survives (v7.87.0: was every 10, which a 5-word charm never reaches)...
  majorAwardMax: 150,         // ...so 50, 75, 100, 125, 150 = 500 over its 5 words
  // 🐷 Hamm's Piggy Bank (v7.73.0, the owner's pick): 30% of every word's score goes in, the bank
  // earns 5% a word, up to 15,000. Hold the chip to smash it and collect; a slip loses it all.
  // Simulated (180-point words): 679 at 10 words, 1,786 at 20, 6,523 at 40, the cap near 58.
  // v7.89.0 (the owner: flat over percents): every valid word drops this many points into Hamm. It was 50% of
  // the word plus 5% interest (v7.87.1): about 497 over 5 words of 180 points; flat 100 x 5 = 500.
  piggyPerWord: 100,
  piggyMax: 15000,
  piggyHoldMs: 700,           // hold the 🐷 chip this long to smash it
  crystalBallSeconds: 5,      // 🔮 Crystal Ball: every valid word adds this much charm time
  // v8.25.0: two fragile charms with their own break rule on top of the usual ones.
  rickyBobby: 150,            // 🚘 Ricky Bobby: a word played with more than rickyBobbyAbove seconds on the clock...
  rickyBobbyAbove: 20,        // ...pays this; a word played at or under it breaks the charm
  larasIdol: 200,             // 🏺 Lara's Idol: a word of larasIdolLetters+ pays this; a shorter one breaks the charm
  larasIdolLetters: 5,
} as const;

export const TIME_BONUS = {
  timeTurner: 10,          // per word, for 2 words
  timeBoost: 10,
  multiverseCap: 15,       // In Time: half the score as seconds, up to this
  saveByTheBell: 5,        // per turn, for 3 turns
  executeOrder66: 3,
  glitchInTheCode: 3,
  jackass: 15,             // Jackass: a strike taken on purpose
  rescue: 10,              // Turn Back Time (rewind), Neo's Choice (time), Everybody Chill (deepFreeze), Gump's Luck
  continueScreen: 25,      // Continue?: a once-per-run rescue, so it skips the bonus-time rules
  sandsOfTime: 3,          // per word of sandsOfTimeLetters+ letters
  sandsOfTimeLetters: 6,
  gottaCatchEmAll: 10,     // once, when the last vowel is caught
  brewstersMillions: 1,    // every word (and it costs points)
  goSpeedRacer: 3,         // every 3-letter word (which scores 0)
  cliffhanger: 2,          // per word played at cliffhangerBelow seconds or fewer
  cliffhangerBelow: 10,
  wileECoyote: 5,          // per strike
  // Tick-Tock Croc (v7.51.0): every crocEvery valid words while it's equipped, pick 1 of 3 clocks:
  // crocWinChance for +tickTockCroc seconds, else lose crocLoss points. The owner's numbers.
  // v8.24.0 (the owner's call): the seconds are always the full tickTockCroc, at any level and above 60
  // (only the clock's cap applies), and the swamp is dealt for real: usually 2 clocks and 1 croc, but
  // crocTwoChance of the time 2 crocs, so a pick wins (1 - two) x 2/3 + two x 1/3 = 60%.
  ctuSafeHouse: 15,       // v7.67: once a level, the clock dropping under ctuSafeHouseBelow seconds pays this (charm time)
  ctuSafeHouseBelow: 10,
  tickTockCroc: 10,
  crocEvery: 25,
  crocWinChance: 0.6,
  crocTwoChance: 0.2,
  crocLoss: 300,
};

export const CHARM_BONUS = {
  /** 🪙 Insert Coin (id strikeBank): flawless points (no strike) for the 4th strike, then more for the 5th. */
  insertCoinFirst: 500,
  insertCoinSecond: 1000,
  theValve: 20,            // per vowel tile...
  theValveSeconds: 1,      // ...but every word costs this many seconds (v7.29: it was +61/word for free; 2 s in v7.29.0)
  oneRing: 15,             // per E tile (was 30: about +31 a word, now about +15)
  batSignal: 60,
  millenniumFalcon: 60,
  triforceOfCourage: 75,
  powerPellet: 75,
  chaosTheory: 50,
  weDidntStartTheFire: 75,
  inigosRevenge: 250,      // two or more I's
  sherlocksSyntax: 400,    // a palindrome (was 200, and the only way it paid)
  sherlocksRepeat: 60,     // v7.35: any repeated letter (about a third of 5-letter words)
  scoobyStack: 75,
  hyruleHustle: 50,
  luna: 75,
  // Conjunction Junction, Vote for Pedro and LUNA only count words this long (3-letter words
  // made them fire on almost every hand).
  chaseMinLetters: 4,
  theDudeAbides: 40,
  pantsOnFire: 60,
  strangeMagic: 75,
  turtlePower: 75,
  iceAgeBonus: 75,
  powerStarResidual: 15,
  powerStarResidualTrigger: 60, // a single word this big turns it on (was 150; a typical word is ~12)
  momentum: 75,
  beanCounter: 150,
  thrillerNight: 100,
  totallyClueless: 30,
  totallyCluelessBelow: 15,
  perfectlyBalanced: 75,  // words with as many vowels as consonants
  mixtape: 75,             // v7.58: a word starting with the last letter of your previous word (was a chain, 40 → 120)
  rubiksCube: 60,          // rubiksCubeLetters+ letters, no repeated letter (v7.35: was 6+ letters for 150; 5+ fires on about half of 5-letter play)
  rubiksCubeLetters: 5,
  sickCombo: 50,           // word longer than your last one
  // v7.67 (the owner's call): the family charms pay flat points instead of 20-25% (players had to
  // work the percent out). Matched to what the percents paid on average (median word 110-190 in 209
  // runs, about +18-20 a word): Lena fires on 80% of words, Christian on most fast ones, Nicole on 25%.
  lena: 25,                // a D, R, K or N
  nicolesGrace: 75,        // an M, or ending in a vowel
  christiansHoodie: 40,    // a G, A or M within christiansHoodieSeconds of the last word
  christiansHoodieSeconds: 10,
  buffy: 30,               // per word between 8 PM and 8 AM
  pianoManAbove: 30,       // Piano Man Encore: score this much on a word...
  pianoMan: 60,            // ...and your next word earns this
  sacredHeart: 75,         // a J or a D (for JD)
  trueLove: 60,            // an L or a V...
  trueLoveBoth: 200,       // ...or both
  cleverGirl: 30,          // v7.58: words starting with a RAPTOR letter (R, A, P, T, O), 26% of words (was 3 of them anywhere, +60)
  starPower: 125,          // both S and T
  radioactive: 40,         // two of D, E, R...
  radioactiveAll: 120,     // ...or all three
  silentKiller: 75,        // chaseMinLetters+ letters with at most silentKillerMaxVowels vowels (v7.35: was no vowels at all, +200)
  silentKillerMaxVowels: 1,
  recycler: 40,            // WALL-E (v7.35): a word that reuses recyclerLetters+ letters from your last word
  recyclerLetters: 2,
  goldenTicket: 250,
  ditto: 350,              // Ditto! (id duckHuntCombo): 3 words in a row that share a letter
  goldenTicketChance: 0.1,
  finisher: 15,            // added to the last tile's points
  italianRestaurant: 50,   // v7.58: words ending in A, I or O (68% of hands can make one; was ending in AN, 0.4% of words, +100)
  chuckNorrisMultiplier: 2, // v7.58: words ending in Y score this much (was: a random tile turned 2x)
  fluxCapacitor: 88,       // every fluxCapacitorEvery-th word
  fluxCapacitorEvery: 8,
  philsosophyWin: 100,
  philsosophyLoss: 25,
  maxBankedShuffles: 5,    // L Train Shuffle stops adding shuffles at this many (v8.0.2: was 2, under the 3 a run starts with)
  maxBankedChallenges: 5,  // The Final Frontier stops adding Challenges at this many
  gottaCatchEmAll: 300,    // once, for catching all five vowels
  finishHimBelow: 15,      // Flawless Victory: words played with this many seconds or fewer left...
  finishHimMultiplier: 2,  // ...score this much more
  hesOnFireAbove: 60,      // He's On Fire!: words played with more than this many seconds left...
  hesOnFire: 40,           // ...earn this
  survivor: 30,            // v7.35: every word, per strike you're carrying (was +75 on 2 words after a strike)
  theOpposite: 40,         // word shares no letters with your last one
  weWereOnABreakMultiplier: 2, // first word after a shuffle
  imReadyMultiplier: 3,    // first word of each new level
  backpack: 60,            // per PowerPlay used
  eagle: 40,               // word right after one of eagleLetters+ letters
  eagleLetters: 5,
  doubleDragon: 40,        // per boss hit
  nationalTreasureMultiplier: 2, // secret bonus points
  goldenGirls: 75,         // v7.89.0: flat on Golden Round words (was +50%: the last 80 Golden words averaged 139, so ~+70)
  noteStreak: 75,          // when the Word Combo fills
  boxers: 75,              // v7.89.0: flat a word while one strike from game over (was +50%: median word 135-152)
  crossTheRoad: 150,       // v7.58: every crossTheRoadWords-th word of crossTheRoadLetters+ letters, in a row or not
  crossTheRoadWords: 3,
  crossTheRoadLetters: 5,
  aTeam: 75,               // words starting with A
  conjunctionJunction: 90, // letters in alphabetical order
  voteForPedro: 75,        // Average Joe's (id kept): 4+ letters, every tile worth 1 point (v7.58: was +50)
  formVoltron: 75,         // uses a combo tile
  titansPerCharm: 4,       // per charm equipped, every word
  // v7.18 charms. Trade-offs first: they cost points (or safety) and give time back.
  brewstersMillionsCost: 15,   // per word
  hammerTimeSlowPercent: 15,   // the clock ticks this much slower...
  hammerTimeCost: 10,          // ...and every word scores this much less
  mrGlass: 75,                 // per word, with one fewer strike
  mrGlassStrikes: 1,
  honeyShrunk: 60,             // per word, with one fewer tile in hand
  happyAccidentSeconds: 0,     // the first invalid word each level costs this instead of a strike (v7.35: was 10; now free)
  wileECoyote: 150,            // per strike (plus TIME_BONUS.wileECoyote)
  turboButtonLetters: 6,       // v7.89.0: fewer letters to fill the PowerPlay meter (was 20%: 5 at levels 1-3, 6-12 later)
  littleMacHits: 1,            // fewer hits a boss round needs
  doubleDare: 250,             // per Challenge used, win or lose (v7.35: was 75)
  doubleDareChallenges: 1,     // ...and this many Challenges when equipped
  myPrecious: 100,             // per unused shuffle, at each level-up
  flagpolePerSecond: 10,       // per second on the clock, at each level-up
  supermarketSweep: 60,        // a word within supermarketSweepSeconds of a new hand
  supermarketSweepSeconds: 3,
  sesameStreet: 75,            // words with the letter of the level
  sesameLetters: 'RSTLNDCMPBGH',
  hungryHippos: 80,            // a word that uses every vowel in your hand...
  hungryHipposMinVowels: 2,    // ...when the hand has at least this many
  // v7.62.0 content drop (docs: CLAUDE.md "Content drop v7.62.0").
  stonksPerLevel: 8,           // Stonks: 4+ letter words earn this x the run level (+40 at 5, +120 at 15)
  stonksLetters: 4,
  // v8.25.0 drop. 🦕 Digivolve!: points a word by run level (it evolves at levels 4 and 7).
  digivolve: [{ fromLevel: 1, points: 20, form: 'Agumon' }, { fromLevel: 4, points: 50, form: 'Greymon' }, { fromLevel: 7, points: 100, form: 'MetalGreymon' }],
  dreamTeamPerUpgrade: 25,     // 🏅 The Dream Team: per upgraded charm held...
  dreamTeamMax: 100,           // ...up to this a word
  castAway: 80,                // 🏐 Cast Away: every word, and you can't shuffle
  natural20Jackpot: 400,       // 🐲 Natural 20: a d20 every word; a 20 pays this...
  natural20High: 40,           // ...and a roll from natural20HighFrom to 19 pays this (about +30 a word on average)
  natural20HighFrom: 15,
  clickSeconds: 8,             // ⏯️ Click: once per level, the clock pauses this many real seconds
  rstPriceShare: 0.5,          // 🏪 RST Video: Video Store checkouts cost this share (rounded up), restocks are free
  adventureCards: 4,           // 📜 Choose Your Own Adventure: PowerPlay offers show this many cards
  // I Feel the Need… for Speed (v7.66.0 rework, the Danger Zone is gone): 4+ letter words played
  // within speedSeconds of play time of the last one build a streak. The first only starts it; from
  // the 2nd: +speedStep, +2x, +3x... up to speedMax a word. A slow or short word starts over.
  speedLetters: 4,
  speedSeconds: 4,
  speedStep: 25,
  speedMax: 150,
  keymaster: 750,              // v7.89.0: Score Gates that pay anything pay this much more (was +50%: gates averaged 2,052, median 1,000)
  keymasterFromScore: 5000,    // ...and it's only offered from this score (it does nothing before a gate)
  freakyFridayMultiplier: 3,   // Freaky Friday: an anagram of an earlier word this run scores this
  freakyFridayLetters: 4,      // ...when it has this many letters or more
} as const;

/**
 * Shine Bright Like a Diamond (v7.62.0): gem tiles from long words while it's equipped (letters →
 * word multiplier). One step above GEM_TILES, plus a x2 gem for 5-letter words.
 */
export const SHINE_BRIGHT_GEMS: Record<number, number> = { 5: 2, 6: 4, 7: 5, 8: 6 };

/**
 * Boss rounds (data/bosses.ts): every `everyLevels` levels, the next `words` valid words face a
 * boss rule. Land `hitsToWin` words that follow it to earn the Boss Badge; `closeHits` or more
 * pays a consolation. Rewards climb with each boss level in a run (the last entry repeats).
 * Badge time skips the per-level shrink (it's earned, like the run-savers) but is still halved
 * above the overflow line, so a badge can't overfill the bank.
 */
export const BOSS = {
  everyLevels: 3,
  words: 8,
  hitsToWin: 6,
  closeHits: 4,
  rewards: [
    { points: 200, seconds: 5, closePoints: 50 },
    { points: 350, seconds: 8, closePoints: 90 },
    { points: 500, seconds: 10, closePoints: 125 },
    { points: 700, seconds: 12, closePoints: 175 },
    { points: 900, seconds: 15, closePoints: 225 },
  ],
} as const;

/**
 * Power words (secret words with an effect, data/secretBonuses.ts `effect`). Each one fires at most
 * once per level. Slot seconds go through bonusTime() like other item time; freeze and slow add no
 * time to the bank, they only hold or slow the clock.
 */
export const POWER_WORD_EFFECTS = {
  // v7.97.0 (the owner's call): lighting a hinted power word's tiles costs this many seconds off the clock
  // (one flat cost for every power word; the prize stays whole). Never leaves the clock under 1 second.
  lightSeconds: 5,
  // v8.10.0 (the owner: SLOT usually paid 1 second): 3 / 5 / 10 seconds (was 1 / 3 / 10), and it pays exactly what the
  // reels show at any level (it went through the charm-time shrink and the half-above-60 rule before).
  slot: [
    { seconds: 3, chance: 0.5, reels: '🍒' },
    { seconds: 5, chance: 0.35, reels: '🔔' },
    { seconds: 10, chance: 0.15, reels: '7️⃣' },
  ],
  // v8.10.0 (the owner: TWIN gave about 3 seconds): x3 the word time of your longest word so far (at this level), up to
  // twinMaxSeconds, paid in full. It used the highest-scoring word, which could be a 3-letter word worth 0 seconds.
  twinMultiplier: 3,
  twinMaxSeconds: 20,
  freezeSeconds: 10,
  slowWords: 3,
  slowFactor: 2,          // the clock ticks this many times slower
  healFallbackPoints: 100, // HEAL with no strike to remove
  rewindLevelOneSeconds: 3, // REWIND at level 1, where the clock can't go slower
  spiceMultiplier: 3,      // SPICE: the next word's multiplier
  // v8.9.0: five more power words. Each pays `fallbackPoints` when it has nothing to give
  // (ANVIL with no charm to upgrade, DECK at the shuffle cap, GOLDEN when a Golden Round is already
  // starting, SHINY with a bigger gem already waiting).
  deckShuffles: 2,         // DECK: free shuffles
  deckMaxShuffles: 5,      // DECK never takes you past this many shuffles (like L Train Shuffle's cap)
  shinyGem: 3,             // SHINY: the gem tile's word multiplier
  fallbackPoints: 150,
} as const;

/** Most charms a player can have at once; a new one beyond this replaces one. */
export const CHARM_SLOTS = 5;

/**
 * Charm upgrades (v7.33): with every slot full, a charm offer can also upgrade one equipped charm
 * (once per charm). An upgraded charm's point bonuses pay this much more. Stats: 49% of charm
 * offers from level 6 on were passed, because a full set had nothing left to gain.
 */
export const CHARM_UPGRADE = { percent: 50 } as const;

/**
 * Charm sets (v7.41, data/charmSets.ts): holding every charm of a themed set pays these points on
 * every valid word (a 2-charm set, a 3-charm set). For scale: Honey, I Shrunk the Kids pays +60 a
 * word for one slot and a smaller hand; a pair costs two slots of charms that were rarely picked.
 * pullChance: with part of a set held, the chance a charm offer swaps its last card for a missing
 * piece (when one can be offered).
 */
// v7.61.0: sets pay as you build. A whole set was held in 2 of 56 runs (set charms were picked 13% of
// the time offered, against 26% for a charm), since nothing paid until the last piece. Now 2 of a
// 3-charm set pays `trioPartial`, and the full trio pays `trio` (was 100).
export const CHARM_SET_BONUS = { pair: 50, trio: 150, trioPartial: 50, pullChance: 0.5 } as const;

/**
 * v7.42: four mechanics borrowed from other games.
 * LAST_WORDS: when a run ends, one untimed word from the final hand scores x multiplier.
 * HEAD_START: each run that ends before `untilLevel` adds `perRun` seconds to that player's next
 *   starting clock, up to `max`; reaching the level clears it (services/headStart.ts).
 * SKILL_SHOT: each new level (from level 2; never a run's opening hand) lights one tile; using it in the level's first word pays `base`, plus
 *   `step` for each level in a row it was hit, up to `max`.
 * GEM_TILES: a word of this many letters turns one tile of the next hand into a word-multiplier
 *   gem (6 letters x3, 7 x4, 8+ x5). Natural x2 tiles show up on 15% of draws, so a gem has to beat that.
 */
export const LAST_WORDS = { multiplier: 3 } as const;
/**
 * 💡 Final Jeopardy (v7.75.0, the owner's design): on the Last Words card, before a tile can be
 * tapped, bet 5% or 10% of your score (never more than `cap`), or don't. Then a category flips over;
 * a last word that fits it wins the bet, anything else (or no last word) loses it. Simulated (random
 * final hands): the categories can be met 48-86% of the time, about 60% overall.
 */
// betSeconds (v7.93.0, the owner's call): a bet starts a clock to spell the last word; no bet, no clock.
export const FINAL_JEOPARDY = { percents: [5, 10], cap: 3000, roundTo: 10, betSeconds: 30 } as const;
export const HEAD_START = { perRun: 3, max: 15, untilLevel: 4 } as const;
// fromLevel: the first level that lights a tile (a run's opening hand never does: v7.44.6).
// introShows: times a player sees the explainer card.
export const SKILL_SHOT = { base: 50, step: 25, max: 200, introShows: 2, fromLevel: 2 } as const;
export const GEM_TILES: Record<number, number> = { 6: 3, 7: 4, 8: 5 };
/** Times a player sees the gem explainer card (v7.53.1), like Skill Shot's intro. */
export const GEM_INTRO_SHOWS = 2;

/**
 * v7.43: three more mechanics borrowed from other games.
 * (FORK, Easy Street / Danger Zone, was removed in v7.66.0: nobody picked a route that cost time.
 * Its levels now deal a SCRATCH ticket, below.)
 * HOLD_SLOT: the Hold slot comes from a charm (v7.45, `charmId`): while it's equipped, one tile can be
 *   parked in a slot that survives new hands and shuffles. It used to open for everyone at level 4.
 * GRUDGE: beating a boss that got away from this player before pays its badge points times this.
 */
/**
 * Scratch-off ticket (v7.66.0, the owner's design; replaces the Fork at its levels). A 3x3 card with
 * `skulls` skulls: each scratch reveals a prize that REPLACES the one you hold, so you bank when you
 * like what you have; a skull wipes it. The first scratch is always safe. Prizes are dealt at random
 * from `prizes` by `weights` (charms only with an open slot, PowerPlays only with an empty pocket),
 * so no two tickets look alike. Points are prizes (grow with the level); time pays in full.
 * Charms and PowerPlays come from the most-picked ones in the usage stats (good ones).
 */
export const SCRATCH = {
  levels: [4, 7, 11],
  squares: 9,
  skulls: 2,
  prizes: {
    points: [150, 250, 400, 600],
    time: [5, 10, 15],
    shuffle: [1, 2],
    challenge: [1],
  },
  weights: { points: 3, time: 2, shuffle: 1.5, challenge: 1, charm: 1, powerplay: 1, tile: 0.8 }, // tile: a Collector's Tile (v7.96.0)
  charms: ['powerGlove', 'sTierScorer', 'goldenTicket', 'theDudeAbides', 'finisher', 'chaosTheory', 'oneRing', 'thrillerNight', 'strikeBank', 'theOpposite', 'pianoManEncore', 'glitchInTheCode'],
  powerPlays: ['timeBoost', 'neosChoice', 'multiverseOfSadness', 'plinko', 'biglyScore', 'gumpLuck', 'letterUpgrade'],
} as const;
export const HOLD_SLOT = { charmId: 'holdThatThought' } as const;
/**
 * ♟️ Deep Blue (v8.21.0, the owner's design): a charm with a PLAY IT button that puts the longest everyday word
 * the hand can spell on the stage (the player still submits). `uses` taps, then it breaks for the run. After
 * `nudgeAfterWords` valid words without a use, the button bounces once a word as a reminder.
 */
export const DEEP_BLUE = { charmId: 'deepBlue', uses: 3, minLength: 3, nudgeAfterWords: 10 } as const;
export const GRUDGE = { multiplier: 2 } as const;

/**
 * Bones (v7.44, services/bones.ts): a run that ends at `minLevel` or later, holding a charm, leaves
 * its final hand behind. A player reaching that level may find it (at most `perRun` ghosts a run):
 * a word of `minLetters`+ from those tiles within `seconds` wins one of the charms. Bones older
 * than `maxAgeDays` are ignored; a run loads the newest `fetch` when it starts.
 */
// v7.96.6 (the owner: "I haven't seen bones in a while"): it fetched the newest 60, mostly the family's own runs
// (skipped), and needed the exact level, so a player named Dad had 0 ghosts at levels 2, 4 and 5. Now the newest 200,
// any ghost that fell at or below the level reached (an exact match first), and `chance` a level-up so it spreads out.
export const BONES = { minLevel: 2, minLetters: 5, seconds: 30, perRun: 1, maxAgeDays: 30, fetch: 200, chance: 0.5 } as const;

/**
 * Mystery Tape (v7.41): now and then the last card of a PowerPlay offer is a face-down tape. It
 * hides one PowerPlay from `pool` (the ones picked under 12% of the time in the usage stats: 146
 * runs, Nov 2026) and pays `points` on the spot for taking it blind (a prize: grows with the
 * level). Only pocket PowerPlays go in the pool: nothing that fires on pick, no bets, no time cards.
 */
// v7.61.0: taken in 62% of the offers that showed it, but 31% of the PowerPlays it handed out were
// never used (4% of face-up picks), so it now pays `points` on take and `usePoints` more on use.
export const MYSTERY_TAPE = {
  chance: 0.25,
  points: 75,
  usePoints: 100,
  pool: [
    'cassiesClue', 'carmenSandiego', 'yoshisWildRide', 'tetrisTouch', 'letterUpgrade', 'schruteBucks',
    'captainPlanet', 'whoYouGonnaCall', 'buyAVowel', 'moreThanMeets',
    'withGreatPower', 'cowabunga', 'warioWarp', 'shapeshiftersTongue', 'hookshot', 'shakeItLikeAPolaroid',
    'ludicrousSpeed', 'duckHunt', 'actClear', 'echoesOfThePast', 'holdOntoYourButts', 'upsideDown',
    'rescueDrop', 'luckyCharms',
  ],
} as const;

/**
 * Arcade mini-games (v7.38.0): spelling one of these words opens a quick side game (Play or Skip).
 * Points only, paid as a prize (grows with the level, prizeFor). Once per run each, like a secret.
 */
export const MINI_GAME_VALUES = {
  pong: { toWin: 3, prize: 400 },                                   // GAME: first to 3 beats the CPU
  // MOLE: bop moles for 10 s. v8.22.0 (the owner: too easy): moles stay up 0.55-0.8 s (was 0.8-1.1) and pop every
  // 0.3-0.6 s (was 0.38-0.76), and 1 in 5 is a bad mole (badChance): bop it and the game ends on the spot (you keep
  // what you had). Simulated: casual ~+262 (was ~+417), good ~+365 (~+438), expert ~+420 (~+443).
  mole: { seconds: 10, perMole: 20, goldMole: 100, goldChance: 0.08, badChance: 0.2, upMs: 550, upExtraMs: 250, spawnMs: 300, spawnExtraMs: 300 },
  claw: { plush: 200, plushSlip: 0.25, trophy: 600, trophySlip: 0.7 }, // CLAW: aim and drop; it can slip
  darts: { darts: 3, bull: 100, inner: 50, outer: 20 },            // DART: 3 darts at a drifting crosshair
  goal: { kicks: 3, perGoal: 100, hatTrick: 400 },                 // GOAL: 3 penalties, the keeper dives at random
  dice: { triple: 300, straight: 200, pair: 100, perPip: 5 },      // DICE: roll 3, hold, reroll once
  bowl: { strike: 300, spare: 150, perPin: 15 },                   // BOWL: time the aim, one spare ball
  golf: { strokes: 3, prizes: [300, 150, 50] },                    // TEE: hole in one, two strokes, three
  hoops: { shots: 3, swish: 100, bank: 60, perfect: 100 },         // NET: 3 free throws, +100 for 3 swishes
  // v7.46.0 (LANE reuses bowl):
  ringToss: { rings: 3, ringer: 100, rim: 50, near: 20 },          // RING: toss 3 rings at a drifting bottle
  riff: { lengths: [3, 4, 5, 6], perRiff: 60, allBonus: 100, stepMs: 520 }, // NOTE: repeat the riff; a miss ends it
  striker: { swings: 3, bell: 120, close: 60, low: 20, allBells: 100 }, // NAIL: ring the bell on the high striker
  pitStop: { tires: 4, taps: 4, tiers: [{ under: 3.5, points: 300 }, { under: 5, points: 200 }, { under: 7, points: 100 }], slow: 50 }, // TIRE: 16 taps, beat the clock
  // RIDE: release in the green to clear the loop. v8.25.0: the green moves and shrinks each ride (it was a fixed
  // 14% of the bar at 68-82%, a 0.24 s window in the same spot every time). greenWidths is the share of the bar by
  // ride, greenFrom/greenTo where the green may start, wobble the yellow on each side, fillMs a full bar's hold.
  coaster: { rides: 3, clean: 120, wobbly: 60, allClean: 100, greenWidths: [0.13, 0.11, 0.09], greenFrom: 0.3, greenTo: 0.78, wobble: 0.06, fillMs: 1700 },
  seal: { seconds: 10, perSecond: 25, fullBonus: 100 },            // SEAL: keep the ball on the nose
  monte: { rounds: 3, perFind: 100, allBonus: 100, swaps: [3, 4, 6], swapMs: [800, 650, 520], moveShare: 0.6 }, // v7.96.8: was 5/7/9 swaps at 420/300/210 ms               // DEAL: find the queen, 3 rounds
  // v7.56.0: five more words, each a new kind of play (reaction, feel, logic, catching, dodging).
  lure: { casts: 3, whopperMs: 400, keeperMs: 650, minnowMs: 1000, whopper: 120, keeper: 70, minnow: 30, allWhoppers: 100, waitMs: [1300, 3600] }, // LURE: tap when the bobber dips
  dial: { seconds: 20, numbers: 3, size: 40, glow: 3, perNumber: 100, cracked: 150 }, // DIAL: find the combination by feel
  wire: { bombs: 3, seconds: 8, perBomb: 100, allBonus: 150 },     // WIRE: follow the manual, cut the right wire
  nest: { seconds: 10, perEgg: 20, golden: 100, rotten: 20, goldenChance: 0.07, rottenChance: 0.16, spawnMs: [420, 650] }, // NEST: catch the eggs
  leap: { seconds: 15, lanes: 5, perLane: 60, home: 150 },         // LEAP: hop across five lanes of traffic
  // MATH (v7.64.0, the owner's idea): a 10-second quiz, 4 answer buttons. Each right answer pays
  // perRight + streakStep for every right answer before it in a row (60, 80, 100...); a wrong one
  // costs nothing but resets the streak. Single digits first, two digits after hardAfter right.
  // At 1.5-2 s an answer: 5 right in a row +500, 6 +660, 7 +840.
  math: { seconds: 10, perRight: 60, streakStep: 20, hardAfter: 3 },
  // SPIN (v7.74.0): 🎡 Spin & Solve, Wheel of Fortune. Wedges pay per letter found; 0 is BANKRUPT
  // (the pot is wiped), -1 is a FREE SPIN. Only a solved puzzle pays. Simulated (solving at half the
  // letters shown): about 247 on average, 425+ for the best 10%, solved 94% of the time.
  wheel: { seconds: 45, wedges: [50, 75, 100, 150, 0, 50, 75, 100, 200, -1], vowelCost: 25, solveBonus: 100 },
} as const;

/**
 * Score gates (v7.39.0): crossing a score opens a one-time event. 10,000: unscramble a password
 * (44% of runs got there in the stats). 30,000: a bonus stage on its own clock (11% of runs).
 * Points only and flat (no level boost): the numbers on the card are what it pays.
 */
export const GATES = {
  // v7.61.0: the marker under the score lights up this many points before the next gate.
  markerGlowWithin: 2000,
  password: { score: 10000, seconds: 20, solve: 1000, hint: 500, miss: 250 },
  // v7.76.0: 🔺 Winner's Circle (the $25,000 Pyramid), the owner's pick for the open 20,000 spot (36% of
  // runs reach it, against 47% at 10,000 and 27% at 30,000). Three clues from the game's own
  // definitions; spell each answer from an 8-tile board (its letters + extras) in `seconds` total.
  // Each clue pays its rung; all three pay `sweep` more (2,000 total). PASS skips a clue for nothing.
  winners: { score: 20000, seconds: 40, rungs: [200, 400, 600], sweep: 800, extraTiles: 4 },
  bonusStage: { score: 30000, seconds: 30, multiplier: 3, handSize: 10, perLetter: 25 }, // each word: (its score + 25 a letter) x3
  // v7.49: 9% of Nov 12-15 runs passed 50,000 and 2% passed 70,000. Points (and a badge), never
  // time: late runs are clock-limited, and time would undo Overtime.
  // 50,000: the Word Ladder. Rung N needs a word of rungs[N]+ letters within secondsPerRung; each rung
  // cleared sets the pot (pots[N]). Bank any time; a missed rung loses the pot.
  ladder: { score: 50000, rungs: [3, 4, 5, 6, 7, 8], pots: [250, 500, 1000, 2000, 4000, 8000], secondsPerRung: 15, handSize: 10 },
  // 70,000: the Big One. A hand hiding an 8-letter word; your longest word in `seconds` pays by
  // length. Reaching the gate means the 70K Club flair (data/flair.ts), revealed when the run ends.
  bigOne: { score: 70000, seconds: 45, prizes: { 8: 5000, 7: 2500, 6: 1000 } as Record<number, number>, extraTiles: 2 },
} as const;

/**
 * Long-word boost (v7.34): charm points on a word pay this many percent more, by word length
 * (longer words use the last entry). Charm bonuses are flat, so a 4-letter word with a typical
 * charm set averaged 148 points against 138 for a 7-letter word; now long words win on score too.
 * Simulated effect on points per word: 3-5 letter play +2%, 5-letter play +17%, longest-word play +35%.
 */
export const CHARM_LENGTH_BOOST: Record<number, number> = { 5: 25, 6: 50, 7: 100, 8: 150 };

/**
 * PowerPlay point prizes grow with the run level (v7.34): +perLevel per level after the first, up
 * to max times the listed prize (a 300 prize pays 450 at level 6, 600 at level 11, 750 from level
 * 16). Time bonuses shrink 5% a level, so fixed prizes fell behind: time cards were taken 63% of
 * the time they were offered. Losses, costs and wagers stay as listed.
 */
export const PRIZE_GROWTH = { perLevel: 0.1, max: 2.5 } as const;

/** Time bank maximum while the Power Glove charm is equipped. */
export const POWER_GLOVE_BANK_MAX = 120;
/** v8.8.1 (the owner's pick): while Power Glove is held, words keep their full time until the clock passes this
 * (normally timeBank.overflowAbove, 60). Simulated over 4,000 runs on the real clock rules: today's glove (only the
 * 120 ceiling and +15 sec) bought a casual player about 2 words and a strong player none; with this, about 5 more words
 * for a casual player and 8 for a strong one (237 → 245), no extra level. 90 gave strong players +15 words and a level. */
export const POWER_GLOVE_FULL_TIME_UNTIL = 75;

/**
 * Greatest Hits (v7.52.0, the owner's idea): replay a word until it "goes platinum". The first
 * time a 3-letter word is played 3 times in a run it goes GOLD (+500); a 4-letter word played
 * 4 times goes PLATINUM (+1,000); 5 letters 5 times DIAMOND (+1,500), and so on. Each record
 * pays once a run, in any order, as a separate reward (not multiplied, never boosted by level).
 * Simulated (best word for each length, 8-tile hands): 3x3 in 98% of 59-word runs; 4x4 in 23%
 * of 59-word runs and 94% of 180-word runs; 5x5 in 6% of 180-word runs and 26% of 292-word
 * runs; 6x6 and up about never. Matching letters to plays keeps it from being farmed.
 */
export const GREATEST_HITS = {
  tiers: [
    { letters: 3, points: 500, title: 'GOLD', icon: '📀' },
    { letters: 4, points: 1000, title: 'PLATINUM', icon: '💿' },
    { letters: 5, points: 1500, title: 'DIAMOND', icon: '💎' },
    { letters: 6, points: 2000, title: 'HALL OF FAME', icon: '🏛️' },
    { letters: 7, points: 2500, title: 'LEGEND', icon: '🎤' },
    { letters: 8, points: 3000, title: 'ICON', icon: '👑' },
  ],
  /** The tracker chip shows a word once it has this many plays toward its record. */
  chipFrom: 2,
} as const;

/**
 * Quack Attack (v7.54.0, the owner's idea): playing QUA a fourth time in one run. QUA-QUA-QUA-QUACK!
 * Your next 4 words score x4 (charm points too), and the 🦆 Quack Pack flair is yours for good.
 * The bag has one Q per 100 tiles, so it's a long-run jackpot: simulated, about 0% of 59-word runs,
 * 4% of 180-word and 18% of 292-word runs by chance, and 86-87% of 180+ word runs for a player
 * who keeps Q, U and A until they meet.
 */
/**
 * 🤠 The Magnificent Seven (v8.11.0, the owner's design): level 7's own event, once a run. The first word of
 * `wordLength`+ letters played on level `level` calls the Seven to Defend the Village: a card where the run's
 * clock waits, `seconds` on its own clock and a fresh `handSize`-tile hand. Every letter of a real word knocks
 * out one of Calvera's `bandits` bandits (a word of `volleyLetters`+ letters counts double). Pays `perBandit`
 * a bandit (a prize: grows with the level); driving off the whole gang adds `fiestaPoints` (also a prize) and
 * `fiestaSeconds` on the run's clock, paid in full. Falling short costs nothing.
 */
export const MAGNIFICENT_SEVEN = { level: 7, wordLength: 7, bandits: 40, seconds: 45, handSize: 10, volleyLetters: 7, perBandit: 15, fiestaPoints: 500, fiestaSeconds: 7 } as const;
export const QUACK_ATTACK = { word: 'QUA', plays: 4, multiplier: 4, words: 4, flairId: 'quackPack' } as const;

/**
 * Blue Steel (v7.57.0, the owner's idea, Zoolander): playing ZOO a fourth time in a run makes the
 * next valid word score x5 on its whole score (tiles, charms, every bonus line, the Danger Zone),
 * once a run, and earns the Ridiculously Good-Looking badge for good. One Z per 100-tile bag, so,
 * like Quack Attack, it's a long-run jackpot.
 */
export const BLUE_STEEL = { word: 'ZOO', plays: 4, multiplier: 5, flairId: 'blueSteel' } as const;

// 📼 The Video Store (v7.96.0, the owner's design and picks): opens after the level-up card on every
// other level (2, 4, 6...) with the run's clock paused. Everything costs seconds off your clock.
// Clock data (the old Fork events): at level 4 the median player held 43 s (10% held 8 s or less), so
// one rental is about a fifth of a typical clock and you can never spend below `keepAtLeast`.
export const VIDEO_STORE = {
  firstLevel: 2,
  every: 2,                 // levels 2, 4, 6...
  prices: { charm: 8, fragile: 6, powerPlay: 5, poster: 6 } as Record<'charm' | 'fragile' | 'powerPlay' | 'poster', number>,
  restockBase: 2,           // the first restock costs 2 s...
  restockStep: 1,           // ...and each one after costs 1 more
  keepAtLeast: 15,          // a purchase can't take your clock under this
  walkOut: 150,             // walking out with nothing pays this (a prize: grows with the level)
  tradeBack: 0.5,           // a traded-in charm gives back half its price in seconds (all of it when upgraded)
  tileChance: 0.4,          // the second tape is a Collector's Tile this often (else a PowerPlay)
} as const;

// 🎬 Genre Levels (v7.96.0): words that fit a genre pay +perStar per ★ on every word, up to maxStars.
// A genre gains ★ from a poster in the Video Store, or by itself every `playsPerStar` words that fit it.
// v7.96.7 (the owner's call): Shorts is exactly 3 letters (was 3-4), +15 a ★ (was +5), a ★ every 12 (was 20):
// 3-letter words are 51% of a casual player's words and 13% of a long-word player's (3-4 letters was 89% / 45%).
// Simulated (8-tile hands, 54 words a run): a casual player's words fit Shorts 89%, Cult Classics 17%,
// Sequels 9%, Musicals 3%, Remakes 3%, Epics 0%; a player aiming long fits Shorts 45%, Epics 22%,
// Musicals 20%, Cult Classics 18%, Sequels 12%. Rare genres pay more per star, so a ★ is worth about
// +2 to +7 points a word on average, and much more to a player who leans into it.
export const GENRE_VALUES = {
  maxStars: 5,
  perStar: { shorts: 15, epics: 25, sequels: 30, cult: 25, musicals: 20, remakes: 40 } as Record<string, number>,
  playsPerStar: { shorts: 12, epics: 10, sequels: 10, cult: 10, musicals: 10, remakes: 10 } as Record<string, number>,
} as const;

// 💿 Collector's Tiles (v7.96.0): bought in the Video Store (or found on a scratch-off), they're yours for
// the run. Each one lands on a tile of your next hand, and after you play it, it comes back on a later
// hand (`returnChance` a hand). At most `max` a run.
export const COLLECTOR = {
  prices: { chrome: 8, holo: 6, static: 7, rewind: 7 } as Record<'chrome' | 'holo' | 'static' | 'rewind', number>,
  chromeMultiplier: 2,      // 💿 Chrome: a word using it scores x2
  holoPoints: 25,           // ✨ Holo: +25 points in any word
  rewindSeconds: 3,         // ⏪ Rewind: +3 seconds when a word uses it
  // Chance a played tile lands again on each new hand. v7.100.5 (the owner's call): the 📺 Static blank is too strong to
  // see every other hand, so it comes back about 1 hand in 7 (0.15), the others about 1 in 2.
  // v8.11.1 (the owner's call): Rewind too. +3 sec every other hand was free time; now 1 hand in 7 like Static.
  returnChance: { chrome: 0.5, holo: 0.5, static: 0.15, rewind: 0.15 } as Record<'chrome' | 'holo' | 'static' | 'rewind', number>,
  max: 4,
} as const;
