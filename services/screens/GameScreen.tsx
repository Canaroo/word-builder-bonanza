// Game logic and state. Layout lives in GameScreenView.tsx.
import type { RunEnding } from '../../components/RunOverCard';
import React, { useReducer, useEffect, useCallback, useMemo, useState, useRef } from 'react';
import { GameState, Tile, WordData, Milestone, Charm, PowerPlay, ScoreCalculationResult, ScoreBonusInfo, LogEntry, WordLogEntry, EventLogEntry, GameOverLogEntry, TimeLedger, MiniGameId } from '../../types';
import { RACK_SIZE, HAND_SIZE, BALANCE_REPLACE_COUNT, VOWELS, INITIAL_SHUFFLES, MAX_STRIKES_INITIAL, SUPER_HAND_BONUS, TILE_DISTRIBUTION, INITIAL_CHALLENGES, COMBO_TILES } from '../../constants';
import * as gameUtils from '../gameUtils';
import { MILESTONES_LIST } from '../../data/milestones';
import { CHARMS_LIST, UPGRADABLE_CHARM_IDS, NO_LENGTH_BOOST_CHARM_IDS } from '../../data/charms';
import { GAMBLE_CARD_IDS, type GambleResult } from '../../components/GambleCard';
import { POWER_PLAYS_LIST, INSTANT_POWER_PLAY_IDS, TIME_CARD_IDS } from '../../data/powerPlays';
import { MINI_GAMES } from '../../data/miniGames';
import { gatePassword, RECENT_PASSWORDS } from '../../data/gates';
import { EASTER_EGGS } from '../../data/easterEggs';
import { recordFound, collectionProgress } from '../collection';
import { WORD_BONUSES } from '../../data/wordBonuses';
import { soundService } from '../soundService';
import { wordFx } from '../juice';
import { playCounts, greatestHitFor, nextHit } from '../greatestHits';
import { dictionaryService } from '../dictionaryService';
import { seededStream, markScoredRunPlayed, type DailyRun } from '../daily';
import { missedWordsService } from '../missedWordsService';
import { storage, STORAGE_KEYS } from '../storage';
import { playerKey } from '../players';
import { showToast } from '../toast';
import { assignTilesToWord } from '../rackMatch';
import { pickAutoWord } from '../autoWord';
import { SECRET_BONUSES } from '../../data/secretBonuses';
import { useDocumentVisible } from '../useDocumentVisible';
import { explainScoreBonus } from '../scoreBonus';
import { addWordMultiplier, lengthMultiplier, refillCount, clampTime, advancePowerPlayMeter, bankMax, handSizeFor, levelFor, bossCloseHits, charmUpgradePoints, charmLengthPoints, charmLengthBoostFor, charmMultiplierPoints, itemMultiplierIn, prizeFor, prizeScaleFor, charmCardPay, tickMsFor, clockSpeedFor, timeForWordAtLevel, taxWordTime, snitchTargetFor, catchVowels, slotPayout, powerWordReady, twinSeconds, bossNumberFor, bossRewardFor, advanceBoss, bossHitsToWin, levelUpInfo, powerWordInfo, continueCost, plinkoPayout, hotTubSeconds, dailyDoubleWager, bonusTime, charmTimeAt, wordTimeScaleFor, meterLettersFor, levelTierFor, tamagotchiFeed, tamagotchiPot, blackjackPayout, blackjackCard, rivalScore, rivalRateFor, wordPointsIn, redrumReverse , missionById, crocDeal, crocBoardFor } from '../rules';
import { GAMEPLAY, CHARM_BONUS, CHARM_SLOTS, CHARM_UPGRADE, POWER_GLOVE_BANK_MAX, TIME_BONUS, POWER_PLAY_VALUES, BOSS, POWER_WORD_EFFECTS, GATES, GEM_INTRO_SHOWS, QUACK_ATTACK, BLUE_STEEL , FRAGILE } from '../../config/gameplay';
import { GameScreenView, GameScreenViewProps, ModalContent } from './GameScreenView';
import { recordMissionEvent } from '../missions';
import { currentStreak, powerWordBonusFor, recordBossBadge } from '../progression';
import { recordBlingWin, hasFlair } from '../flair';
import { PHOENIX_DOWN } from '../../config/progression';
import { payingSets, setPullCandidates, completedSets, breakfastClubOffer } from '../../data/charmSets';
import { CHARM_SET_BONUS, MYSTERY_TAPE, LAST_WORDS } from '../../config/gameplay';
import { headStartSeconds } from '../headStart';
import { grudgeFor, grudgeTaunt, recordBossResult } from '../grudges';
import { pickBone, refreshBones, markLooted, type Bone } from '../bones';
import { currentPlayer } from '../players';
import { BONES, MAGNIFICENT_SEVEN } from '../../config/gameplay';
import { SCRATCH, HOLD_SLOT, DEEP_BLUE, GRUDGE, SKILL_SHOT } from '../../config/gameplay';
import { dealScratch, type ScratchPrize } from '../scratch';
import { dealShelf, storeOpensAt, restockCost, canAfford, tradeInValue, genreById, collectorInfo, earlierKeys, genrePay, countGenrePlays, playsPerStar, GENRES, COLLECTOR_RULE, canTakeBack, returnBlock, type Tape, type StoreLine } from '../../data/videoStore';
import { introSeen, markIntro } from '../intros';
import { VIDEO_STORE, GENRE_VALUES, COLLECTOR } from '../../config/gameplay';
import { pocketSize, levelProgressFor, natural20Pay, nineToFivePay, rstPrice, wordTaxAboveFor, boostHeadline, gemMultiplierFor, boardGoldSquare, lastValidWord, rhymesWith, skillShotPoints, freakyFridayMatch, jengaPot, nextSpeedStreak, speedStreakPoints, finalCategoryDeal, finalJeopardyTotal, insertCoinStatus, FINAL_CATEGORIES, CENTER_SQUARES, centerSquareClaim, centerSquareLines, centerSquarePrize } from '../rules';
import { findPowerWordHint, powerWordHintStands, canLightPowerWord } from '../powerWordHint';
import { BOSSES, bossById, pickBoss } from '../../data/bosses';
import { sendStat, statId } from '../stats';
import { musicService } from '../musicService';
import { getBonusMedia } from '../../data/bonusMedia';
import type { MissionEvent } from '../../data/missions';


interface GameScreenProps {
  playerName: string;
  onGameOver: (gameState: GameState) => void;
  onSaveGame: (state: GameScreenState) => void;
  /** Back to the start screen without saving (End run, or a copy that lost its save slot). */
  onLeaveRun?: () => void;
  isResuming: boolean;
  onTimeLow: (isLow: boolean) => void;
  onGoldenRoundChange: (isGolden: boolean) => void;
  /** A boss round started or ended (App draws the boss frame). */
  onBossRoundChange?: (isBoss: boolean) => void;
  onScoreUpdate: (oldScore: number, newScore: number) => void;
  /** Credits earned (or spent, if negative); label replaces the default toast. */
  onLexCoinChange: (amount: number, label?: string) => void;
  tileClass: string;
  powerWord?: string;
  /** A Daily Run (v7.30): seeded tiles, offers and bosses, and its own save slot. */
  daily?: DailyRun | null;
  /** Credits the player holds (Phoenix Down checks it). */
  lexCoins?: number;
}

const BUILD_ROW_SIZE = 8;

// A fresh starting state for every run. It must be a new object each time: the game updates some
// nested fields in place, and a shared starting object would carry them into the next run.
export const createInitialGameState = (): GameState => ({
  skillShot: null, // a run never inherits a lit tile or a streak
  quackDone: false, // Quack Attack: once a run (v7.54.1)
  magSevenDone: false, // 🤠 The Magnificent Seven: once a run (v8.11.0)
  blueSteelDone: false, // Blue Steel: once a run (v7.57.0)
  score: 0,
  log: [],
  longestWord: '',
  foundEasterEggs: [],
  gameConfig: {
    timerDuration: GAMEPLAY.timeBank.start,
    minWordLength: 3,
  },
  strikes: 0,
  shuffleCount: INITIAL_SHUFFLES,
  challengeCount: INITIAL_CHALLENGES,
  challengeActive: false,
  
  wordMilestoneProgress: {
    count: 0,
    nextUnlock: 10,
  },
  
  powerPlayProgress: {
      targetDigit: null,
      streak: 0,
      turnsSinceLastOffer: 4, // Allow an early offer
      letters: 0,
  },

  powerSurgeProgress: 0,

  activeCharms: [],
  availablePowerPlays: [],
  unlockedMilestoneIds: [],
  unlockedWordBonusIds: [],
  
  // Charm and PowerPlay states
  charmUses: {},
  powerPlayUses: {},
  activePowerPlays: {}, // To store temporary effects
  powerPlayToActivate: null,
  availableCharms: [],
  charmToActivate: null,
  powerPlayOffer: [],
  lastPowerPlayResult: null,
  highestScoringWord: null,
  activeBuffs: [],

  powerPlayCooldowns: {},
  charmCooldowns: {},

  letterMultipliers: {},
  wordMultipliersByLetter: {},

  // Specific Charm/PowerPlay States
  flawlessScore: 0,
  pianoManEncoreActive: false,
  glitchActive: false,
  wordsThisRound: 0,
  lastSubmissionTime: 0, 
  consecutiveSuccesses: 0,
  longestStreak: 0,
  multiverseTimeBonus: 0,
  pendingTimeBonus: 0,
  bankedTime: null,
  duckHuntComboState: { streakLetters: null, streakCount: 0 },
  drMarioCureStreak: 0,
  powerStarResidualActive: false,
  warioTimeDebt: 0,
  powerWordUsed: false,
  perfectChainProgress: 0,
  groundhogDayCharges: 0,

  // Golden Round State
  roundType: 'normal',
  consecutiveValidWords: 0,
  goldenRoundThreshold: 11,
  goldenTileId: null,

  // New state for weighted item selection
  runSeed: Date.now(),
  offerHistory: [],
  itemStats: {},
  sessionOfferCounts: {},
  totalOffersMade: 0,
});

export type GameScreenState = {
  /** Last change to the time bank, shown as a floating +Ns / -Ns next to the clock. */
  timeGain?: { seconds: number; key: number; taxed?: boolean; charm?: CharmTimeCut };
  gameState: GameState;
  time: number;
  hand: (Tile | null)[];
  buildRow: ({tile: Tile, originalIndex: number} | null)[];
  tileBag: string[];
  message: string;
  isPaused: boolean;
  isLoading: boolean;
  loadingMessage: string | null;
  modalContent: ModalContent;
  modalQueue: ModalContent[];
  tilesToSwap: { tile: Tile, originalIndex: number }[];
  tileToTransform: { tile: Tile, originalIndex: number } | null;
  challengeWordData: WordData | null;
  tileForSelection: { tile: Tile, originalIndex: number } | null;
  lastTurnState: { gameState: GameState; hand: (Tile | null)[]; buildRow: ({tile: Tile, originalIndex: number} | null)[]; time: number; tileBag: string[] } | null;
  highlightedTileIds: { first: string | null; rest: string[] };
  longWordBonusNotified: boolean;
  /**
   * A word was just played and the next round hasn't started yet. Closing the last pop-up then
   * starts it. Pop-ups from a PowerPlay used mid-round must not, or the round's one-turn tile
   * boosts (One Tile, Captain Planet...) are wiped before the word is played.
   */
  awaitingNextRound?: boolean;
  /** A resumed run counts down 3-2-1 (board hidden, clock stopped) before play continues. */
  resumeCountdown?: number;
  /** Real milliseconds the bank clock has run this run (saved with the run; sent with run_end). */
  playMs?: number;
  /**
   * Real milliseconds of play for timed PowerPlays (v7.36.1): like playMs, plus seconds the clock
   * sat frozen. Pop Quiz used to time itself by the bank clock, which runs up to x2 fast at higher
   * levels and jumps on Shuffle (+5 s), so a 3-second answer could count as 6 or as 0.
   */
  quizMs?: number;
}

const createScreenInitialState = (): GameScreenState => {
  const gameState = createInitialGameState();
  return {
    gameState,
    time: gameState.gameConfig.timerDuration,
    hand: Array(RACK_SIZE).fill(null),
    buildRow: Array(BUILD_ROW_SIZE).fill(null),
    tileBag: [],
    message: '',
    isPaused: false,
    isLoading: true,
    loadingMessage: null,
    modalContent: null,
    modalQueue: [],
    tilesToSwap: [],
    tileToTransform: null,
    challengeWordData: null,
    tileForSelection: null,
    lastTurnState: null,
    highlightedTileIds: { first: null, rest: [] },
    longWordBonusNotified: false,
  };
};

/** The starting screen state (tests use it; a new run calls createScreenInitialState()). */
export const screenInitialState: GameScreenState = createScreenInitialState();

type GameAction =
    | { type: 'SET_IS_LOADING', payload: boolean }
    | { type: 'SET_LOADING_MESSAGE', payload: string | null }
    | { type: 'SET_HAND_AND_BAG', payload: { hand: (Tile | null)[], tileBag: string[] } }
    | { type: 'SET_MESSAGE', payload: string }
    | { type: 'CLEAR_MESSAGE'; payload?: string }
    | { type: 'PAUSE_GAME' }
    | { type: 'RESUME_GAME' }
    | { type: 'TICK_TIMER'; ms?: number }
    | { type: 'TICK_FREEZE' }
    | { type: 'APPLY_MINIGAME'; payload: { name: string; icon: string; points: number; headline: string; detail: string; flat?: boolean; seconds?: number } }
    | { type: 'ADD_TIME', payload: number }
    | { type: 'CTU_RESCUE' }
    | { type: 'SET_TIME', payload: number }
    | { type: 'MOVE_TILE_TO_BUILD', payload: { tile: Tile, fromIndex: number } }
    | { type: 'RETURN_TILE_TO_HAND', payload: { fromBuildIndex: number } }
    | { type: 'HANDLE_SUBMIT_SUCCESS', payload: any }
    | { type: 'ADD_STRIKE', payload?: { source: 'invalid_word' | 'challenge' } }
    | { type: 'HANDLE_SUBMIT_FAIL' }
    | { type: 'PERFORM_SHUFFLE', payload: { hand: (Tile | null)[], tileBag: string[], isFree: boolean, isFromChallengeWin?: boolean } }
    | { type: 'PERFORM_INSTANT_SHUFFLE', payload: { hand: (Tile | null)[], tileBag: string[] } }
    | { type: 'CHALLENGE_FAILED', payload: { tilesToMove: { tile: Tile, originalIndex: number }[] } }
    | { type: 'DEEP_BLUE_PLAY', payload: { word: string; indexes: number[]; fitsBoss: boolean } }
    | { type: 'CLICK_PAUSE' }
    | { type: 'DEMOLITION_FREEZE', payload: { powerPlay: PowerPlay } }
    | { type: 'DEMOLITION_THAW', payload?: { auto?: boolean } }
    | { type: 'HANDLE_CLEAR' }
    | { type: 'SET_MODAL_CONTENT', payload: ModalContent }
    | { type: 'CLOSE_MODAL' }
    | { type: 'UPDATE_GAME_STATE', payload: Partial<GameState> }
    | { type: 'CHOOSE_CHARM', payload: { charm: Charm; hand: (Tile | null)[]; allOffered: Charm[]; replaceId?: string } }
    | { type: 'PASS_CHARM', payload: { allOffered: Charm[] } }
    | { type: 'UPGRADE_CHARM', payload: { charmId: string; allOffered: Charm[] } }
    | { type: 'CHOOSE_POWER_PLAY', payload: { powerPlay: PowerPlay; allOffered: PowerPlay[] } }
    | { type: 'KEEP_POWER_PLAY', payload: { allOffered: PowerPlay[] } }
    | { type: 'ACTIVATE_POWER_PLAY', payload: PowerPlay }
    | { type: 'COMPLETE_POWER_PLAY_ACTIVATION', payload: { powerPlay: PowerPlay, option?: any } }
    | { type: 'ADD_TILE_TO_SWAP', payload: { tile: Tile, originalIndex: number } }
    | { type: 'REMOVE_TILE_FROM_SWAP', payload: { originalIndex: number } }
    | { type: 'EXECUTE_SWAP' }
    | { type: 'RESET_ROUND', payload: { hand: (Tile | null)[], tileBag: string[] } }
    | { type: 'START_NEXT_ROUND' }
    | { type: 'ACTIVATE_CHARM', payload: Charm }
    | { type: 'SELECT_TILE_TO_TRANSFORM', payload: { tile: Tile, originalIndex: number } | null }
    | { type: 'COMPLETE_CHARM_ACTIVATION', payload: { charm: Charm, option?: any } }
    | { type: 'SET_CHALLENGE_WORD_DATA', payload: WordData | null }
    | { type: 'SHOW_SAVE_MODAL' }
    | { type: 'RESTART_ROUND_GROUNDHOG' }
    | { type: 'GAME_OVER_INITIATED', payload: { reason: 'strikes' | 'time'; word?: string; lastWords?: RunEnding['lastWords'] } }
    | { type: 'OFFER_CONTINUE', payload: { reason: 'strikes' | 'time' } }
    | { type: 'END_RUN', payload: { reason: 'strikes' | 'time' } }
    | { type: 'HOLD_STASH', payload: { tile: Tile; fromIndex: number } }
    | { type: 'HOLD_RETURN' }
    | { type: 'ACCEPT_CONTINUE' }
    | { type: 'SELECT_TILE_FOR_SELECTION', payload: { tile: Tile, originalIndex: number } | null }
    | { type: 'STORE_LAST_TURN' }
    | { type: 'RESTORE_LAST_TURN' }
    | { type: 'SET_HIGHLIGHTED_TILES', payload: { first: string | null; rest: string[] } }
    | { type: 'SMASH_PIGGY' }
    | { type: 'SET_LONG_WORD_BONUS_NOTIFIED', payload: boolean }
    | { type: 'CHARM_PAYOUT', payload: { id: string; points: number; description: string } }
    | { type: 'RESUME_COUNTDOWN_TICK' }
    | { type: 'APPLY_GAMBLE', payload: { powerPlay: PowerPlay; points?: number; seconds?: number; shuffles?: number; headline: string; detail: string; tone: 'win' | 'lose' | 'neutral' } }
    | { type: 'NEURALYZE', payload: { powerPlay: PowerPlay } }
    | { type: 'JACKASS', payload: { powerPlay: PowerPlay } }
    | { type: 'BLACKJACK_STAND' }
    | { type: 'JENGA_CASH' }
    | { type: 'SCRATCH_RESULT'; payload: { prize: ScratchPrize | null } }
    | { type: 'RETURN_BUILD_ROW' }
    | { type: 'SET_GAMBLE_STATE', payload: { key: string; value: unknown } }
    | { type: 'DRAFT_TILES', payload: { letters: string[] } }
    | { type: 'REPLACE_HAND', payload: { letters: string[] } }
    | { type: 'SELL_TILES', payload: { ids: string[] } }
    | { type: 'ADD_FREE_TILE', payload: { letter: string } }
    | { type: 'STORE_RENT', payload: { index: number } }
    | { type: 'STORE_RESTOCK' }
    | { type: 'STORE_TRADE_IN', payload: { charmId: string } }
    | { type: 'STORE_LEAVE' }
    | { type: 'STORE_UNDO_TRADE', payload: { line: number } }
    | { type: 'LIGHT_POWER_WORD' }
    | { type: 'SET_STATIC_LETTER', payload: { tileId: string; letter: string } }
    | { type: 'CROC_RESULT'; payload?: { picked: number } };


/**
 * Saved games keep power-ups as plain JSON, without their activate() code, and may hold items
 * that have since moved between the charm and PowerPlay lists. Rebuild them from the current
 * definitions, keeping per-instance fields (like a buff's live description), and drop the rest.
 */
export const rehydratePowerUps = (gs: GameState): GameState => {
    const charms = new Map(CHARMS_LIST.map(c => [c.id, c]));
    const powerPlays = new Map(POWER_PLAYS_LIST.map(p => [p.id, p]));
    const fromList = <T extends { id: string }>(items: T[] | undefined, defs: Map<string, T>): T[] =>
        (items ?? []).filter(i => defs.has(i.id)).map(i => ({ ...i, ...defs.get(i.id)!, ...('instanceId' in i ? { instanceId: (i as any).instanceId, description: (i as any).description } : {}) }));
    const anyDef = new Map<string, Charm | PowerPlay>([...charms, ...powerPlays]);
    return {
        ...gs,
        activeCharms: fromList(gs.activeCharms, charms),
        availablePowerPlays: fromList(gs.availablePowerPlays, powerPlays),
        powerPlayOffer: fromList(gs.powerPlayOffer, powerPlays),
        availableCharms: [],
        activeBuffs: (gs.activeBuffs ?? []).filter(b => anyDef.has(b.id)).map(b => ({ ...anyDef.get(b.id)!, ...b, activate: anyDef.get(b.id)!.activate }) as Charm | PowerPlay),
    };
};

/** Strikes allowed before the run ends (the Insert Coin charm, id strikeBank, adds up to two). */
export const maxStrikesFor = (gs: (Pick<GameState, 'charmUses'> & Partial<Pick<GameState, 'activeCharms'>>) | null | undefined): number => {
    const strikeBankUses = gs?.charmUses?.['strikeBank'] || 0;
    const base = strikeBankUses >= 2 ? 5 : strikeBankUses >= 1 ? 4 : MAX_STRIKES_INITIAL;
    // Mr. Glass: one fewer strike (but never fewer than one).
    return Math.max(1, base - (gs?.activeCharms?.some(c => c.id === 'mrGlass') ? CHARM_BONUS.mrGlassStrikes : 0));
};

// Multi-word PowerPlays: activePowerPlays[id] = { words } counts down one valid word at a time.
const WORD_COUNTDOWN_POWER_PLAYS = ['konamiCode', 'bigHeadMode', 'letterUpgrade', 'polish', 'comboBreaker', 'redrum', 'over9000', 'quackAttack', 'blueSteel', 'boardGameNight', 'yoMtvRaps', 'countdownLetters'];

// Time bank (config/gameplay.ts): the clock never resets between words. A Golden Round runs on
// its own short clock; the bank is set aside when it starts and given back when it ends.
// A word's time is taxed (halved) when it lands on a bank that's already above the overflow line.
const settleTimeBank = (time: number, gs: GameState): { time: number; gs: GameState } => {
    const pending = gs.pendingTimeBonus ?? 0;
    if (gs.roundType === 'golden' && gs.bankedTime == null) {
        const bankedTime = clampTime(time + taxWordTime(pending, time, wordTaxAboveFor(gs)), bankMax(gs));
        return { time: GAMEPLAY.goldenRoundSeconds, gs: creditTime({ ...gs, bankedTime, pendingTimeBonus: 0 }, 'words', bankedTime - time) };
    }
    if (gs.roundType !== 'golden' && gs.bankedTime != null) {
        const restored = clampTime(gs.bankedTime + taxWordTime(pending, gs.bankedTime, wordTaxAboveFor(gs)), bankMax(gs));
        return { time: restored, gs: creditTime({ ...gs, bankedTime: null, pendingTimeBonus: 0 }, 'words', restored - gs.bankedTime) };
    }
    return { time, gs };
};

const EMPTY_LEDGER: TimeLedger = { words: 0, powerUps: 0, shuffles: 0, goldenRounds: 0 };

/** Adds to the run's time ledger (seconds by source, or a Golden Round count). */
const creditTime = (gs: GameState, key: keyof TimeLedger, amount: number): GameState =>
    amount > 0 ? { ...gs, timeLedger: { ...EMPTY_LEDGER, ...gs.timeLedger, [key]: (gs.timeLedger?.[key] ?? 0) + amount } } : gs;

// Actions whose time gain the ledger records by diffing the clock. Word time and START_NEXT_ROUND
// bonuses are credited where they're added, since a Golden Round swaps the clock out.
const TIME_GAIN_SOURCE: Partial<Record<GameAction['type'], keyof TimeLedger>> = {
    PERFORM_SHUFFLE: 'shuffles',
    ADD_TIME: 'powerUps',
    ACTIVATE_POWER_PLAY: 'powerUps',
    COMPLETE_POWER_PLAY_ACTIVATION: 'powerUps',
    CHOOSE_CHARM: 'powerUps',
    ADD_STRIKE: 'powerUps',
    RESTART_ROUND_GROUNDHOG: 'powerUps',
    // Gamble and pick-and-fire time (Hot Tub, Mission: Impossible, Jackass) counts as power-up time too.
    APPLY_GAMBLE: 'powerUps',
    CHOOSE_POWER_PLAY: 'powerUps',
    JACKASS: 'powerUps',
};

const LIFELINE_TIP_KEY = 'wordNerdLifelineTipSeen';
/** The run's current level, from the valid words played so far. */
/** Sesame Street: picks a new letter of the day when the level changes (only while it's equipped). */
const withSesameLetter = (gs: GameState): GameState => {
    if (!gs.activeCharms.some(c => c.id === 'sesameStreet')) return gs;
    const level = runLevel(gs);
    if (gs.sesameLetter?.level === level) return gs;
    const letters = CHARM_BONUS.sesameLetters;
    return { ...gs, sesameLetter: { letter: letters[Math.floor(Math.random() * letters.length)], level } };
};

const runLevel = (gs: GameState): number => levelFor(gs.log.filter(e => e.type === 'word' && e.status === 'valid').length);
const CAPTAIN_PLANET_POINTS = 20;
const ONE_TILE_NAME = 'One Tile to Rule Them All';
/** v7.100.1 (the owner's report: a Captain Planet A came back as 1 point): picked-tile boosts that stay in the hand through a
 * shuffle, and say so when they wear off unused. One Tile to Rule Them All keeps its own shuffle rule. */
const KEPT_BOOSTS = new Set(['Captain Planet', 'Rescue Rangers']);
const TREEHOUSE_NAME = 'Treehouse of Horror';

// Speed-up levels: every few words the clock runs a little faster. Announced when this word crosses a level.
const CONTINUE_TITLE = '🕹️ Continue?';

/** Grudge payouts depend on each player's own history, so the scored Daily Run leaves them out. */
const grudgePays = (gs: GameState): boolean => !(gs.daily && !gs.daily.practice);

/**
 * Bones (v7.44): on reaching a new level, another player's fallen run may be waiting there. Marks
 * the ghost as met on `gs` (a copy the caller owns). Never on the scored Daily Run.
 */
const bonesModal = (gs: GameState, wordsBefore: number): ModalContent | null => {
    const level = levelFor(wordsBefore + 1);
    if (level <= levelFor(wordsBefore) || (gs.daily && !gs.daily.practice)) return null;
    if ((gs.bonesMet ?? []).length >= BONES.perRun) return null;
    if (Math.random() >= BONES.chance) return null;
    const bone = pickBone(level, { player: currentPlayer().name, heldCharmIds: gs.activeCharms.map(c => c.id), met: gs.bonesMet });
    if (!bone) return null;
    gs.bonesMet = [...(gs.bonesMet ?? []), bone.id];
    return { type: 'bones', title: `${bone.name} fell here`, data: { bone } };
};

/**
 * Score gates (v7.39.0): the first word at or past a gate opens its event, once per run. v7.60.0:
 * shared by normal and Golden words (a Golden word that crossed a gate used to open it a word late).
 */
const GATE_LIST = [['password', GATES.password], ['winners', GATES.winners], ['bonusStage', GATES.bonusStage], ['ladder', GATES.ladder], ['bigOne', GATES.bigOne]] as const;
const GATE_NAMES = { password: 'the password challenge', winners: "the Winner's Circle", bonusStage: 'the bonus stage', ladder: 'the Word Ladder', bigOne: 'the Big One' } as const;
/** v8.2.0: the words a boss hit flashes, in turn (comic-book sound effects). */
export const BOSS_HIT_WORDS = ['POW!', 'BAM!', 'WHAM!', 'ZAP!', 'KAPOW!', 'HIT!'] as const;

const openGates = (gs: GameState, modalQueue: ModalContent[], logQueue: EventLogEntry[], now: number): void => {
    for (const [kind, gate] of GATE_LIST) {
        if (gs.score >= gate.score && !(gs.gatesPassed ?? []).includes(gate.score)) {
            gs.gatesPassed = [...(gs.gatesPassed ?? []), gate.score];
            // Reaching this gate means 70,000 points: the 70K Club flair, revealed in the locker when the run ends (v7.110).
            const badgeNew = kind === 'bigOne' && !hasFlair('seventyK');
            modalQueue.push({ type: 'minigame', title: `The ${gate.score.toLocaleString()} Gate`, data: {
                id: kind, gate: gate.score,
                ...(kind === 'password' ? { password: pickGatePassword(gs.daily) } : {}),
                ...(kind === 'bigOne' ? { badgeNew } : {}),
            } });
            logQueue.push({ type: 'event', id: `gate-${gate.score}-${now}`, name: `The ${gate.score.toLocaleString()} Gate`, icon: '🚪', description: `Crossed the gate: ${GATE_NAMES[kind]}.${badgeNew ? ' Earned the 💎 70K Club flair.' : ''}`, scoreChange: 0, cumulativeScore: gs.score } as EventLogEntry);
        }
    }
};

/**
 * 🤠 The Magnificent Seven (v8.11.0): a word of MAGNIFICENT_SEVEN.wordLength+ letters played on level
 * MAGNIFICENT_SEVEN.level (the level before this word counts, so the word that levels up to 8 still
 * does) opens Defend the Village, once a run. Marks it on `gs` (a copy the caller owns).
 */
export const magnificentSevenModal = (gs: GameState, word: string, wordsBefore: number, logQueue: EventLogEntry[], now: number): ModalContent | null => {
    const S = MAGNIFICENT_SEVEN;
    if (gs.magSevenDone || levelFor(wordsBefore) !== S.level || word.length < S.wordLength) return null;
    gs.magSevenDone = true;
    logQueue.push({ type: 'event', id: `mag7-${now}`, name: 'The Magnificent Seven', icon: '🤠', description: `${word.toUpperCase()} called the Seven in to defend the village.`, scoreChange: 0, cumulativeScore: gs.score } as EventLogEntry);
    return { type: 'minigame', title: 'The Magnificent Seven', data: { id: 'village', event: true, word: word.toUpperCase() } };
};

/**
 * Scratch-off ticket (v7.66.0): the card dealt when a word levels up into a SCRATCH level (4, 7,
 * 11: the Fork used to be here). The deal is rolled now and carried in the pop-up's data, so a quit
 * can't reroll it.
 */
const scratchModal = (wordsBefore: number, gs: GameState): ModalContent | null => {
    const level = levelFor(wordsBefore + 1);
    if (level <= levelFor(wordsBefore) || !(SCRATCH.levels as readonly number[]).includes(level)) return null;
    const squares = dealScratch(Math.random, {
        heldCharmIds: gs.activeCharms.map(c => c.id),
        slotOpen: gs.activeCharms.length < CHARM_SLOTS,
        pocketEmpty: gs.availablePowerPlays.length < pocketSize(gs),
        tileOk: (gs.collectorTiles ?? []).length < COLLECTOR.max, ownedTileKinds: (gs.collectorTiles ?? []).map(t => t.kind),
    });
    return { type: 'scratch', title: 'Scratch-Off', data: { level, squares } };
};

/**
 * 📼 The Video Store (v7.96.0): what it may stock. Charms like an offer's pool (not held, can work,
 * never Phoenix Down or a pick-a-tile charm); PowerPlays only pocket ones (no instant, time or
 * fire-on-pick cards), never the one in your pocket or a taken once-a-run one.
 */
export const storeCharmPool = (gs: GameState): Charm[] => CHARMS_LIST.filter(c =>
    !gs.activeCharms.some(a => a.id === c.id) && c.id !== PHOENIX_DOWN.id && c.effectType !== 'selection' &&
    !(gs.shatteredCharms ?? []).includes(c.id) &&
    !(c.id === 'goldenSnitch' && snitchTargetFor(gs.snitchCatches ?? 0) === null) &&
    !(c.id === 'gottaCatchEmAll' && gs.pokedexComplete) &&
    !(c.id === 'mrGlass' && gs.strikes >= maxStrikesFor({ ...gs, activeCharms: [...gs.activeCharms, c] })) &&
    !(c.id === 'keymaster' && (gs.score < CHARM_BONUS.keymasterFromScore || (gs.gatesPassed ?? []).length >= GATE_LIST.length)));
export const storePowerPlayPool = (gs: GameState): PowerPlay[] => POWER_PLAYS_LIST.filter(p =>
    !INSTANT_POWER_PLAY_IDS.has(p.id) && !TIME_CARD_IDS.has(p.id) && !CARD_ON_PICK.has(p.id) &&
    p.id !== 'continueScreen' && !gs.availablePowerPlays.some(h => h.id === p.id) && !gs.activePowerPlays?.[p.id] &&
    !(p.oncePerRun && (gs.oncePerRunTaken ?? []).includes(p.id)));
export const storeShelf = (gs: GameState, level: number, deal: number): Tape[] => {
    const shelf = dealShelf({
        rank: tag => gameUtils.dailyRank(gs.runSeed, level * 100 + deal, `store-${tag}`),
        charms: storeCharmPool(gs), powerPlays: storePowerPlayPool(gs),
        genreStars: gs.genreStars, collectorOwned: (gs.collectorTiles ?? []).length,
        collectorKinds: (gs.collectorTiles ?? []).map(t => t.kind),
    });
    // 🏪 RST Video (v8.25.0): members pay half the seconds (rounded up).
    const member = gs.activeCharms.some(c => c.id === 'rstVideo');
    return member ? shelf.map(t => ({ ...t, price: rstPrice(t.price, true) })) : shelf;
};
/** 🏪 RST Video (v8.25.0): restocks are free for members. */
export const storeRestockCost = (gs: GameState, restocks: number): number =>
    gs.activeCharms.some(c => c.id === 'rstVideo') ? 0 : restockCost(restocks);
/** 💿 Puts owned Collector's Tiles that aren't in play onto plain tiles of the hand (see START_NEXT_ROUND). */
/**
 * After a Golden Round (v8.9.0): a played one raises the next target by 5 and resets the streak; a missed one
 * only resets the streak. A round the GOLDEN power word started does neither: the streak goes back to where
 * that word left it (never a full one) and the target stays.
 */
export const afterGoldenRound = (gs: Pick<GameState, 'goldenPowerWord' | 'goldenRoundThreshold'>, played: boolean): Pick<GameState, 'consecutiveValidWords' | 'goldenRoundThreshold' | 'goldenPowerWord'> =>
    gs.goldenPowerWord != null
        ? { consecutiveValidWords: Math.min(gs.goldenPowerWord, gs.goldenRoundThreshold - 1), goldenRoundThreshold: gs.goldenRoundThreshold, goldenPowerWord: null }
        : { consecutiveValidWords: 0, goldenRoundThreshold: gs.goldenRoundThreshold + (played ? 5 : 0), goldenPowerWord: null };

export const landCollectors = (
    hand: (Tile | null)[], buildRow: GameScreenState['buildRow'], gs: Pick<GameState, 'collectorTiles' | 'goldenTileId' | 'holdTile'>, rand: () => number = gameUtils.tileRoll,
): { hand: (Tile | null)[]; owned: NonNullable<GameState['collectorTiles']>; messages: string[] } => {
    const inPlay = new Set([...hand, ...buildRow.map(b => b?.tile ?? null), gs.holdTile ?? null].map(t => t?.collectorId).filter(Boolean));
    let next = [...hand];
    const messages: string[] = [];
    const owned = (gs.collectorTiles ?? []).map(c => {
        if (inPlay.has(c.id)) return c;
        if (!c.fresh && rand() >= COLLECTOR.returnChance[c.kind]) return c;
        const plain = next.filter((t): t is Tile => !!t && !t.collector && !t.isCombo && !t.isSuper && !t.isGem && !(t.multiplier && t.multiplier > 1) && t.id !== gs.goldenTileId && t.letter.length === 1);
        if (!plain.length) return c;
        const pick = plain[Math.floor(rand() * plain.length)];
        const info = collectorInfo(c.kind)!;
        const tile: Tile = c.kind === 'static' ? { ...pick, letter: '?', points: 0, collector: 'static', collectorId: c.id }
            : c.kind === 'chrome' ? { ...pick, multiplier: COLLECTOR.chromeMultiplier, collector: 'chrome', collectorId: c.id }
            : { ...pick, collector: c.kind, collectorId: c.id };
        next = next.map(t => (t && t.id === pick.id ? tile : t));
        messages.push(c.kind === 'static' ? `${info.icon} Your ${info.name} is in your hand: tap it to pick its letter.` : `${info.icon} Your ${info.name} is on the ${pick.letter}.`);
        return { ...c, fresh: false };
    });
    return { hand: next, owned, messages };
};

/** The store opens after the level-up card on every other level (2, 4, 6...). */
const storeModal = (wordsBefore: number, gs: GameState): ModalContent | null => {
    const level = levelFor(wordsBefore + 1);
    if (level <= levelFor(wordsBefore) || !storeOpensAt(level) || gs.storeLevel === level) return null;
    gs.storeLevel = level;
    return { type: 'video-store', title: 'The Video Store', data: { level, deal: 0, shelf: storeShelf(gs, level, 0), sold: [], lines: [] } };
};

/**
 * Tick-Tock Croc (v7.51.0): counts valid words while equipped; every crocEvery it surfaces. The
 * result is rolled now and carried in the pop-up's data (saved with the run), so a quit can't
 * reroll it; the three clocks only reveal it.
 */
export const crocModal = (gs: GameState): ModalContent | null => {
    if (!gs.activeCharms.some(c => c.id === 'tickTockCroc')) return null;
    const count = (gs.crocWords ?? 0) + 1;
    if (count < TIME_BONUS.crocEvery) { gs.crocWords = count; return null; }
    gs.crocWords = 0;
    return { type: 'croc', title: 'Tick-Tock Croc', data: { board: crocDeal(), level: runLevel(gs) } };
};

/**
 * Boss rounds: if this word levels up into a boss level, start the round on `gs` (a copy the
 * caller owns) and return the boss intro pop-up.
 */
const startBossRound = (gs: GameState, wordsBefore: number, logQueue?: EventLogEntry[], scoreNow: number = gs.score): ModalContent | null => {
    const level = levelFor(wordsBefore + 1);
    const number = level > levelFor(wordsBefore) ? bossNumberFor(level) : 0;
    if (!number) return null;
    // A Daily Run picks each boss level's villain from the day's seed, so everyone faces the same ones.
    const boss = pickBoss(number, gs.bossesFaced ?? [], gs.daily ? seededStream((gs.daily.seed + number * 7919) >>> 0).next : Math.random);
    // Grudge Match (v7.43): a boss that got away from this player before remembers, and says so.
    const grudge = grudgeFor(boss.id);
    gs.boss = { id: boss.id, number, wordsLeft: BOSS.words, hits: 0, ...(grudge.streak > 0 ? { grudge: grudge.streak } : {}) };
    gs.bossesFaced = [...(gs.bossesFaced ?? []), boss.id];
    sendStat({ type: 'boss_start', boss: boss.id, number });
    const reward = bossRewardFor(number);
    // The event log records the fight (v7.44.7): who, the rule, and what a win needs. Each word's
    // hit or dodge is a line in that word's breakdown; the result gets its own entry.
    const startEntry = {
        type: 'event', id: `boss-start-${boss.id}-${Date.now()}`, name: `${grudge.streak > 0 ? 'Grudge match' : 'Boss fight'}: ${boss.name}`, icon: boss.icon,
        description: `Level ${level}. Rule: ${boss.rule} (${boss.description}) Win: ${bossHitsToWin(gs, boss)} hits in ${BOSS.words} words.`,
        scoreChange: 0, cumulativeScore: scoreNow,
    } as EventLogEntry;
    if (logQueue) logQueue.push(startEntry); else gs.log = [...gs.log, startEntry];
    // v7.108.5 (the owner: the goal got lost in a block of text): the intro is its own card, the rule and the win
    // condition up front, the taunt (and a grudge's memory of you) underneath. Rendered by BossIntroCard.
    const hits = bossHitsToWin(gs, boss);
    let taunt = boss.taunt;
    let stakes: { multiplier: number; points: number } | undefined;
    if (grudge.streak > 0) {
        const words = gs.log.filter((e): e is WordLogEntry => e.type === 'word' && e.status === 'valid').map(e => e.word);
        taunt = grudgeTaunt(boss, grudge, { words, strikes: gs.strikes, level });
        if (grudgePays(gs)) stakes = { multiplier: GRUDGE.multiplier, points: reward.points * GRUDGE.multiplier };
    }
    return {
        type: 'boss-intro',
        title: `${grudge.streak > 0 ? 'GRUDGE MATCH' : 'BOSS'}: ${boss.name}`,
        data: { icon: boss.icon, name: boss.name, rule: boss.rule, description: boss.description, hits, words: BOSS.words,
            reward, taunt, level, grudge: grudge.streak > 0 ? grudge.streak : 0, stakes },
    };
};

/** The level-up card (its own look, see LevelUpCard), or null when this word doesn't level up. */
const levelUpModal = (wordsBefore: number, gs?: GameState): ModalContent | null => {
    const level = levelFor(wordsBefore + 1);
    if (level <= levelFor(wordsBefore)) return null;
    const info = levelUpInfo(level, gs);
    return { type: 'level-up', title: `Level ${level} · ${info.tier}`, data: info };
};

/**
 * Pop-ups a played word can end on: closing the last one starts the next round (fresh clock
 * credit, refilled hand, round counters reset). A word pop-up type missing here leaves the run
 * stuck in the old round: v7.19.0's level-up card was, so a word whose only pop-up was a
 * level-up lost its word time, and Groundhog's Day saw a word "already played" and didn't fire.
 */
export const POST_WORD_MODALS: NonNullable<ModalContent>['type'][] = ['blue-steel', 'milestone', 'easter-egg', 'minigame', 'word-bonus', 'powerplay-selection', 'charm-selection', 'super-hand', 'info', 'slot-machine', 'level-up', 'outcome', 'fork', 'scratch', 'bones', 'croc', 'greatest-hit', 'quack', 'video-store', 'genre-up', 'boss-intro', 'anvil'];

/**
 * A chance PowerPlay's result (a roll, a coin flip, a random tile): a centered card that waits
 * for Continue, so the player sees what happened (components/OutcomeCard.tsx).
 */
const outcome = (pp: { icon: string; name: string }, headline: string, detail: string, tone: 'win' | 'lose' | 'neutral' = 'neutral'): ModalContent =>
    ({ type: 'outcome', title: pp.name, content: detail, data: { icon: pp.icon, headline, tone } });
const ppById = (id: string) => POWER_PLAYS_LIST.find(p => p.id === id)!;
/**
 * The 10,000 Gate's password (v7.39.3): the scored Daily Run shares the day's password; any other
 * run gets one this player hasn't had recently, and it's remembered (per player) so it won't repeat.
 */
const pickGatePassword = (daily: GameState['daily']): string => {
    const key = playerKey(STORAGE_KEYS.gatePasswordsSeen);
    const recent = storage.getJSON<string[]>(key, []) ?? [];
    // v8.22.0: the scored Daily's shared password is remembered too, so a regular run can't hand it back right after.
    const pick = daily && !daily.practice ? gatePassword({ dailyKey: daily.key }) : gatePassword({ recent });
    storage.setJSON(key, [...recent.filter(w => w !== pick), pick].slice(-RECENT_PASSWORDS));
    return pick;
};

/**
 * Seconds a PowerPlay adds (v7.40.1): the full amount on the card, at any level and any clock
 * (the 90 s cap still applies). Only charm time shrinks with the level and halves above 60 s
 * (bonusTime): a level-9 player's "+10 seconds" Most Excellent Detour paid 6, or 3.
 */
const powerPlaySeconds = (seconds: number): number => seconds;

/** Charm time cut by the level shrink (and maybe the overflow halving), for the time pop-up (v7.40.2). */
export type CharmTimeCut = { full: number; paid: number; percent: number; halved: boolean };

/** Fire-on-pick PowerPlays that open a card in the offer's place (v7.39.2): the bid, the mission, Fluncle, Thwomped. */
const CARD_ON_PICK = new Set(['priceIsRight', 'psychicFriends', 'missionImpossible', 'fluncleIsProud', 'thwomped', 'fifthGrader', 'centerSquare']);

/** Seconds of 3-2-1 before a resumed run continues. */
export const RESUME_COUNTDOWN = 3;

/** JSON drops functions, so saved charms and PowerPlays inside a pop-up are swapped back for their definitions. */
const rehydrateModal = (m: ModalContent): ModalContent => {
    if (!m) return null;
    const defs = new Map<string, Charm | PowerPlay>([...CHARMS_LIST, ...POWER_PLAYS_LIST].map(d => [d.id, d]));
    const fix = (x: any): any => (x && typeof x === 'object' && typeof x.id === 'string' && defs.has(x.id) && 'durationTag' in x ? { ...defs.get(x.id)!, ...x, activate: defs.get(x.id)!.activate } : x);
    return { ...m, data: Array.isArray(m.data) ? m.data.map(fix) : fix(m.data) };
};

/**
 * What the auto-save writes: the run as it stands, minus one-turn UI state. Pop-ups are kept
 * (so a pending offer comes back), except ones whose content isn't plain text.
 */
export const savableScreenState = (state: GameScreenState): GameScreenState => {
    const plain = (m: ModalContent) => !!m && (m.content === undefined || typeof m.content === 'string');
    return {
        ...state,
        message: '', isLoading: false, loadingMessage: null, isPaused: false,
        modalContent: plain(state.modalContent) ? state.modalContent : null,
        modalQueue: state.modalQueue.filter(plain),
        tilesToSwap: [], tileToTransform: null, challengeWordData: null, tileForSelection: null, lastTurnState: null,
        highlightedTileIds: { first: null, rest: [] }, longWordBonusNotified: false, resumeCountdown: 0,
    };
};

/**
 * Mystery Tape: sometimes the last card of a PowerPlay offer is swapped for a face-down one from
 * MYSTERY_TAPE.pool. Returns the offer and the hidden PowerPlay's id (null: no tape this time).
 * Seeded like the offer itself, so a Daily Run deals the same tape to everyone.
 */
export const dealMysteryTape = (
    offer: { offeredItems: PowerPlay[]; offerDetails: { id: string; score: number }[] },
    pool: PowerPlay[],
    gs: Pick<GameState, 'runSeed' | 'totalOffersMade'>,
): { offeredItems: PowerPlay[]; offerDetails: { id: string; score: number }[]; mysteryId: string | null } => {
    const none = { ...offer, mysteryId: null };
    if (offer.offeredItems.length < 2) return none;
    if (gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, 'mystery-tape') >= MYSTERY_TAPE.chance) return none;
    const last = offer.offeredItems.length - 1;
    const shown = offer.offeredItems.slice(0, last).map(p => p.id);
    const candidates = pool.filter(p => (MYSTERY_TAPE.pool as readonly string[]).includes(p.id) && !shown.includes(p.id));
    if (candidates.length === 0) return none;
    const tape = [...candidates].sort((a, b) => gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, `tape-${a.id}`) - gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, `tape-${b.id}`))[0];
    return {
        offeredItems: offer.offeredItems.map((p, i) => (i === last ? tape : p)),
        offerDetails: offer.offerDetails.map((d, i) => (i === last ? { id: tape.id, score: d.score } : d)),
        mysteryId: tape.id,
    };
};

/**
 * Charm sets: when the player holds part of a set and none of the offered charms is a missing
 * piece, swap the last card for one (CHARM_SET_BONUS.pullChance). The roll and the pick come from
 * the run seed and the offer number, so a Daily Run stays the same for the same choices.
 */
export const pullSetPiece = (
    offer: { offeredItems: Charm[]; offerDetails: { id: string; score: number }[] },
    pool: Charm[],
    gs: Pick<GameState, 'activeCharms' | 'runSeed' | 'totalOffersMade'>,
): { offeredItems: Charm[]; offerDetails: { id: string; score: number }[] } => {
    if (offer.offeredItems.length === 0) return offer;
    const wanted = setPullCandidates(gs.activeCharms.map(c => c.id));
    if (wanted.length === 0 || offer.offeredItems.some(c => wanted.includes(c.id))) return offer;
    const candidates = pool.filter(c => wanted.includes(c.id));
    if (candidates.length === 0) return offer;
    if (gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, 'set-pull') >= CHARM_SET_BONUS.pullChance) return offer;
    const piece = [...candidates].sort((a, b) => gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, a.id) - gameUtils.dailyRank(gs.runSeed, gs.totalOffersMade, b.id))[0];
    const last = offer.offeredItems.length - 1;
    return {
        offeredItems: offer.offeredItems.map((c, i) => (i === last ? piece : c)),
        offerDetails: offer.offerDetails.map((d, i) => (i === last ? { id: piece.id, score: d.score } : d)),
    };
};

/** Level-ups show before anything else a word triggers, so they never get buried. */
const levelUpFirst = (queue: ModalContent[]): ModalContent[] =>
    [...queue.filter(m => m?.type === 'level-up'), ...queue.filter(m => m?.type !== 'level-up')];

/** Stamps a Daily Run's save with the tile stream's position, so a resume continues the same sequence. */
export const withDailyStream = <T extends { gameState: GameState }>(screenState: T): T => {
    const daily = screenState.gameState?.daily;
    const rng = gameUtils.tileStreamState();
    return daily && rng !== null ? { ...screenState, gameState: { ...screenState.gameState, daily: { ...daily, rng } } } : screenState;
};

/** At most one time card per PowerPlay offer (v7.29). Usage stats showed time cards picked 59% of
 * the time against 10-20% for every other kind, so a second time card crowded out the rest. Extra
 * time cards are swapped for other PowerPlays from the same pool. */
export function limitTimeCards<T extends { offeredItems: PowerPlay[]; offerDetails: { id: string; score: number }[] }>(
    offer: T, pool: PowerPlay[], draw: (pool: PowerPlay[], n: number) => T,
): T {
    const firstTime = offer.offeredItems.findIndex(p => TIME_CARD_IDS.has(p.id));
    const keep = offer.offeredItems.filter((p, i) => !TIME_CARD_IDS.has(p.id) || i === firstTime);
    const missing = offer.offeredItems.length - keep.length;
    if (missing === 0) return offer;
    const others = pool.filter(p => !TIME_CARD_IDS.has(p.id) && !keep.some(k => k.id === p.id));
    const extra = draw(others, missing);
    return {
        ...offer,
        offeredItems: [...keep, ...extra.offeredItems],
        offerDetails: [...offer.offerDetails.filter(o => keep.some(k => k.id === o.id)), ...extra.offerDetails],
    };
}

/** PowerPlays that pick random tiles from the hand. Tiles parked in the word-building row go back
 * first, so the pick covers the whole rack (otherwise a player could park the tiles they want to
 * protect and choose the outcome). */
export const RANDOM_TILE_POWER_PLAYS = new Set(['oneTileToRuleThemAll', 'iceIceMaybe', 'morphinTime', 'redWedding', 'rescueDrop']);
/** v7.112: a log event with one of these names means a PowerPlay was used (for The Natural and Inner Peace). */
const POWER_PLAY_NAMES = new Set(POWER_PLAYS_LIST.map(p => p.name));

/** Puts the word-building row's tiles back in the hand (in their old slots where free). */
export function withBuildRowReturned<T extends Pick<GameScreenState, 'hand' | 'buildRow'>>(state: T): T {
    if (!state.buildRow.some(Boolean)) return state;
    const hand = [...state.hand];
    for (const item of state.buildRow) {
        if (!item) continue;
        const slot = hand[item.originalIndex] == null ? item.originalIndex : hand.indexOf(null);
        if (slot >= 0) hand[slot] = item.tile;
    }
    return { ...state, hand, buildRow: Array(BUILD_ROW_SIZE).fill(null) };
}

/** 🐷 Hamm's Piggy Bank after one valid word: a flat deposit (v7.89.0), up to the cap. The word score is kept for callers. */
export const piggyAfterWord = (bank: number, _wordScore = 0): number =>
    Math.min(FRAGILE.piggyMax, bank + FRAGILE.piggyPerWord);

/** Pays out Hamm's savings when the player smashes him, and removes him for the run. */
export const smashPiggy = (gs: GameState): { gameState: GameState; points: number } | null => {
    const charm = gs.activeCharms.find(c => c.id === 'hammPiggyBank');
    if (!charm) return null;
    const points = gs.piggyBank ?? 0;
    const score = gs.score + points;
    const entry: EventLogEntry = { type: 'event', id: `piggy-${Date.now()}`, name: charm.name, icon: '🐷',
        description: `Smashed Hamm: +${points.toLocaleString()} points.`, scoreChange: points, cumulativeScore: score };
    return { points, gameState: { ...gs, score, piggyBank: 0,
        activeCharms: gs.activeCharms.filter(c => c.id !== charm.id),
        activeBuffs: gs.activeBuffs.filter(b => b.id !== charm.id),
        shatteredCharms: [...new Set([...(gs.shatteredCharms ?? []), charm.id])],
        log: [...gs.log, entry] } };
};

/**
 * v7.87.0: one more valid word on every fragile charm held. Any that reach FRAGILE.lifeWords break
 * (gone for the run, never offered again); Hamm smashes himself and pays out his savings. Returns
 * the card to show when something broke, or a warning when one has a single word left.
 */
export const wearFragile = (gs: GameState): { gameState: GameState; card: ModalContent | null; warning: string | null } => {
    const glass = gs.activeCharms.filter(c => c.breaks);
    if (glass.length === 0) return { gameState: gs, card: null, warning: null };
    const counts = { ...(gs.fragileWords ?? {}) };
    glass.forEach(c => { counts[c.id] = (counts[c.id] ?? 0) + 1; });
    const done = glass.filter(c => counts[c.id] >= FRAGILE.lifeWords);
    if (done.length === 0) {
        const last = glass.filter(c => counts[c.id] === FRAGILE.lifeWords - 1);
        const warning = last.length ? `💔 ${last.map(c => `${c.icon} ${c.name}`).join(' and ')}: LAST WORD!` : null;
        return { gameState: { ...gs, fragileWords: counts }, card: null, warning };
    }
    const ids = done.map(c => c.id);
    ids.forEach(id => { delete counts[id]; });
    const payout = ids.includes('hammPiggyBank') ? (gs.piggyBank ?? 0) : 0;
    const score = gs.score + payout;
    const parts = done.map(c => `${c.icon} ${c.name}`);
    const names = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    const hammNote = ids.includes('hammPiggyBank') ? ` Hamm smashed himself and paid out his savings: +${payout.toLocaleString()} points.` : '';
    const entry: EventLogEntry = { type: 'event', id: `wornout-${Date.now()}`, name: 'Fragile charm broke', icon: '💥',
        description: `${names} lasted ${FRAGILE.lifeWords} words and broke.${hammNote}`, scoreChange: payout, cumulativeScore: score };
    const card: ModalContent = outcome({ icon: '💥', name: 'Fragile charm' },
        done.length > 1 ? '💥 FRAGILE CHARMS BROKE' : `💥 ${done[0].name.toUpperCase()} BROKE`,
        `${names} lasted all ${FRAGILE.lifeWords} words and ${done.length > 1 ? 'are' : 'is'} gone for the rest of the run.${hammNote} Your charm slot is free for the next charm offer.`,
        'neutral');
    return { card, warning: null, gameState: { ...gs, score, fragileWords: counts,
        activeCharms: gs.activeCharms.filter(c => !ids.includes(c.id)),
        activeBuffs: gs.activeBuffs.filter(b => !ids.includes(b.id)),
        charmUpgrades: (gs.charmUpgrades ?? []).filter(id => !ids.includes(id)),
        shatteredCharms: [...new Set([...(gs.shatteredCharms ?? []), ...ids])],
        ...(ids.includes('hammPiggyBank') ? { piggyBank: 0 } : {}),
        log: [...gs.log, entry] } };
};

/**
 * v8.25.0: fragile charms with their own break rule (🚘 Ricky Bobby, 🏺 Lara's Idol) break on the word that misses it.
 * Same result as wearing out: gone for the run, never offered again, and a card that says why.
 */
export const snapFragile = (gs: GameState, snaps: { id: string; why: string }[]): { gameState: GameState; card: ModalContent | null } => {
    const done = gs.activeCharms.filter(c => snaps.some(s => s.id === c.id));
    if (done.length === 0) return { gameState: gs, card: null };
    const ids = done.map(c => c.id);
    const counts = { ...(gs.fragileWords ?? {}) };
    ids.forEach(id => { delete counts[id]; });
    const lines = done.map(c => `${c.icon} ${c.name} broke: ${snaps.find(s => s.id === c.id)!.why}.`);
    const entry: EventLogEntry = { type: 'event', id: `snapped-${Date.now()}`, name: 'Fragile charm broke', icon: '💥',
        description: lines.join(' '), scoreChange: 0, cumulativeScore: gs.score };
    const card: ModalContent = outcome({ icon: '💥', name: 'Fragile charm' },
        done.length > 1 ? '💥 FRAGILE CHARMS BROKE' : `💥 ${done[0].name.toUpperCase()} BROKE`,
        `${lines.join('\n')}\n\n${done.length > 1 ? "They're" : "It's"} gone for the rest of the run. Your charm slot is free for the next charm offer.`, 'lose');
    return { card, gameState: { ...gs, fragileWords: counts,
        activeCharms: gs.activeCharms.filter(c => !ids.includes(c.id)),
        activeBuffs: gs.activeBuffs.filter(b => !ids.includes(b.id)),
        charmUpgrades: (gs.charmUpgrades ?? []).filter(id => !ids.includes(id)),
        shatteredCharms: [...new Set([...(gs.shatteredCharms ?? []), ...ids])],
        log: [...gs.log, entry] } };
};

/** The game reducer, plus the time ledger: clock gains from shuffles and power-ups are recorded by source. */
export function gameReducer(state: GameScreenState, action: GameAction): GameScreenState {
    const next = payLTrain(state, payFinalFrontier(state, trackFlair(state, action, shatterFragile(state, payTapeUse(state, payBackpack(state, logPowerPlayUse(state, baseGameReducer(state, action), action), action), action), action))));
    const source = TIME_GAIN_SOURCE[action.type];
    const gained = next.time - state.time;
    if (!source || gained <= 0 || !next.gameState || state.gameState?.roundType === 'golden' || next.gameState.roundType === 'golden') return next;
    return { ...next, gameState: creditTime(next.gameState, source, gained) };
}

/**
 * Flair (v7.110.0) needs two things the run doesn't keep otherwise: the level of the first strike that
 * landed (any source: an invalid word, Jackass, a gamble) and whether a full charm trio was ever held.
 */
function trackFlair(state: GameScreenState, action: GameAction, next: GameScreenState): GameScreenState {
    const before = state.gameState, gs = next.gameState;
    // An action the reducer refused (or that changed nothing) stays the same state.
    if (!gs || next === state || gs === before) return next;
    let out = gs;
    // v7.111.0 (Sophomore Year): the most charms and Collector's Tiles held at once, and the first shuffle's level.
    if (gs.activeCharms.length > (out.maxCharmsHeld ?? 0)) out = { ...out, maxCharmsHeld: gs.activeCharms.length };
    if ((gs.collectorTiles?.length ?? 0) > (out.maxCollectorTiles ?? 0)) out = { ...out, maxCollectorTiles: gs.collectorTiles!.length };
    if (action.type === 'PERFORM_SHUFFLE' && !action.payload.isFromChallengeWin && out.firstShuffleLevel === undefined && before) out = { ...out, firstShuffleLevel: runLevel(before) };
    // v7.112.0 (Junior and Senior Year): every strike's level, the first PowerPlay, the time each level was
    // reached, the most complete charm sets held at once and every Collector's Tile kind owned.
    if (before && gs.strikes > before.strikes) out = { ...out, strikeLevels: [...(out.strikeLevels ?? []), ...Array(gs.strikes - before.strikes).fill(runLevel(before))] };
    if (out.firstPowerPlayLevel === undefined && before && gs.log.length > before.log.length
        && gs.log.slice(before.log.length).some(e => e.type === 'event' && POWER_PLAY_NAMES.has(e.name))) out = { ...out, firstPowerPlayLevel: runLevel(before) };
    const lvl = runLevel(gs);
    if (out.levelMs?.[lvl] === undefined && (lvl > 1 || !out.levelMs)) out = { ...out, levelMs: { ...(out.levelMs ?? {}), [lvl]: gs.playMs ?? 0 } };
    if (gs.activeCharms !== before?.activeCharms) {
        const sets = completedSets(gs.activeCharms.map(c => c.id)).length;
        if (sets > (out.maxCompleteSets ?? 0)) out = { ...out, maxCompleteSets: sets };
    }
    const kinds = (gs.collectorTiles ?? []).map(t => t.kind).filter(k => !(out.collectorKinds ?? []).includes(k));
    if (kinds.length) out = { ...out, collectorKinds: [...new Set([...(out.collectorKinds ?? []), ...kinds])] };
    if (out.firstStrikeLevel === undefined && before && gs.strikes > before.strikes) out = { ...out, firstStrikeLevel: runLevel(before) };
    if (!out.fullTrioHeld && gs.activeCharms !== before?.activeCharms && completedSets(gs.activeCharms.map(c => c.id)).some(set => set.members.length >= 3)) out = { ...out, fullTrioHeld: true };
    return out === gs ? next : { ...next, gameState: out };
}

/**
 * Fragile charms (v7.70.0, the owner's rule): any invalid word or strike shatters every fragile charm
 * held, for the rest of the run, even when a shield, Plot Armor, a waiting
 * Chubbs or Happy Little Accidents stops the strike itself. ADD_STRIKE runs for every invalid word
 * and every strike; Jackass and With Great Power add theirs directly, so a rising strike count counts too.
 */
function shatterFragile(state: GameScreenState, next: GameScreenState, action: GameAction): GameScreenState {
    const gs = next.gameState;
    if (!gs) return next;
    const hit = action.type === 'ADD_STRIKE' || gs.strikes > (state.gameState?.strikes ?? 0);
    const glass = gs.activeCharms.filter(c => c.breaks);
    if (!hit || glass.length === 0) return next;
    const ids = glass.map(c => c.id);
    const parts = glass.map(c => `${c.icon} ${c.name}`);
    const names = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    // 🐷 Hamm's savings spill out and are lost with him (v7.73.0).
    const lost = ids.includes('hammPiggyBank') ? (gs.piggyBank ?? 0) : 0;
    const lostNote = lost > 0 ? ` Hamm's ${lost.toLocaleString()} in savings went with him.` : '';
    const entry: EventLogEntry = { type: 'event', id: `shatter-${Date.now()}`, name: 'Fragile charm shattered', icon: '💥',
        description: `${names} shattered. ${glass.length > 1 ? "They're" : "It's"} gone for the rest of the run.${lostNote}`, scoreChange: 0, cumulativeScore: gs.score };
    const card: ModalContent = outcome({ icon: '💥', name: 'Fragile charm' }, glass.length > 1 ? '💥 FRAGILE CHARMS SHATTERED' : `💥 ${glass[0].name.toUpperCase()} SHATTERED`,
        `${names} ${glass.length > 1 ? 'are' : 'is'} gone for the rest of the run.${lostNote} Fragile charms break on any invalid word or strike, and nothing protects them.`, 'lose');
    const gameState: GameState = { ...gs,
        activeCharms: gs.activeCharms.filter(c => !c.breaks),
        activeBuffs: gs.activeBuffs.filter(b => !ids.includes(b.id)),
        charmUpgrades: (gs.charmUpgrades ?? []).filter(id => !ids.includes(id)),
        shatteredCharms: [...new Set([...(gs.shatteredCharms ?? []), ...ids])],
        ...(lost > 0 || ids.includes('hammPiggyBank') ? { piggyBank: 0 } : {}),
        log: [...gs.log, entry] };
    return next.modalContent
        ? { ...next, gameState, modalQueue: [...next.modalQueue, card] }
        : { ...next, gameState, modalContent: card, isPaused: true };
}

/**
 * Mystery Tape (v7.61.0): the PowerPlay that came out of a tape pays MYSTERY_TAPE.usePoints (a
 * prize) when it's used. Swapping it out for another drops the bonus.
 */
function payTapeUse(state: GameScreenState, next: GameScreenState, action: GameAction): GameScreenState {
    const tapeId = state.gameState?.tapeBonusId;
    if (!tapeId || !next.gameState) return next;
    const used = usedPowerPlay(state, next, action);
    const stillHeld = next.gameState.availablePowerPlays.some(p => p.id === tapeId);
    if (used?.id === tapeId) {
        const pts = prizeFor(MYSTERY_TAPE.usePoints, runLevel(next.gameState));
        const score = next.gameState.score + pts;
        return { ...next, gameState: { ...next.gameState, score, tapeBonusId: null,
            lastPowerPlayResult: { message: `📼 Mystery Tape played! +${pts} points.`, scoreChange: pts },
            log: [...next.gameState.log, { type: 'event', id: `tape-use-${Date.now()}`, name: 'Mystery Tape played', icon: '📼',
                description: `Used ${used.icon} ${used.name} from a Mystery Tape: +${pts} points.`, scoreChange: pts, cumulativeScore: score } as EventLogEntry] } };
    }
    return stillHeld ? next : { ...next, gameState: { ...next.gameState, tapeBonusId: null } };
}

/**
 * The PowerPlay this action used, if any. A PowerPlay counts as used when the held one leaves the
 * pocket (any action but a swap or keep), or when an instant one is picked.
 */
function usedPowerPlay(state: GameScreenState, next: GameScreenState, action: GameAction): PowerPlay | null {
    const gs = next.gameState;
    // Store checkouts and returns swap the pocket; nothing in it was played (v7.100.4).
    if (!gs || action.type === 'KEEP_POWER_PLAY' || action.type === 'STORE_RENT' || action.type === 'STORE_UNDO_TRADE') return null;
    if (action.type === 'CHOOSE_POWER_PLAY') return INSTANT_POWER_PLAY_IDS.has(action.payload.powerPlay.id) ? action.payload.powerPlay : null;
    return (state.gameState?.availablePowerPlays ?? []).find(p => !gs.availablePowerPlays.some(n => n.id === p.id)) ?? null;
}

/** Logs a PowerPlay's use in the event log, unless its own effect already logged it. */
function logPowerPlayUse(state: GameScreenState, next: GameScreenState, action: GameAction): GameScreenState {
    const used = usedPowerPlay(state, next, action);
    if (!used) return next;
    // Anonymous usage stat (fire-and-forget; off in dev, so a dev double-render never double-counts).
    sendStat({ type: 'pp_use', pp: used.id, level: runLevel(next.gameState) }, state.gameState?.tapeBonusId === used.id ? { tape: true } : undefined);
    // Multiplicity copies the last PowerPlay used (not itself, a once-per-run one or a pick-and-fire one).
    const copyable = used.id !== 'multiplicity' && !used.oncePerRun && !INSTANT_POWER_PLAY_IDS.has(used.id);
    const gs = copyable ? { ...next.gameState, lastPowerPlayUsed: used.id } : next.gameState;
    next = { ...next, gameState: gs };
    const added = gs.log.slice(state.gameState?.log.length ?? 0);
    if (added.some(e => e.type === 'event' && e.name === used.name)) return next;
    return {
        ...next,
        gameState: {
            ...gs,
            log: [...gs.log, {
                type: 'event', id: `pp-used-${used.id}-${Date.now()}`, name: used.name, icon: used.icon,
                description: used.description, scoreChange: 0, cumulativeScore: gs.score,
            } as EventLogEntry],
        },
    };
}

/** Backpack, Backpack! charm: every PowerPlay used pays a bonus. */
/**
 * The Final Frontier (v8.0.1, a player's report): every 1,000 points while it's held earns a free STUCK? check, up to
 * CHARM_BONUS.maxBankedChallenges. It used to count only the thousands a word's own score crossed, so a thousand
 * crossed by a Golden word, a score gate, a gamble, Last Words or any other payout was skipped for good. Now
 * `frontierMark` remembers the last thousand it counted (set when the charm is equipped, so points from before
 * don't pay), and any change of score settles it. A check earned with the bank full is still counted, and the log says so.
 */
export function payFinalFrontier(state: GameScreenState, next: GameScreenState): GameScreenState {
    const gs = next.gameState;
    if (!gs || next === state) return next;
    const held = gs.activeCharms.some(c => c.id === 'finalFrontier');
    if (!held) return gs.frontierMark === undefined ? next : { ...next, gameState: { ...gs, frontierMark: undefined } };
    const k = Math.floor(Math.max(0, gs.score) / 1000);
    const wasHeld = !!state.gameState?.activeCharms.some(c => c.id === 'finalFrontier');
    const mark = gs.frontierMark ?? (wasHeld ? Math.floor(Math.max(0, state.gameState!.score) / 1000) : k);
    if (k <= mark) return mark === gs.frontierMark ? next : { ...next, gameState: { ...gs, frontierMark: mark } };
    const earned = k - mark;
    const room = Math.max(0, CHARM_BONUS.maxBankedChallenges - Math.max(0, gs.challengeCount));
    const added = Math.min(earned, room);
    const challengeCount = Math.max(0, gs.challengeCount) + added;
    const prev = gs.lastPowerPlayResult;
    const note = added > 0 ? `🧑‍🚀 Final Frontier! +${added} STUCK? ${added > 1 ? 'checks' : 'check'}.` : null;
    return {
        ...next,
        gameState: {
            ...gs,
            frontierMark: k,
            challengeCount,
            log: [...gs.log, {
                type: 'event', id: `charm-finalFrontier-${Date.now()}`, name: 'The Final Frontier', icon: '🧑‍🚀',
                description: added > 0
                    ? `Passed ${(k * 1000).toLocaleString()} points: +${added} STUCK? ${added > 1 ? 'checks' : 'check'} (you have ${challengeCount}).`
                    : `Passed ${(k * 1000).toLocaleString()} points, but you already hold ${CHARM_BONUS.maxBankedChallenges} STUCK? checks, the most it banks.`,
                scoreChange: 0, cumulativeScore: gs.score,
            } as EventLogEntry],
            ...(note ? { lastPowerPlayResult: prev && prev !== state.gameState?.lastPowerPlayResult ? { message: `${prev.message} ${note}`, scoreChange: prev.scoreChange } : { message: note, scoreChange: 0 } } : {}),
        },
    };
}

/**
 * L Train Shuffle (v8.0.2, the owner's ask to check it): every valid word with both an L and a T earns a free shuffle,
 * up to CHARM_BONUS.maxBankedShuffles. The cap was 2 while a run starts with 3 shuffles, so it did nothing until two
 * were spent; and a Golden word (its own branch) never counted. It now reads every valid word the action logged,
 * Golden or not, and logs each shuffle, or that the bank was full.
 */
export function payLTrain(state: GameScreenState, next: GameScreenState): GameScreenState {
    const gs = next.gameState, before = state.gameState;
    if (!gs || !before || next === state || gs.log.length <= before.log.length) return next;
    const charm = gs.activeCharms.find(c => c.id === 'lTrainShuffle');
    if (!charm) return next;
    const words = gs.log.slice(before.log.length).filter(e => e.type === 'word' && e.status === 'valid' && /L/i.test(e.word) && /T/i.test(e.word)) as { word: string }[];
    if (!words.length) return next;
    let shuffleCount = gs.shuffleCount;
    const entries: EventLogEntry[] = words.map((w, i) => {
        const full = shuffleCount >= CHARM_BONUS.maxBankedShuffles;
        if (!full) shuffleCount += 1;
        return {
            type: 'event', id: `charm-lTrain-${Date.now()}-${i}`, name: charm.name, icon: '🚆',
            description: full ? `L and T in "${w.word.toUpperCase()}", but you already hold ${CHARM_BONUS.maxBankedShuffles} shuffles, the most it banks.`
                : `L and T in "${w.word.toUpperCase()}": free shuffle (you have ${shuffleCount}).`,
            scoreChange: 0, cumulativeScore: gs.score,
        } as EventLogEntry;
    });
    const added = shuffleCount - gs.shuffleCount;
    const prev = gs.lastPowerPlayResult;
    const note = added > 0 ? `🚆 L Train Shuffle! +${added} free ${added > 1 ? 'shuffles' : 'shuffle'}.` : null;
    return {
        ...next,
        gameState: {
            ...gs, shuffleCount, log: [...gs.log, ...entries],
            ...(note ? { lastPowerPlayResult: prev && prev !== before.lastPowerPlayResult ? { message: `${prev.message} ${note}`, scoreChange: prev.scoreChange } : { message: note, scoreChange: 0 } } : {}),
        },
    };
}

function payBackpack(state: GameScreenState, next: GameScreenState, action: GameAction): GameScreenState {
    const gs = next.gameState;
    if (!gs?.activeCharms?.some(c => c.id === 'backpack')) return next;
    if (!usedPowerPlay(state, next, action)) return next;
    const bonus = CHARM_BONUS.backpack;
    const score = gs.score + bonus;
    const prev = gs.lastPowerPlayResult;
    return {
        ...next,
        gameState: {
            ...gs,
            score,
            log: [...gs.log, {
                type: 'event', id: `charm-backpack-${Date.now()}`, name: 'Backpack, Backpack!', icon: '🎒',
                description: `Used a PowerPlay: +${bonus} points.`, scoreChange: bonus, cumulativeScore: score,
            } as EventLogEntry],
            lastPowerPlayResult: prev
                ? { message: `${prev.message} 🎒 +${bonus}`, scoreChange: prev.scoreChange + bonus }
                : { message: `🎒 Backpack! +${bonus} points.`, scoreChange: bonus },
        },
    };
}

function baseGameReducer(state: GameScreenState, action: GameAction): GameScreenState {
    let { gameState } = state;

    switch (action.type) {
        case 'SET_IS_LOADING': return { ...state, isLoading: action.payload, loadingMessage: action.payload ? state.loadingMessage : null };
        case 'SET_LOADING_MESSAGE': return { ...state, loadingMessage: action.payload };
        case 'RETURN_BUILD_ROW': return withBuildRowReturned(state);
        // A gamble card's board, kept in its pop-up so the auto-save stores it (v7.28.9).
        // 📼 The Video Store (v7.96.0). The card's shelf, what's sold and the receipt live in the pop-up's
        // data (saved with the run); every price comes off the clock, never under VIDEO_STORE.keepAtLeast.
        case 'STORE_RENT': {
            const m = state.modalContent;
            if (m?.type !== 'video-store') return state;
            const shelf = (m.data?.shelf ?? []) as Tape[];
            const sold = (m.data?.sold ?? []) as number[];
            const tape = shelf[action.payload.index];
            if (!tape || sold.includes(action.payload.index) || !canAfford(state.time, tape.price)) return state;
            let next: GameScreenState = state;
            let name = '';
            // v7.100.4: what a return needs (until Done).
            const rent: NonNullable<StoreLine['rent']> = { kind: tape.kind, id: tape.id, idx: action.payload.index, deal: Number(m.data?.deal ?? 0) };
            if (tape.kind === 'charm') {
                const charm = CHARMS_LIST.find(c => c.id === tape.id);
                if (!charm || gameState.activeCharms.length >= CHARM_SLOTS || gameState.activeCharms.some(c => c.id === charm.id)) return state;
                rent.prevCd = gameState.charmCooldowns?.[charm.id] ?? null;
                next = baseGameReducer(state, { type: 'CHOOSE_CHARM', payload: { charm, hand: state.hand, allOffered: [charm] } });
                name = `${charm.icon} ${charm.name}`;
            } else if (tape.kind === 'powerPlay') {
                const pp = POWER_PLAYS_LIST.find(p => p.id === tape.id);
                if (!pp) return state;
                rent.prevPocket = gameState.availablePowerPlays[0]?.id ?? null;
                rent.prevPockets = gameState.availablePowerPlays.map(p => p.id);
                rent.prevTape = gameState.tapeBonusId ?? null;
                rent.prevOnce = [...(gameState.oncePerRunTaken ?? [])];
                rent.prevCd = gameState.powerPlayCooldowns?.[pp.id] ?? null;
                next = baseGameReducer(state, { type: 'CHOOSE_POWER_PLAY', payload: { powerPlay: pp, allOffered: [pp] } });
                name = `${pp.icon} ${pp.name}`;
            } else if (tape.kind === 'poster') {
                const g = genreById(tape.id);
                if (!g) return state;
                rent.prevStars = gameState.genreStars?.[g.id] ?? 0;
                const stars = Math.min(GENRE_VALUES.maxStars, rent.prevStars + 1);
                next = { ...state, gameState: { ...gameState, genreStars: { ...(gameState.genreStars ?? {}), [g.id]: stars },
                    lastPowerPlayResult: { message: `${g.icon} ${g.name} is now ★${stars}: words with ${g.rule} earn +${stars * (GENRE_VALUES.perStar[g.id] ?? 0)}.`, scoreChange: 0 } } };
                name = `${g.icon} ${g.name} poster (★${stars})`;
            } else {
                const info = collectorInfo(tape.id);
                if (!info || (gameState.collectorTiles ?? []).length >= COLLECTOR.max) return state;
                rent.colId = `col-${Date.now()}-${(gameState.collectorTiles ?? []).length}`;
                next = { ...state, gameState: { ...gameState, collectorTiles: [...(gameState.collectorTiles ?? []), { id: rent.colId, kind: info.kind, fresh: true }] } };
                name = `${info.icon} ${info.name}`;
            }
            const gs2 = next.gameState;
            const entry: EventLogEntry = { type: 'event', id: `store-rent-${Date.now()}`, name: 'Video Store', icon: '📼', description: `Checked out ${name} for ${tape.price}s.`, scoreChange: 0, cumulativeScore: gs2.score };
            const time = next.time - tape.price;
            return { ...next, isPaused: true, time,
                // d is the clock's real change (a Power Glove adds its seconds on equip), so a return undoes exactly that.
                modalContent: { ...m, data: { ...m.data, sold: [...sold, action.payload.index], lines: [...(m.data?.lines ?? []), { t: name, d: time - state.time, rent }] } },
                gameState: { ...gs2, log: [...gs2.log, entry] } };
        }
        case 'STORE_RESTOCK': {
            const m = state.modalContent;
            if (m?.type !== 'video-store') return state;
            const restocks = Number(m.data?.deal ?? 0);
            const cost = storeRestockCost(gameState, restocks);
            if (!canAfford(state.time, cost)) return state;
            const deal = restocks + 1;
            return { ...state, time: state.time - cost,
                modalContent: { ...m, data: { ...m.data, deal, shelf: storeShelf(gameState, Number(m.data?.level ?? runLevel(gameState)), deal), sold: [],
                    lines: [...(m.data?.lines ?? []), { t: 'Restock the shelf', d: -cost }] } } };
        }
        case 'STORE_TRADE_IN': {
            const m = state.modalContent;
            if (m?.type !== 'video-store') return state;
            const charm = gameState.activeCharms.find(c => c.id === action.payload.charmId);
            if (!charm || charm.breaks) return state;
            const upgraded = (gameState.charmUpgrades ?? []).includes(charm.id);
            const back = tradeInValue(charm, upgraded);
            let hand = state.hand;
            let tileBag = state.tileBag;
            let gs = { ...gameState,
                activeCharms: gameState.activeCharms.filter(c => c.id !== charm.id),
                activeBuffs: gameState.activeBuffs.filter(b => b.id !== charm.id),
                charmUpgrades: (gameState.charmUpgrades ?? []).filter(id => id !== charm.id) };
            // Trading in Hold That Thought hands back the parked tile (or returns it to the bag).
            if (charm.id === HOLD_SLOT.charmId && gs.holdTile) {
                const slot = hand.indexOf(null);
                if (slot !== -1) { hand = [...hand]; hand[slot] = gs.holdTile; } else tileBag = [...tileBag, gs.holdTile.letter];
                gs.holdTile = null;
            }
            const cap = charm.id === 'powerGlove' ? GAMEPLAY.timeBank.max : bankMax(gs);
            const time = Math.max(state.time, clampTime(state.time + back, cap));
            const entry: EventLogEntry = { type: 'event', id: `store-trade-${Date.now()}`, name: 'Video Store', icon: '📼', description: `Traded in ${charm.icon} ${charm.name} for ${back}s.`, scoreChange: 0, cumulativeScore: gs.score };
            gs = { ...gs, log: [...gs.log, entry] };
            return { ...state, hand, tileBag, time, gameState: gs,
                modalContent: { ...m, data: { ...m.data, lines: [...(m.data?.lines ?? []), { t: `Traded in ${charm.icon} ${charm.name}${upgraded ? ' ⭐' : ''}`, d: time - state.time,
                    // v7.96.10: what a take-back needs (until Done): the charm, its upgrade and buff, the clock before.
                    trade: { id: charm.id, up: upgraded, buff: gameState.activeBuffs.some(b => b.id === charm.id), at: state.time } }] } } };
        }
        // v7.96.10 (the owner's ask): a trade-in can be taken back until the player taps Done. The charm returns
        // with its upgrade and its counters (a trade-in never reset them), and the seconds come back off the clock.
        case 'STORE_UNDO_TRADE': {
            const m = state.modalContent;
            if (m?.type !== 'video-store' || m.data?.left) return state;
            const lines = (m.data?.lines ?? []) as StoreLine[];
            const line = lines[action.payload.line];
            // v7.100.4 (the owner's ask): any checkout can be returned until Done, for every second it cost.
            if (line?.rent) {
                const r = line.rent;
                if (returnBlock(line, gameState)) return state;
                let gs: GameState = { ...gameState };
                let hand = state.hand;
                let tileBag = state.tileBag;
                let name = line.t;
                if (r.kind === 'charm') {
                    gs.activeCharms = gs.activeCharms.filter(c => c.id !== r.id);
                    gs.activeBuffs = gs.activeBuffs.filter(b => b.id !== r.id);
                    gs.charmUpgrades = (gs.charmUpgrades ?? []).filter(id => id !== r.id);
                    const cd = { ...(gs.charmCooldowns ?? {}) };
                    if (r.prevCd == null) delete cd[r.id]; else cd[r.id] = r.prevCd;
                    gs.charmCooldowns = cd;
                    if (r.id === HOLD_SLOT.charmId && gs.holdTile) {
                        const slot = hand.indexOf(null);
                        if (slot !== -1) { hand = [...hand]; hand[slot] = gs.holdTile; } else tileBag = [...tileBag, gs.holdTile.letter];
                        gs.holdTile = null;
                    }
                } else if (r.kind === 'powerPlay') {
                    // v8.25.0: the whole pocket as it was (🚔 TARDIS holds two); older lines only kept the first.
                    const ids = r.prevPockets ?? (r.prevPocket ? [r.prevPocket] : []);
                    gs.availablePowerPlays = ids.map(id => POWER_PLAYS_LIST.find(p => p.id === id)).filter((p): p is PowerPlay => !!p);
                    if (r.prevTape) gs.tapeBonusId = r.prevTape;
                    if (r.prevOnce) gs.oncePerRunTaken = r.prevOnce;
                    const cd = { ...(gs.powerPlayCooldowns ?? {}) };
                    if (r.prevCd == null) delete cd[r.id]; else cd[r.id] = r.prevCd;
                    gs.powerPlayCooldowns = cd;
                } else if (r.kind === 'poster') {
                    gs.genreStars = { ...(gs.genreStars ?? {}), [r.id]: r.prevStars ?? 0 };
                    name = name.replace(/ \(★\d\)$/, '');
                } else {
                    gs.collectorTiles = (gs.collectorTiles ?? []).filter(t => t.id !== r.colId);
                }
                const time = Math.max(state.time, clampTime(state.time - line.d, bankMax(gs)));
                const entry: EventLogEntry = { type: 'event', id: `store-return-${Date.now()}`, name: 'Video Store', icon: '📼', description: `Returned ${name} (+${time - state.time}s).`, scoreChange: 0, cumulativeScore: gs.score };
                const sold = ((m.data?.sold ?? []) as number[]).filter(i => !(r.deal === Number(m.data?.deal ?? 0) && i === r.idx));
                return { ...state, hand, tileBag, time, gameState: { ...gs, log: [...gs.log, entry] },
                    modalContent: { ...m, data: { ...m.data, sold, lines: lines.filter((_, i) => i !== action.payload.line) } } };
            }
            const charm = line?.trade ? CHARMS_LIST.find(c => c.id === line.trade!.id) : undefined;
            if (!line?.trade || !charm || !canTakeBack(line, state.time, gameState.activeCharms)) return state;
            const time = state.time - line.d;
            const gs = { ...gameState,
                activeCharms: [...gameState.activeCharms, charm],
                activeBuffs: line.trade.buff ? [...gameState.activeBuffs, charm] : gameState.activeBuffs,
                charmUpgrades: line.trade.up ? [...(gameState.charmUpgrades ?? []), charm.id] : gameState.charmUpgrades };
            const entry: EventLogEntry = { type: 'event', id: `store-untrade-${Date.now()}`, name: 'Video Store', icon: '📼', description: `Took back ${charm.icon} ${charm.name} (−${line.d}s).`, scoreChange: 0, cumulativeScore: gs.score };
            return { ...state, time, gameState: { ...gs, log: [...gs.log, entry] },
                modalContent: { ...m, data: { ...m.data, lines: lines.filter((_, i) => i !== action.payload.line) } } };
        }
        case 'STORE_LEAVE': {
            // Walking out with nothing pays a small prize; once you've rented anything it's just "Done".
            const m = state.modalContent;
            if (m?.type !== 'video-store' || m.data?.left) return state;
            const rented = ((m.data?.sold ?? []) as number[]).length > 0 || ((m.data?.lines ?? []) as unknown[]).length > 0;
            const done = { ...state, modalContent: { ...m, data: { ...m.data, left: true } } };
            if (rented) return done;
            const pts = prizeFor(VIDEO_STORE.walkOut, runLevel(gameState));
            const score = gameState.score + pts;
            const entry: EventLogEntry = { type: 'event', id: `store-walk-${Date.now()}`, name: 'Video Store', icon: '📼', description: `Walked out with nothing: +${pts} points.`, scoreChange: pts, cumulativeScore: score };
            return { ...done, gameState: { ...gameState, score, log: [...gameState.log, entry],
                lastPowerPlayResult: { message: `🚪 Walked out of the Video Store: +${pts} points.`, scoreChange: pts } } };
        }
        // 📺 Static Tile (v7.96.0): the blank becomes the letter the player picked (worth 0 points).
        case 'SET_STATIC_LETTER': {
            const letter = action.payload.letter.toUpperCase();
            if (!/^[A-Z]$/.test(letter)) return state;
            const fix = (t: Tile | null) => (t && t.id === action.payload.tileId && (t.collector === 'static' || t.wild) ? { ...t, letter, points: 0 } : t);
            return { ...state, hand: state.hand.map(fix),
                buildRow: state.buildRow.map(b => (b && b.tile.id === action.payload.tileId ? { ...b, tile: fix(b.tile)! } : b)) };
        }
        case 'SET_GAMBLE_STATE': {
            const m = state.modalContent;
            if (m?.type !== 'gamble' && m?.type !== 'minigame' && m?.type !== 'croc' && m?.type !== 'scratch' && m?.type !== 'last-words') return state;
            return { ...state, modalContent: { ...m, data: { ...m.data, saved: { ...(m.data?.saved ?? {}), [action.payload.key]: action.payload.value } } } };
        }
        case 'SET_HAND_AND_BAG': return { ...state, hand: action.payload.hand, tileBag: action.payload.tileBag };
        case 'SET_MESSAGE': return { ...state, message: action.payload };
        // Only clear the message this timer belongs to, so a newer message isn't cut short.
        case 'CLEAR_MESSAGE': return action.payload === undefined || state.message === action.payload ? { ...state, message: '' } : state;
        case 'PAUSE_GAME': return { ...state, isPaused: true };
        case 'RESUME_GAME': return { ...state, isPaused: false, time: state.time }; // Prevent timer reset on resume
        // playMs: real time the clock has run this run (usage stats). Kept outside gameState so a tick doesn't touch it.
        case 'TICK_TIMER': return { ...state, time: state.time - 1, playMs: (state.playMs ?? 0) + (action.ms ?? 1000), quizMs: (state.quizMs ?? 0) + (action.ms ?? 1000) };
        // ❄️ A frozen clock: the freeze counts down instead of the bank.
        case 'TICK_FREEZE': {
            const freezeLeft = Math.max(0, (state.gameState.freezeLeft ?? 0) - 1);
            let gs = { ...state.gameState, freezeLeft };
            // Ludicrous Speed (v7.55.0): the sprint ends when its frozen seconds run out.
            if (freezeLeft === 0 && gs.activePowerPlays.ludicrousSpeed === true) {
                const { ludicrousSpeed: _done, ...rest } = gs.activePowerPlays;
                gs = { ...gs, activePowerPlays: rest, activeBuffs: gs.activeBuffs.filter(b => b.id !== 'ludicrousSpeed'), lastPowerPlayResult: { message: '🚀 Ludicrous Speed is over. Back to normal speed!', scoreChange: 0 } };
            }
            return { ...state, quizMs: (state.quizMs ?? 0) + 1000, gameState: gs };
        }
        case 'ADD_TIME': return {...state, time: clampTime(state.time + action.payload, bankMax(state.gameState)) };
        case 'SET_TIME': return { ...state, time: action.payload };
        case 'UPDATE_GAME_STATE': return { ...state, gameState: { ...state.gameState, ...action.payload } };
        // v7.97.0 (the owner's design): lighting the hinted power word's tiles costs POWER_WORD_EFFECTS.lightSeconds
        // off the clock, once. The prize stays whole.
        case 'LIGHT_POWER_WORD': {
            const hint = gameState.powerHint;
            const cost = POWER_WORD_EFFECTS.lightSeconds;
            if (!hint || hint.lit || !canLightPowerWord(state.time)) return state;
            const entry: EventLogEntry = { type: 'event', id: `pw-light-${Date.now()}`, name: 'Power word hint', icon: '💡', description: `Lit the power word's tiles for ${cost}s.`, scoreChange: 0, cumulativeScore: gameState.score };
            return { ...state, time: state.time - cost, timeGain: { seconds: -cost, key: Date.now() },
                gameState: { ...gameState, powerHint: { ...hint, lit: true }, log: [...gameState.log, entry] } };
        }
        case 'SET_CHALLENGE_WORD_DATA': return { ...state, challengeWordData: action.payload };
        case 'SELECT_TILE_FOR_SELECTION': return { ...state, tileForSelection: action.payload };
        case 'STORE_LAST_TURN':
            // Snapshot for the Sliders PowerPlay, which rewinds to just before the last word.
            return {
                ...state,
                lastTurnState: {
                    gameState: state.gameState,
                    hand: state.hand,
                    buildRow: state.buildRow,
                    time: state.time,
                    tileBag: state.tileBag,
                },
            };
        case 'SET_HIGHLIGHTED_TILES': return { ...state, highlightedTileIds: action.payload };
        case 'SET_LONG_WORD_BONUS_NOTIFIED': return { ...state, longWordBonusNotified: action.payload };
        // A gamble PowerPlay's result (v7.25): points and/or seconds, the PowerPlay leaves the pocket,
        // and the outcome card opens. A strike result is dispatched separately (ADD_STRIKE).
        case 'APPLY_MINIGAME': {
            // Arcade mini-game payout (v7.38.0): points only, a prize that grows with the level.
            const { name, icon, points: listed, headline, detail, flat, seconds = 0 } = action.payload;
            const level = runLevel(gameState);
            // Gates pay exactly what their card says (flat); arcade games are prizes that grow with the level.
            // Are You the Keymaster? (v7.62.0; flat since v7.89.0): Score Gate events that pay anything pay CHARM_BONUS.keymaster more.
            const keymaster = flat && listed > 0 && gameState.activeCharms.some(c => c.id === 'keymaster');
            const points = flat ? (keymaster ? listed + CHARM_BONUS.keymaster : listed) : prizeFor(listed, level);
            const boosted = points !== listed;
            const boostNote = keymaster ? `🗝️ Keymaster +${CHARM_BONUS.keymaster.toLocaleString()}: ${listed.toLocaleString()} → ${points.toLocaleString()} points.` : `⬆ Level ${level} prize boost: ${listed} → ${points} points.`;
            const score = gameState.score + points;
            const entry: EventLogEntry = { type: 'event', id: `mg-${name}-${Date.now()}`, name, icon, description: headline, scoreChange: keymaster ? listed : points, cumulativeScore: keymaster ? gameState.score + listed : score };
            // v8.11.0: the Magnificent Seven's fiesta adds seconds, paid in full like PowerPlay time.
            const gained = seconds > 0 ? powerPlaySeconds(seconds) : 0;
            const time = gained ? clampTime(state.time + gained, bankMax(gameState)) : state.time;
            const timeNote = time > state.time ? `\n\n⏱ +${time - state.time} sec on your clock.` : '';
            // v7.72.4: Keymaster's extra gets its own entry, so the event log and the Gear menu credit it.
            const keyEntry: EventLogEntry[] = keymaster ? [{ type: 'event', id: `keymaster-${Date.now()}`, name: 'Are You the Keymaster?', icon: '🗝️', description: `+${CHARM_BONUS.keymaster.toLocaleString()} on ${name}.`, scoreChange: points - listed, cumulativeScore: score }] : [];
            return {
                ...state, time,
                timeGain: time !== state.time ? { seconds: time - state.time, key: Date.now() } : state.timeGain,
                isPaused: true,
                modalContent: {
                    type: 'outcome', title: name,
                    content: (boosted ? `${detail}\n\n${boostNote}` : detail) + timeNote,
                    data: { icon, headline: boosted ? boostHeadline(headline, listed, points) : headline, tone: points > 0 ? 'win' : 'lose' },
                },
                gameState: { ...gameState, score, log: [...gameState.log, entry, ...keyEntry] },
            };
        }
        case 'APPLY_GAMBLE': {
            const { powerPlay, points: listed = 0, seconds = 0, shuffles = 0, tone } = action.payload;
            // Point prizes grow with the level (PRIZE_GROWTH); the card shows the listed prize, so say what changed.
            const points = prizeFor(listed, runLevel(gameState));
            const boosted = points !== listed;
            const headline = boosted ? boostHeadline(action.payload.headline, listed, points) : action.payload.headline;
            const detail = boosted ? `${action.payload.detail}\n\n⬆ Level ${runLevel(gameState)} prize boost: ${listed} → ${points} points.` : action.payload.detail;
            const score = Math.max(0, gameState.score + points);
            const gained = seconds > 0 ? powerPlaySeconds(seconds) : seconds;
            const time = clampTime(state.time + gained, bankMax(gameState));
            const entry: EventLogEntry = { type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `${headline}. ${detail.split('\n')[0]}`, scoreChange: score - gameState.score, cumulativeScore: score };
            return {
                ...state, time,
                timeGain: time !== state.time ? { seconds: time - state.time, key: Date.now() } : state.timeGain,
                isPaused: true,
                modalContent: outcome(powerPlay, headline, detail, tone),
                gameState: {
                    ...gameState, score, log: [...gameState.log, entry],
                    ...(shuffles ? { shuffleCount: gameState.shuffleCount + shuffles } : {}),
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 },
                },
            };
        }
        // Jackass (v7.28): a strike taken on purpose (shields don't stop it) for time and a x3 next word.
        case 'JACKASS': {
            const { powerPlay } = action.payload;
            if (gameState.strikes + 1 >= maxStrikesFor(gameState)) return state;
            const gained = powerPlaySeconds(TIME_BONUS.jackass);
            const time = clampTime(state.time + gained, bankMax(gameState));
            const runAway = !!gameState.activePowerPlays.tamagotchi;
            const { tamagotchi: _pet, ...stillActive } = gameState.activePowerPlays;
            const entry: EventLogEntry = { type: 'event', id: `pp-jackass-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `Took a strike on purpose: +${gained}s, next word x${POWER_PLAY_VALUES.jackassMultiplier}.${runAway ? ' The Tamagotchi ran away.' : ''}`, scoreChange: 0, cumulativeScore: gameState.score };
            return {
                ...state, time,
                timeGain: { seconds: gained, key: Date.now() },
                isPaused: true,
                modalContent: outcome(powerPlay, `STRIKE TAKEN: +${gained}s`, `That's gonna leave a mark. Your next word scores x${POWER_PLAY_VALUES.jackassMultiplier}.${runAway ? '\n\nYour Tamagotchi got scared and ran away.' : ''}`, 'neutral'),
                gameState: {
                    ...gameState, strikes: gameState.strikes + 1, consecutiveSuccesses: 0, consecutiveValidWords: 0, perfectChainProgress: 0, mixtapeChain: null,
                    activePowerPlays: { ...stillActive, jackass: true },
                    activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== 'jackass' && b.id !== 'tamagotchi'), { ...powerPlay, description: `Your next word scores x${POWER_PLAY_VALUES.jackassMultiplier}.` }],
                    log: [...gameState.log, entry],
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 },
                },
            };
        }
        // Jenga! (v7.62.0): cash out the tower.
        case 'JENGA_CASH': {
            const tower = gameState.activePowerPlays.jenga as { blocks: number } | undefined;
            if (!tower) return state;
            const powerPlay = ppById('jenga');
            const points = prizeFor(jengaPot(tower.blocks), runLevel(gameState));
            const score = gameState.score + points;
            const { jenga: _done, ...rest } = gameState.activePowerPlays;
            const entry: EventLogEntry = { type: 'event', id: `pp-jenga-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: tower.blocks ? `Cashed out ${tower.blocks} blocks: +${points}.` : 'Walked away before the first block.', scoreChange: points, cumulativeScore: score };
            return {
                ...state, isPaused: true,
                modalContent: outcome(powerPlay, points ? `CASHED OUT +${points.toLocaleString()}` : 'NO TOWER YET', points ? `${tower.blocks} ${tower.blocks === 1 ? 'block' : 'blocks'}, safe and sound.` : 'Play a 4+ letter word first to add a block.', points ? 'win' : 'lose'),
                gameState: { ...gameState, score, activePowerPlays: rest, activeBuffs: gameState.activeBuffs.filter(b => b.id !== 'jenga'), log: [...gameState.log, entry] },
            };
        }
        // Winner Winner Chicken Dinner (v7.28): stand on the current count.
        case 'BLACKJACK_STAND': {
            const game = gameState.activePowerPlays.chickenDinner as { total: number } | undefined;
            if (!game) return state;
            const powerPlay = ppById('chickenDinner');
            const points = prizeFor(blackjackPayout(game.total), runLevel(gameState));
            const score = gameState.score + points;
            const { chickenDinner: _done, ...rest } = gameState.activePowerPlays;
            const entry: EventLogEntry = { type: 'event', id: `pp-chickenDinner-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `Stood on ${game.total}: +${points}.`, scoreChange: points, cumulativeScore: score };
            return {
                ...state, isPaused: true,
                modalContent: outcome(powerPlay, points ? `STAND ON ${game.total}: +${points}` : `STAND ON ${game.total}: NO PAYOUT`, points ? (game.total === POWER_PLAY_VALUES.blackjackTarget ? 'Winner winner, chicken dinner!' : 'The dealer pays out.') : `You need ${POWER_PLAY_VALUES.blackjackPayouts[POWER_PLAY_VALUES.blackjackPayouts.length - 1].min}+ to get paid.`, points ? 'win' : 'lose'),
                gameState: { ...gameState, score, activePowerPlays: rest, activeBuffs: gameState.activeBuffs.filter(b => b.id !== 'chickenDinner'), log: [...gameState.log, entry] },
            };
        }
        // Draft Day (v7.28): the picked pack replaces the lowest-value tiles in the hand.
        // WILDCARD (v7.50.0): a free tile of the player's choice joins this hand as an extra slot.
        // The next hand is dealt fresh at the normal size, so it lasts this hand only.
        case 'ADD_FREE_TILE': {
            const letter = String(action.payload.letter ?? '').toUpperCase();
            if (!/^[A-Z]$/.test(letter)) return state;
            // An empty slot first (one no tile in the word row will return to), else an extra slot.
            const taken = new Set(state.buildRow.filter(Boolean).map(b => b!.originalIndex));
            const slot = state.hand.findIndex((t, i) => t === null && !taken.has(i));
            const tile = gameUtils.createTile(letter);
            if (slot === -1) return { ...state, hand: [...state.hand, tile] };
            const hand = [...state.hand]; hand[slot] = tile;
            return { ...state, hand };
        }
        // Tick-Tock Croc (v7.51.0): pay the result rolled when the croc surfaced, then the outcome card.
        // Scratch-off ticket (v7.66.0): pay the banked prize. Charms were equipped just before
        // (CHOOSE_CHARM); a PowerPlay goes in the pocket (the deal only offers one when it's empty).
        case 'SCRATCH_RESULT': {
            const prize = action.payload.prize as ScratchPrize | null;
            const ticket = { icon: '🎟️', name: 'Scratch-Off Ticket' };
            const level = runLevel(gameState);
            const log = (description: string, scoreChange = 0, score = gameState.score): EventLogEntry =>
                ({ type: 'event', id: `scratch-${Date.now()}`, name: ticket.name, icon: ticket.icon, description, scoreChange, cumulativeScore: score });
            if (!prize || prize.kind === 'skull') {
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, '💀 BUSTED', 'A skull under the foil. Nothing this time; better luck on the next ticket.', 'lose'),
                    gameState: { ...gameState, log: [...gameState.log, log('Hit a skull: no prize.')] } };
            }
            if (prize.kind === 'points') {
                const pts = prizeFor(prize.amount, level);
                const score = gameState.score + pts;
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `+${pts} POINTS`, pts !== prize.amount ? `Cashed in.\n\n⬆ Level ${level} prize boost: ${prize.amount} → ${pts} points.` : 'Cashed in.', 'win'),
                    gameState: { ...gameState, score, log: [...gameState.log, log(`Banked +${pts} points.`, pts, score)] } };
            }
            if (prize.kind === 'time') {
                const time = clampTime(state.time + prize.amount, bankMax(gameState));
                const got = time - state.time;
                return { ...state, time, isPaused: true, timeGain: { seconds: got, key: Date.now() },
                    modalContent: outcome(ticket, `+${got} SECONDS`, got < prize.amount ? `Your clock was nearly full: +${got} of ${prize.amount}.` : 'Straight onto your clock.', 'win'),
                    gameState: { ...gameState, log: [...gameState.log, log(`Banked +${got} seconds.`)] } };
            }
            if (prize.kind === 'tile') {
                const info = collectorInfo(prize.id)!;
                if ((gameState.collectorTiles ?? []).length >= COLLECTOR.max) return { ...state, isPaused: true, modalContent: outcome(ticket, `${info.icon} NO ROOM`, `You already own ${COLLECTOR.max} Collector's Tiles this run.`, 'lose') };
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `${info.icon} ${info.name.toUpperCase()}`, `${info.text} ${COLLECTOR_RULE}`, 'win'),
                    gameState: { ...gameState, collectorTiles: [...(gameState.collectorTiles ?? []), { id: `col-${Date.now()}`, kind: prize.id, fresh: true }],
                        log: [...gameState.log, log(`Banked a ${info.name}.`)] } };
            }
            if (prize.kind === 'shuffle') {
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `+${prize.amount} ${prize.amount === 1 ? 'SHUFFLE' : 'SHUFFLES'}`, 'Hold the Shuffle button when your hand goes cold.', 'win'),
                    gameState: { ...gameState, shuffleCount: gameState.shuffleCount + prize.amount, log: [...gameState.log, log(`Banked +${prize.amount} ${prize.amount === 1 ? 'shuffle' : 'shuffles'}.`)] } };
            }
            if (prize.kind === 'challenge') {
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `+${prize.amount} STUCK?`, 'One more free check when your tiles look hopeless.', 'win'),
                    gameState: { ...gameState, challengeCount: gameState.challengeCount + prize.amount, log: [...gameState.log, log(`Banked +${prize.amount} Challenge.`)] } };
            }
            if (prize.kind === 'charm') {
                const charm = CHARMS_LIST.find(c => c.id === prize.id);
                const on = gameState.activeCharms.some(c => c.id === prize.id);
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `${charm?.icon ?? '🍀'} ${(charm?.name ?? 'Charm').toUpperCase()}`, on ? `It's on now: ${charm?.description ?? ''}` : 'Your charm slots were full, so it slipped away.', on ? 'win' : 'neutral'),
                    gameState: { ...gameState, log: [...gameState.log, log(on ? `Won the ${charm?.name} charm.` : 'A charm, but no slot was open.')] } };
            }
            const pp = ppById(prize.id);
            if (pp && gameState.availablePowerPlays.length < pocketSize(gameState)) {
                return { ...state, isPaused: true,
                    modalContent: outcome(ticket, `${pp.icon} ${pp.name.toUpperCase()}`, `It's in your pocket: tap the green ▶ USE button above your tiles when you want it.\n\n${pp.description}`, 'win'),
                    gameState: { ...gameState, availablePowerPlays: [pp], log: [...gameState.log, log(`Won the ${pp.name} PowerPlay.`)] } };
            }
            const pts = prizeFor(SCRATCH.prizes.points[1], level);
            return { ...state, isPaused: true,
                modalContent: outcome(ticket, `+${pts} POINTS`, 'Your PowerPlay pocket was full, so the ticket paid points instead.', 'win'),
                gameState: { ...gameState, score: gameState.score + pts, log: [...gameState.log, log(`Banked +${pts} points.`, pts, gameState.score + pts)] } };
        }
        case 'SMASH_PIGGY': {
            // 🐷 Hamm's Piggy Bank (v7.73.0): smash him and collect. He's gone for the rest of the run.
            const paid = smashPiggy(gameState);
            if (!paid) return state;
            return { ...state, isPaused: true, gameState: paid.gameState,
                modalContent: outcome({ icon: '🐷', name: "Hamm's Piggy Bank" }, `🔨 SMASH! +${paid.points.toLocaleString()}`, `Hamm's savings are yours: +${paid.points.toLocaleString()} points. He's in pieces now, so he's gone for the rest of the run.`, 'win') };
        }
        case 'CTU_RESCUE': {
            // CTU Safe House (v7.67): once a level, the clock dropping under the line pays charm time.
            const level = runLevel(gameState);
            if (!gameState.activeCharms.some(c => c.id === 'ctuSafeHouse') || gameState.roundType === 'golden'
                || state.time <= 0 || state.time >= TIME_BONUS.ctuSafeHouseBelow || gameState.ctuLevel === level) return state;
            const gained = bonusTime(TIME_BONUS.ctuSafeHouse, state.time, level);
            const time = clampTime(state.time + gained, bankMax(gameState));
            const entry: EventLogEntry = { type: 'event', id: `ctu-${Date.now()}`, name: 'CTU Safe House', icon: '🏠', description: `CTU pulled you out with ${state.time}s left: +${time - state.time}s.`, scoreChange: 0, cumulativeScore: gameState.score };
            return {
                ...state, time,
                timeGain: { seconds: time - state.time, key: Date.now() },
                gameState: { ...gameState, ctuLevel: level, log: [...gameState.log, entry] },
            };
        }
        case 'CROC_RESULT': {
            // v8.24.0: the card shows the result itself, so this only pays (once) and the card then closes.
            // The seconds are always the full TIME_BONUS.tickTockCroc (the owner's call), capped only by the clock.
            if (state.modalContent?.type !== 'croc' || state.modalContent.data?.paid) return state;
            const data = state.modalContent.data ?? {};
            const picked = Number(action.payload?.picked ?? data.saved?.picked ?? 0);
            const board = crocBoardFor(data.board, !!data.win, picked);
            const win = board[picked] === 'clock';
            const charm = { icon: '🐊', name: 'Tick-Tock Croc' };
            const modalContent = { ...state.modalContent, data: { ...data, paid: true } };
            if (win) {
                const time = clampTime(state.time + TIME_BONUS.tickTockCroc, bankMax(gameState));
                const entry: EventLogEntry = { type: 'event', id: `croc-${Date.now()}`, name: charm.name, icon: charm.icon, description: `The croc coughed up +${time - state.time}s.`, scoreChange: 0, cumulativeScore: gameState.score };
                return {
                    ...state, time, modalContent,
                    timeGain: { seconds: time - state.time, key: Date.now() },
                    gameState: { ...gameState, log: [...gameState.log, entry] },
                };
            }
            const score = Math.max(0, gameState.score - TIME_BONUS.crocLoss);
            const entry: EventLogEntry = { type: 'event', id: `croc-${Date.now()}`, name: charm.name, icon: charm.icon, description: `The croc bit ${gameState.score - score} points.`, scoreChange: score - gameState.score, cumulativeScore: score };
            return { ...state, modalContent, gameState: { ...gameState, score, log: [...gameState.log, entry] } };
        }
        // 🔡 Countdown (v8.7.0): the called letters become the whole hand; the old tiles go back in the bag.
        case 'REPLACE_HAND': {
            const letters: string[] = action.payload.letters;
            const old = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => !!t && t.letter !== '?').map(t => t.letter);
            const hand: (Tile | null)[] = Array(RACK_SIZE).fill(null);
            letters.slice(0, RACK_SIZE).forEach((l, i) => { hand[i] = gameUtils.createTile(l); });
            return { ...state, hand, buildRow: Array(BUILD_ROW_SIZE).fill(null), tileBag: gameUtils.shuffleArray([...state.tileBag, ...old]) };
        }
        // 💰 Pawn Stars (v8.7.0): sold tiles leave the hand until the next one is dealt.
        case 'SELL_TILES': {
            const ids: string[] = action.payload.ids;
            return {
                ...state,
                hand: state.hand.map(t => (t && ids.includes(t.id) ? null : t)),
                buildRow: state.buildRow.map(item => (item && ids.includes(item.tile.id) ? null : item)),
            };
        }
        case 'DRAFT_TILES': {
            const letters: string[] = action.payload.letters;
            const slots = state.hand.map((t, i) => ({ t, i })).filter((x): x is { t: Tile; i: number } => x.t !== null)
                .sort((a, b) => (a.t.tempPoints ?? a.t.points) - (b.t.tempPoints ?? b.t.points)).slice(0, letters.length);
            const hand = [...state.hand];
            slots.forEach((x, k) => { hand[x.i] = gameUtils.createTile(letters[k]); });
            return { ...state, hand };
        }
        // Neuralyzer (v7.35 rework: it used to wipe every charm, and nobody picked it): the next
        // valid word brings a charm offer, the way the CAKE power word does.
        case 'NEURALYZE': {
            const { powerPlay } = action.payload;
            const entry: EventLogEntry = { type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: 'A charm offer comes with the next valid word.', scoreChange: 0, cumulativeScore: gameState.score };
            return {
                ...state,
                gameState: {
                    ...gameState, log: [...gameState.log, entry],
                    wordMilestoneProgress: { ...gameState.wordMilestoneProgress, count: gameState.wordMilestoneProgress.nextUnlock - 1 },
                    neuralyzerOffer: true,
                    lastPowerPlayResult: { message: '🕶️ *flash* Your next valid word brings a charm offer.', scoreChange: 0 },
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 },
                },
            };
        }
        case 'RESUME_COUNTDOWN_TICK': {
            const left = (state.resumeCountdown ?? 0) - 1;
            // When it ends the clock starts again, unless a restored pop-up is still open.
            return left > 0 ? { ...state, resumeCountdown: left } : { ...state, resumeCountdown: 0, isPaused: state.modalContent !== null };
        }
        // A charm paying points outside a word (Double Dare), logged like other events.
        case 'CHARM_PAYOUT': {
            const charm = CHARMS_LIST.find(c => c.id === action.payload.id);
            const score = gameState.score + action.payload.points;
            const entry: EventLogEntry = { type: 'event', id: `charm-${action.payload.id}-${Date.now()}`, name: charm?.name ?? action.payload.id, icon: charm?.icon, description: action.payload.description, scoreChange: action.payload.points, cumulativeScore: score };
            return { ...state, gameState: { ...gameState, score, log: [...gameState.log, entry] } };
        }
        case 'RESTORE_LAST_TURN': {
            if (state.lastTurnState) {
                // A bet the undone word settled (Daily Double, The Price Is Right) stays settled: its
                // result is kept and it isn't armed again for another try.
                const settledBets = ['dailyDouble', 'priceIsRight', 'psychicFriends'].filter(id => state.lastTurnState!.gameState.activePowerPlays[id] && !state.gameState.activePowerPlays[id]);
                const betEntries = state.gameState.log.slice(state.lastTurnState.gameState.log.length)
                    .filter(e => e.type === 'event' && settledBets.some(id => e.id.startsWith(`pp-${id}-`))) as EventLogEntry[];
                const betChange = betEntries.reduce((sum, e) => sum + (e.scoreChange ?? 0), 0);
                // Coin flips the undone word rolled (v7.36.6) stay used too: the word and its score are
                // rewound, but the flip isn't armed again, or an undo would be a free reroll of a loss.
                // Scrooge's Money Bin too: its Credits are paid outside the run, so re-arming it paid twice.
                const settledFlips = ['heisenberg', 'doubleOrNothing', 'blueShellSurprise', 'spaceInvader', 'scroogeSwipe'].filter(id => state.lastTurnState!.gameState.activePowerPlays[id] && !state.gameState.activePowerPlays[id]);
                const restoredActive = { ...state.lastTurnState.gameState.activePowerPlays };
                [...settledBets, ...settledFlips].forEach(id => delete restoredActive[id]);
                const restoredScore = Math.max(0, state.lastTurnState.gameState.score + betChange);
                const scoreChange = restoredScore - state.gameState.score;
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-sliders-${Date.now()}`, name: 'Sliders',
                    description: `Reverted to the state of the previous turn.${betEntries.length ? ' The bet it settled stays settled.' : ''}${settledFlips.length ? ' The gamble it used stays used.' : ''}`, icon: '📼',
                    scoreChange: scoreChange, cumulativeScore: restoredScore
                };

                // Reconstruct the hand by returning tiles from the saved buildRow to the saved hand.
                let restoredHand = [...state.lastTurnState.hand];
                state.lastTurnState.buildRow.forEach(item => {
                    if (item) {
                        // Place tile back in its original slot.
                        restoredHand[item.originalIndex] = item.tile;
                    }
                });
                
                const restoredGameState = {
                    ...state.lastTurnState.gameState,
                    score: restoredScore,
                    activePowerPlays: restoredActive,
                    activeBuffs: state.lastTurnState.gameState.activeBuffs.filter(b => !settledBets.includes(b.id) && !settledFlips.includes(b.id)),
                    log: [...state.lastTurnState.gameState.log, ...betEntries, newLogEntry],
                    availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== 'sliders'),
                    powerPlayUses: { ...state.gameState.powerPlayUses, sliders: 1 },
                    // v7.96.6 (the owner's report: an endless loop): the undo rewinds the word, score, clock and
                    // tiles, but not what the player picked up after it. Before, it brought back the meters as they
                    // were, so replaying the word re-earned the same offers, and Sliders (not yet marked as taken)
                    // could be offered again. Sliders stays spent, the meters stay where they are, and a charm taken
                    // after the word stays equipped.
                    oncePerRunTaken: [...new Set([...(state.gameState.oncePerRunTaken ?? []), 'sliders'])],
                    powerPlayProgress: state.gameState.powerPlayProgress,
                    wordMilestoneProgress: state.gameState.wordMilestoneProgress,
                    powerPlayCooldowns: state.gameState.powerPlayCooldowns,
                    charmCooldowns: state.gameState.charmCooldowns,
                    activeCharms: state.gameState.activeCharms,
                    charmUpgrades: state.gameState.charmUpgrades,
                    sessionOfferCounts: state.gameState.sessionOfferCounts,
                };

                return {
                    ...state,
                    // Restore state from last turn
                    time: state.lastTurnState.time,
                    tileBag: state.lastTurnState.tileBag,
                    hand: restoredHand,
                    buildRow: Array(BUILD_ROW_SIZE).fill(null), // Clear build row for the new-old turn
                    gameState: restoredGameState,

                    // Clear modal and resume game
                    modalContent: null,
                    isPaused: false,
                    lastTurnState: null, // Sliders is one-time use, so we clear the state
                };
            }
            return state;
        }

        // Hold Slot (v7.43): park one tile; it stays out of new hands and shuffles until tapped back.
        case 'HOLD_STASH': {
            const { tile, fromIndex } = action.payload;
            if (!state.gameState.activeCharms.some(c => c.id === HOLD_SLOT.charmId)) return state;
            if (state.gameState.holdTile || state.hand[fromIndex]?.id !== tile.id) return state;
            const newHand = [...state.hand];
            newHand[fromIndex] = null;
            return { ...state, hand: newHand, gameState: { ...state.gameState, holdTile: tile } };
        }
        case 'HOLD_RETURN': {
            const held = state.gameState.holdTile;
            const slot = state.hand.indexOf(null);
            if (!held || slot === -1) return state;
            const newHand = [...state.hand];
            newHand[slot] = held;
            return { ...state, hand: newHand, gameState: { ...state.gameState, holdTile: null } };
        }

        case 'MOVE_TILE_TO_BUILD': {
            const newHand = [...state.hand];
            newHand[action.payload.fromIndex] = null;
            const newBuildRow = [...state.buildRow];
            const emptyBuildIndex = newBuildRow.findIndex(s => s === null);
            if (emptyBuildIndex !== -1) {
                newBuildRow[emptyBuildIndex] = { tile: action.payload.tile, originalIndex: action.payload.fromIndex };
            }
            return { ...state, hand: newHand, buildRow: newBuildRow };
        }
        
        case 'RETURN_TILE_TO_HAND': {
            const item = state.buildRow[action.payload.fromBuildIndex];
            if (!item) return state;

            const newHand = [...state.hand];
            // Put the tile back into its original slot if possible.
            if (newHand[item.originalIndex] === null) {
              newHand[item.originalIndex] = item.tile;
            } else {
              // Otherwise, find any empty slot.
              const emptyIndex = newHand.findIndex(t => t === null);
              if (emptyIndex !== -1) newHand[emptyIndex] = item.tile;
            }
            const newBuildRow = [...state.buildRow];
            newBuildRow[action.payload.fromBuildIndex] = null;
            return { ...state, hand: newHand, buildRow: newBuildRow };
        }

        case 'HANDLE_SUBMIT_SUCCESS': {
            const { hand, tileBag, modalQueue } = action.payload;
            const [firstModal = null, ...restOfQueue] = levelUpFirst(modalQueue || []);
            // Entering or leaving a Golden Round swaps between the bank and the Golden clock.
            const { time, gs: newGameState } = settleTimeBank(state.time, action.payload.gameState);
            
            let finalState = {
                ...state,
                awaitingNextRound: true,
                time,
                gameState: newGameState,
                hand,
                tileBag,
                buildRow: Array(BUILD_ROW_SIZE).fill(null),
                isPaused: firstModal !== null,
                modalContent: firstModal,
                modalQueue: restOfQueue,
                highlightedTileIds: { first: null, rest: [] }, // Reset highlights on success
                longWordBonusNotified: false,
            };

            return finalState;
        }
        
        case 'ADD_STRIKE': {
          // Happy Little Accidents: the first invalid word each level costs time instead of a strike.
          const accidentLevel = runLevel(gameState);
          if (action.payload?.source === 'invalid_word' && gameState.activeCharms.some(c => c.id === 'happyLittleAccidents')
              && gameState.happyAccidentLevel !== accidentLevel && !gameState.activePowerPlays.strikeShield && !gameState.activePowerPlays.plotArmor) {
              const time = clampTime(state.time - CHARM_BONUS.happyAccidentSeconds, bankMax(gameState));
              return {
                  ...state, time,
                  timeGain: { seconds: time - state.time, key: Date.now() },
                  gameState: { ...gameState, happyAccidentLevel: accidentLevel, lastPowerPlayResult: { message: `🎨 A happy little accident: no strike${CHARM_BONUS.happyAccidentSeconds > 0 ? `, -${CHARM_BONUS.happyAccidentSeconds}s` : ', no time lost'}.`, scoreChange: 0 } },
              };
          }
          let { strikes, activePowerPlays, activeBuffs, score, powerPlayProgress, consecutiveSuccesses, flawlessScore, activeCharms, powerSurgeProgress, lastPowerPlayResult, duckHuntComboState, consecutiveValidWords, perfectChainProgress } = gameState;
          let actuallyGotAStrike = false;
          let strikeBlockedByShield = false;
          let revivedByLifeFindsAWay = false;
          
          // v7.65.0: copy before deleting (this used to edit the previous state's object in place).
          activePowerPlays = { ...activePowerPlays };
          if(activePowerPlays.strikeShield) {
            const shieldBuff = activeBuffs.find(b => b.id === 'strikeShield');
            delete activePowerPlays.strikeShield;
            activeBuffs = activeBuffs.filter(b => b.id !== 'strikeShield');
            lastPowerPlayResult = { message: `${shieldBuff?.icon ?? '🛡️'} ${shieldBuff?.name ?? 'Hylian Shield'} absorbed the hit!`, scoreChange: 0 };
            strikeBlockedByShield = true;
          } else if(activePowerPlays.plotArmor) {
              delete activePowerPlays.plotArmor;
              activeBuffs = activeBuffs.filter(b => b.id !== 'plotArmor');
              score = Math.max(0, score - 150);
              lastPowerPlayResult = { message: "💸 Plot Armor was consumed, saving you from a strike for 150 points.", scoreChange: -150 };
          } else {
            strikes++;
            // v7.108.4: say so when a strike wipes Insert Coin's progress (it used to reset silently).
            const coin = insertCoinStatus(gameState);
            if (activeCharms.some(c => c.id === 'strikeBank') && !coin.maxed && coin.have > 0) {
                lastPowerPlayResult = { message: `🪙 Insert Coin: the strike reset your count (${coin.have.toLocaleString()}/${coin.goal.toLocaleString()}). Back to 0.`, scoreChange: 0 };
            }
            flawlessScore = 0; // Reset flawless score on strike
            actuallyGotAStrike = true;
            if (activePowerPlays.lifeFindsAWay && strikes >= maxStrikesFor(gameState)) {
                strikes = maxStrikesFor(gameState) - 1;
                delete activePowerPlays.lifeFindsAWay;
                activeBuffs = activeBuffs.filter(b => b.id !== 'lifeFindsAWay');
                lastPowerPlayResult = { message: "🦖 Life finds a way! You survive with +20 seconds.", scoreChange: 0 };
                revivedByLifeFindsAWay = true;
            }
            if (powerSurgeProgress > 0) {
              powerSurgeProgress = 0;
            }
          }
          
          if (actuallyGotAStrike && activePowerPlays.tamagotchi) {
              activePowerPlays = { ...activePowerPlays };
              delete activePowerPlays.tamagotchi;
              activeBuffs = activeBuffs.filter(b => b.id !== 'tamagotchi');
              lastPowerPlayResult = { message: '🥚 The strike scared your Tamagotchi away. Its pot is gone.', scoreChange: 0 };
          }
          // Jenga! (v7.62.0): a strike or an invalid word topples the tower; the pot is lost.
          if ((actuallyGotAStrike || action.payload?.source === 'invalid_word') && activePowerPlays.jenga) {
              const blocks = (activePowerPlays.jenga as { blocks: number }).blocks ?? 0;
              activePowerPlays = { ...activePowerPlays };
              delete activePowerPlays.jenga;
              activeBuffs = activeBuffs.filter(b => b.id !== 'jenga');
              lastPowerPlayResult = { message: `🧱 TOPPLED! The ${blocks}-block tower fell and its pot is gone.`, scoreChange: 0 };
          }
          if (activePowerPlays.sonicSpeed) {
              delete activePowerPlays.sonicSpeed;
              activeBuffs = activeBuffs.filter(b => b.id !== 'sonicSpeed');
              lastPowerPlayResult = { message: "💨 Sonic Speed challenge failed!", scoreChange: 0 };
          }

          const newPowerPlayProgress = { ...powerPlayProgress, streak: 0, targetDigit: null };
          consecutiveSuccesses = 0; // Reset streaks on any strike
          consecutiveValidWords = 0; // Reset Golden Round streak
          perfectChainProgress = 0;
          duckHuntComboState = { streakLetters: null, streakCount: 0 }; // Reset Duck Hunt Combo streak

          let newTime = state.time;
          let newHand = [...state.hand];
          let newTileBag = state.tileBag;
          // Chubbs' Pep Talk / Turn Back Time waiting for a strike (v7.67.7): this one gets erased.
          const eraserId = actuallyGotAStrike && !revivedByLifeFindsAWay
              ? (['chubbsPepTalk', 'rewind'] as const).find(id => activePowerPlays[id]) : undefined;
          if (eraserId) {
              const eraser = POWER_PLAYS_LIST.find(p => p.id === eraserId)!;
              strikes = Math.max(0, strikes - 1);
              activePowerPlays = { ...activePowerPlays };
              delete activePowerPlays[eraserId];
              activeBuffs = activeBuffs.filter(b => b.id !== eraserId);
              const secs = eraserId === 'rewind' ? powerPlaySeconds(TIME_BONUS.rescue) : 0;
              newTime = clampTime(newTime + secs, bankMax(gameState));
              lastPowerPlayResult = { message: `${eraser.icon} ${eraser.name} erased that strike${secs ? ` and added ${secs} seconds` : ''}!`, scoreChange: 0 };
          }
          
          const survivorWords = gameState.survivorWords; // unused since v7.35 (Survivor pays per strike carried)
          let tempGameState = { ...gameState, strikes, activePowerPlays, activeBuffs, score, consecutiveSuccesses, flawlessScore, powerPlayProgress: newPowerPlayProgress, activeCharms, powerSurgeProgress, lastPowerPlayResult, duckHuntComboState, consecutiveValidWords, perfectChainProgress, mixtapeChain: null, survivorWords, speedStreak: 0 };
          
          if ((actuallyGotAStrike || strikeBlockedByShield) && action.payload?.source === 'invalid_word') {
              // An invalid word costs time from the bank (not with the I'm Always Here charm).
              if (!activeCharms.some(c => c.id === 'imAlwaysHere')) newTime = clampTime(newTime - GAMEPLAY.timeBank.invalidPenalty, bankMax(gameState));
              
              // Add a new tile while the hand is below the standard size; otherwise swap one.
              const hasSpace = newHand.filter(t => t !== null).length < HAND_SIZE;
              if (hasSpace) {
                  const { newTiles, remainingBag } = gameUtils.drawTiles(1, newTileBag);
                  if (newTiles.length > 0) {
                      const emptySlotIndex = newHand.indexOf(null);
                      if (emptySlotIndex !== -1) {
                          newHand[emptySlotIndex] = newTiles[0];
                          newTileBag = remainingBag;
                      }
                  }
              } else { // No space, replace a random tile.
                  const handTiles = newHand.filter((t): t is Tile => t !== null);
                  if (handTiles.length > 0) {
                      const tileToReplaceIndex = Math.floor(Math.random() * handTiles.length);
                      const tileToReplace = handTiles[tileToReplaceIndex];
                      const originalHandIndex = newHand.findIndex(t => t?.id === tileToReplace.id);

                      const { newTiles, remainingBag } = gameUtils.drawTiles(1, [...newTileBag, tileToReplace.letter]);

                      if (newTiles.length > 0 && originalHandIndex !== -1) {
                          newHand[originalHandIndex] = newTiles[0];
                          newTileBag = remainingBag;
                      }
                  }
              }
              // Enforce duplicate rule after adding tile on strike
              const dupeCheckResult = gameUtils.handleDuplicateLetters(newHand, newTileBag);
              newHand = dupeCheckResult.newHand;
              newTileBag = dupeCheckResult.newBag;
          }
          if (revivedByLifeFindsAWay) newTime = clampTime(newTime + 20, bankMax(gameState));
          // Wile E. Coyote: a strike that doesn't end the run pays points and a little time.
          let wileCut: CharmTimeCut | undefined;
          if (actuallyGotAStrike && activeCharms.some(c => c.id === 'wileECoyote') && strikes < maxStrikesFor(tempGameState)) {
              tempGameState.score += CHARM_BONUS.wileECoyote;
              const acme = bonusTime(TIME_BONUS.wileECoyote, newTime, runLevel(gameState));
              newTime = clampTime(newTime + acme, bankMax(gameState));
              if (acme < TIME_BONUS.wileECoyote) wileCut = { full: TIME_BONUS.wileECoyote, paid: acme, percent: charmTimeAt(TIME_BONUS.wileECoyote, runLevel(gameState)).percent, halved: acme < charmTimeAt(TIME_BONUS.wileECoyote, runLevel(gameState)).paid };
              // v7.72.4: logged, so the event log and the Gear menu show what it paid.
              tempGameState.log = [...(tempGameState.log ?? gameState.log), { type: 'event', id: `wile-${Date.now()}`, name: 'Wile E. Coyote', icon: '🧨', description: `Acme refund after a strike: +${CHARM_BONUS.wileECoyote} points, +${acme}s.`, scoreChange: CHARM_BONUS.wileECoyote, cumulativeScore: tempGameState.score }];
              tempGameState.lastPowerPlayResult = { message: `🧨 Acme refund: +${CHARM_BONUS.wileECoyote} points, +${acme}s${acme < TIME_BONUS.wileECoyote ? ` (charm time cut from ${TIME_BONUS.wileECoyote}s)` : ''}.`, scoreChange: CHARM_BONUS.wileECoyote };
          }
          
          return { 
            ...state,
            time: newTime,
            timeGain: newTime !== state.time ? { seconds: newTime - state.time, key: Date.now(), charm: wileCut } : state.timeGain,
            hand: newHand,
            tileBag: newTileBag,
            gameState: tempGameState,
          };
        }

        case 'HANDLE_SUBMIT_FAIL': {
            let tempHand = [...state.hand];
            state.buildRow.filter(i => i).forEach(item => {
                if(item!.originalIndex < tempHand.length && tempHand[item!.originalIndex] === null){
                    tempHand[item!.originalIndex] = item!.tile;
                } else {
                    const emptyIndex = tempHand.findIndex(t => t === null);
                    if(emptyIndex !== -1) tempHand[emptyIndex] = item!.tile;
                }
            });
            return { ...state, hand: tempHand, buildRow: Array(BUILD_ROW_SIZE).fill(null) };
        }

        case 'PERFORM_SHUFFLE': {
            // 🏐 Cast Away (v8.25.0): no shuffles while it's held (a correct STUCK? call still deals new tiles).
            if (!action.payload.isFromChallengeWin && gameState.activeCharms.some(c => c.id === 'castAway')) return state;
            let newGameState = { ...gameState };

            const allTilesInPlay = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => t != null);
            if (allTilesInPlay.some(tile => tile.tempPointsSource === ONE_TILE_NAME)) {
                newGameState.activeCharms = newGameState.activeCharms.filter(c => c.id !== 'oneTileToRuleThemAll');
                newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'oneTileToRuleThemAll');
            }

            let newHand = action.payload.hand;

            // Shuffles are a lifeline: fresh tiles plus a few seconds, and streaks carry on.
            // v7.98.1: a correct STUCK? call (its free shuffle) is worth more than a plain shuffle.
            const shuffleSecs = action.payload.isFromChallengeWin ? GAMEPLAY.timeBank.stuckWinSeconds : GAMEPLAY.timeBank.shuffleTimeBonus;
            const shuffleTime = clampTime(state.time + shuffleSecs, bankMax(gameState));

            return {
                ...state,
                hand: newHand,
                tileBag: action.payload.tileBag,
                buildRow: Array(BUILD_ROW_SIZE).fill(null),
                longWordBonusNotified: false,
                highlightedTileIds: { first: null, rest: [] },
                time: shuffleTime,
                timeGain: shuffleTime !== state.time ? { seconds: shuffleTime - state.time, key: Date.now() } : state.timeGain,
                gameState: { 
                  ...newGameState, 
                  shuffleCount: action.payload.isFree ? state.gameState.shuffleCount : state.gameState.shuffleCount - 1,
                  wordsThisRound: 0,
                  breakReady: newGameState.activeCharms.some(c => c.id === 'weWereOnABreak') || newGameState.breakReady,
                }
            };
        }

        case 'PERFORM_INSTANT_SHUFFLE': {
            return {
                ...state,
                hand: action.payload.hand,
                tileBag: action.payload.tileBag,
                buildRow: Array(BUILD_ROW_SIZE).fill(null),
                longWordBonusNotified: false,
            };
        }

        // ♟️ Deep Blue (v8.21.0): any word on the stage goes back, then the picked word's tiles go up in order.
        // `indexes` point into the hand as it would be after that (the stage's tiles back in their spots).
        // A use is spent here, on placing, so it can't be tapped, read, cleared and tapped again.
        // ⏯️ Click (v8.25.0): once per level, the clock stops for CHARM_BONUS.clickSeconds real seconds (the freeze SNOW uses).
        case 'CLICK_PAUSE': {
            const level = runLevel(gameState);
            if (!gameState.activeCharms.some(c => c.id === 'click') || gameState.clickLevel === level || gameState.roundType === 'golden'
                || (gameState.freezeLeft ?? 0) > 0 || state.time <= 0) return state;
            const secs = CHARM_BONUS.clickSeconds;
            const entry: EventLogEntry = { type: 'event', id: `charm-click-${Date.now()}`, name: 'Click', icon: '⏯️', description: `Paused the clock for ${secs} seconds (level ${level}).`, scoreChange: 0, cumulativeScore: gameState.score };
            return { ...state, gameState: { ...gameState, freezeLeft: secs, clickLevel: level, log: [...gameState.log, entry],
                lastPowerPlayResult: { message: `⏯️ Paused! Your clock stops for ${secs} seconds.`, scoreChange: 0 } } };
        }
        // 🥶 Demolition Man (v8.25.0): seconds go on ice now and come back with a bonus on THAW (or at 0 on their own).
        case 'DEMOLITION_FREEZE': {
            const { powerPlay } = action.payload;
            const secs = Math.min(POWER_PLAY_VALUES.demolitionMax, Math.floor(state.time) - POWER_PLAY_VALUES.demolitionKeep);
            if (secs < 1 || gameState.roundType === 'golden' || gameState.activePowerPlays.demolitionMan) return state;
            const time = state.time - secs;
            const entry: EventLogEntry = { type: 'event', id: `pp-demolitionMan-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon,
                description: `Froze ${secs} seconds. Thaw them for ${secs + Math.round(secs * POWER_PLAY_VALUES.demolitionBonus)}.`, scoreChange: 0, cumulativeScore: gameState.score };
            const buff = { ...powerPlay, description: `${secs} seconds on ice. Tap THAW to get ${secs + Math.round(secs * POWER_PLAY_VALUES.demolitionBonus)} back.` };
            return { ...state, time, timeGain: { seconds: -secs, key: Date.now() }, gameState: { ...gameState,
                activePowerPlays: { ...gameState.activePowerPlays, demolitionMan: { seconds: secs } },
                activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== powerPlay.id), buff],
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 },
                log: [...gameState.log, entry],
                lastPowerPlayResult: { message: `🥶 ${secs} seconds on ice. Tap THAW when you want them back, plus ${Math.round(POWER_PLAY_VALUES.demolitionBonus * 100)}%.`, scoreChange: 0 } } };
        }
        case 'DEMOLITION_THAW': {
            const iced = gameState.activePowerPlays.demolitionMan as { seconds: number } | undefined;
            if (!iced) return state;
            const back = iced.seconds + Math.round(iced.seconds * POWER_PLAY_VALUES.demolitionBonus);
            const time = clampTime(state.time + back, bankMax(gameState));
            const { demolitionMan: _thawed, ...rest } = gameState.activePowerPlays;
            const auto = !!action.payload?.auto;
            const entry: EventLogEntry = { type: 'event', id: `pp-demolition-thaw-${Date.now()}`, name: 'Demolition Man thawed', icon: '🥶',
                description: `${auto ? 'Your clock hit 0, so they thawed on their own' : 'Thawed'}: +${time - state.time} seconds.`, scoreChange: 0, cumulativeScore: gameState.score };
            return { ...state, time, timeGain: { seconds: time - state.time, key: Date.now() }, gameState: { ...gameState,
                activePowerPlays: rest, activeBuffs: gameState.activeBuffs.filter(b => b.id !== 'demolitionMan'), log: [...gameState.log, entry],
                lastPowerPlayResult: { message: `🥶 ${auto ? 'Thawed just in time' : 'Thawed'}! +${time - state.time} seconds.`, scoreChange: 0 } } };
        }
        case 'DEEP_BLUE_PLAY': {
            const { word, indexes, fitsBoss } = action.payload;
            if (!gameState.activeCharms.some(c => c.id === DEEP_BLUE.charmId)) return state;
            const merged = [...state.hand];
            state.buildRow.filter(i => i).forEach(item => { merged[item!.originalIndex] = item!.tile; });
            if (indexes.some(i => !merged[i])) return state;
            const newHand = [...merged];
            const newBuildRow: typeof state.buildRow = Array(BUILD_ROW_SIZE).fill(null);
            indexes.forEach((i, n) => { if (n < BUILD_ROW_SIZE) newBuildRow[n] = { tile: merged[i]!, originalIndex: i }; newHand[i] = null; });
            const left = Math.max(0, (gameState.deepBlueUses ?? DEEP_BLUE.uses) - 1);
            const words = gameState.log.filter(e => e.type === 'word' && e.status === 'valid').length;
            const used: EventLogEntry = { type: 'event', id: `deep-blue-${Date.now()}`, name: 'Deep Blue', icon: '♟️',
                description: `Deep Blue found ${word} (${word.length} letters)${fitsBoss ? '' : ', the longest word, since none followed the boss rule'}. ${left > 0 ? `${left} use${left === 1 ? '' : 's'} left.` : 'That was its last move.'}`,
                scoreChange: 0, cumulativeScore: gameState.score };
            let gs: GameState = { ...gameState, deepBlueUses: left, deepBlueSince: words, log: [...gameState.log, used] };
            let modalContent = state.modalContent;
            if (left === 0) {
                const id = DEEP_BLUE.charmId;
                gs = { ...gs, activeCharms: gs.activeCharms.filter(c => c.id !== id), activeBuffs: gs.activeBuffs.filter(b => b.id !== id),
                    shatteredCharms: [...new Set([...(gs.shatteredCharms ?? []), id])],
                    log: [...gs.log, { type: 'event', id: `deep-blue-off-${Date.now()}`, name: 'Charm broke', icon: '♟️',
                        description: `Deep Blue made its ${DEEP_BLUE.uses}th move and shut down for the rest of the run.`, scoreChange: 0, cumulativeScore: gs.score } as EventLogEntry] };
                modalContent = outcome({ icon: '♟️', name: 'Deep Blue' }, '♟️ DEEP BLUE SHUT DOWN',
                    `That was its last move: ${word} is on the stage, so tap SUBMIT to play it. Deep Blue is gone for the rest of the run, and its charm slot is free for the next charm offer.`, 'neutral');
            }
            return { ...state, hand: newHand, buildRow: newBuildRow, longWordBonusNotified: false, highlightedTileIds: { first: null, rest: [] },
                gameState: gs, modalContent, isPaused: modalContent ? true : state.isPaused };
        }

        case 'CHALLENGE_FAILED': {
            const { tilesToMove } = action.payload;
            const newHand = [...state.hand];
            const newBuildRow = Array(BUILD_ROW_SIZE).fill(null);

            tilesToMove.forEach((item, index) => {
                newHand[item.originalIndex] = null;
                if (index < newBuildRow.length) {
                    newBuildRow[index] = item;
                }
            });
            
            return {
                ...state,
                hand: newHand,
                buildRow: newBuildRow,
                gameState: {
                    ...state.gameState,
                    challengeActive: true,
                    powerSurgeProgress: 0,
                    consecutiveSuccesses: 0,
                    consecutiveValidWords: 0,
                    perfectChainProgress: 0,
                }
            };
        }
        
        case 'HANDLE_CLEAR': {
            let newHand = [...state.hand];
            state.buildRow.filter(i => i).forEach(item => { newHand[item!.originalIndex] = item!.tile; });
            return { ...state, hand: newHand, buildRow: Array(BUILD_ROW_SIZE).fill(null), longWordBonusNotified: false, highlightedTileIds: { first: null, rest: [] } };
        }
        
        case 'SET_MODAL_CONTENT': return { ...state, modalContent: action.payload, isPaused: action.payload !== null };
        
        case 'SHOW_SAVE_MODAL':
            return {
                ...state,
                isPaused: true,
                modalContent: {
                    type: 'save-confirmation',
                    title: '💾 Save Your Spot?',
                }
            };

        case 'CLOSE_MODAL': {
            // After closing a modal, check if there's another one in the queue.
            if (state.modalQueue.length > 0) {
                const [nextModal, ...rest] = state.modalQueue;
                return {
                    ...state,
                    modalContent: nextModal,
                    modalQueue: rest,
                    isPaused: true,
                    // Keep other modal-related states clean
                    gameState: {...state.gameState, powerPlayToActivate: null, charmToActivate: null, powerPlayOffer: []},
                    tilesToSwap: [],
                    tileToTransform: null,
                    tileForSelection: null,
                };
            }
            
            return { ...state, modalContent: null, isPaused: false, gameState: {...state.gameState, powerPlayToActivate: null, charmToActivate: null, powerPlayOffer: []}, tilesToSwap: [], tileToTransform: null, tileForSelection: null };
        }
        
        case 'RESTART_ROUND_GROUNDHOG': {
            // Return tiles in build row to hand.
            let newHand = [...state.hand];
            state.buildRow.filter(i => i).forEach(item => {
                if(item && newHand[item.originalIndex] === null){
                    newHand[item.originalIndex] = item.tile;
                } else if (item) {
                    const emptyIndex = newHand.findIndex(t => t === null);
                    if(emptyIndex !== -1) newHand[emptyIndex] = item.tile;
                }
            });
            
            return {
                ...state,
                modalContent: null,
                isPaused: false,
                hand: newHand,
                buildRow: Array(BUILD_ROW_SIZE).fill(null),
                // Same tiles, fresh clock (the start-of-run bank; ignores old saved milestone timers).
                time: GAMEPLAY.timeBank.start,
                challengeWordData: null, // Clear challenge state
                gameState: {
                    ...state.gameState,
                    challengeActive: false, // Reset challenge lock
                    wordsThisRound: 0, // Reset round-specific counters
                }
            };
        }

        case 'RESET_ROUND': {
            // A new hand without a word played (e.g. a lost Strike Challenge, Golden Round start/end).
            // The time bank carries over; one-shot time bonuses wait for the next word.
            const { hand, tileBag } = action.payload;
            const { time, gs: newGameState } = settleTimeBank(state.time, state.gameState);

            return {
                ...state,
                awaitingNextRound: false,
                hand,
                tileBag,
                buildRow: Array(BUILD_ROW_SIZE).fill(null),
                time,
                gameState: { ...newGameState, wordsThisRound: 0 }
            };
        }

        case 'START_NEXT_ROUND': {
            // Time bank: keep the clock and add what the last word earned, plus charm/PowerPlay bonuses below.
            const settled = settleTimeBank(state.time, { ...state.gameState, activePowerPlays: { ...state.gameState.activePowerPlays } });
            let newGameState = settled.gs;
            const wordTime = newGameState.pendingTimeBonus ?? 0;
            const taxedWordTime = taxWordTime(wordTime, settled.time, wordTaxAboveFor(newGameState));
            let timerDuration = settled.time + taxedWordTime;
            newGameState.pendingTimeBonus = 0;
    
            // v7.100.1: a Captain Planet / Rescue Rangers tile that wasn't in the word loses its boost now; say so.
            const woreOff = state.hand.filter((t): t is Tile => !!t && !!t.tempPointsSource && KEPT_BOOSTS.has(t.tempPointsSource));
            if (woreOff.length) {
                const t = woreOff[0];
                newGameState = { ...newGameState,
                    log: [...newGameState.log, { type: 'event', id: `boost-off-${Date.now()}`, name: `${t.tempPointsSource} wore off`, icon: t.tempPointsSource === 'Captain Planet' ? '🌎' : '🐿️',
                        description: `Your ${t.tempPoints}-point ${t.letter} wasn't in your word, so it's back to ${t.points} ${t.points === 1 ? 'point' : 'points'}.`, scoreChange: 0, cumulativeScore: newGameState.score } as EventLogEntry],
                    lastPowerPlayResult: { message: `${t.tempPointsSource} wore off: your ${t.letter} wasn't in that word, so it's back to ${t.points} ${t.points === 1 ? 'point' : 'points'}.`, scoreChange: 0 } };
            }
            // Clean up temporary effects from previous round
            let hand = [...state.hand].map(tile => {
                if (!tile) return null;
                
                // isLocked, isDuplicate and tempPoints are single-turn effects.
                // isSuper should persist until the tile is used.
                const { isLocked, isDuplicate, tempPoints, tempPointsSource, ...restOfTile } = tile;
                
                // Only create a new object if a property was actually removed to be more efficient.
                if (isLocked || isDuplicate || tempPoints !== undefined) {
                    // 'restOfTile' now contains the tile object without the temporary properties.
                    // It will still contain 'isSuper' if it was present.
                    return restOfTile as Tile;
                }
                
                return tile;
            });
            let tileBag = state.tileBag;

            // Rescue Drop return logic
            if (newGameState.activePowerPlays.rescueDrop) {
                const rescuedTile = newGameState.activePowerPlays.rescueDrop.tile;
                const returnedTile = { ...rescuedTile, tempPoints: 20, tempPointsSource: 'Rescue Rangers' };
                const emptySlotIndex = hand.indexOf(null);
                if (emptySlotIndex !== -1) {
                    hand[emptySlotIndex] = returnedTile;
                } else {
                    // Safeguard if hand is full: replace a random tile.
                    const randomIndex = Math.floor(Math.random() * hand.length);
                    const tileToReturn = hand[randomIndex];
                    if (tileToReturn) {
                        tileBag = [...tileBag, tileToReturn.letter];
                    }
                    hand[randomIndex] = returnedTile;
                }
                
                delete newGameState.activePowerPlays.rescueDrop;
                newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'rescueDrop');
            }


            // Bonus seconds are collected here and added once at the end. Charm and power word time
            // go through the bonus-time rules (shrunk by level, halved above the overflow line);
            // PowerPlay time pays in full (v7.40.1/v7.40.2). The time pop-up says when charm time was cut.
            let charmSeconds = 0;
            let bonusSeconds = 0; // power words
            let ppSeconds = 0;
            if(newGameState.glitchActive) {
                charmSeconds += TIME_BONUS.glitchInTheCode;
                newGameState.glitchActive = false;
            }
            
            if(newGameState.multiverseTimeBonus > 0) {
                charmSeconds += newGameState.multiverseTimeBonus;
                newGameState.multiverseTimeBonus = 0; // Consume the bonus
            }
            if ((newGameState.powerWordTimeBonus ?? 0) > 0) {
                bonusSeconds += newGameState.powerWordTimeBonus!;
                newGameState.powerWordTimeBonus = 0;
            }
            if ((newGameState.ppTimeBonus ?? 0) > 0) {
                ppSeconds += powerPlaySeconds(newGameState.ppTimeBonus!);
                newGameState.ppTimeBonus = 0;
            }

            if (newGameState.ludicrousTimeCost > 0) {
                timerDuration = Math.max(Math.min(timerDuration, 5), timerDuration - newGameState.ludicrousTimeCost);
                newGameState.ludicrousTimeCost = 0;
            }

            if (newGameState.activePowerPlays.gadgetHands) {
                const rounds = newGameState.activePowerPlays.gadgetHands.rounds - 1;
                if (rounds > 0) {
                    newGameState.activePowerPlays = { ...newGameState.activePowerPlays, gadgetHands: { rounds } };
                } else {
                    const { gadgetHands, ...rest } = newGameState.activePowerPlays;
                    newGameState.activePowerPlays = rest;
                    newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'gadgetHands');
                }
            }

            if(newGameState.warioTimeDebt > 0) {
                // Wario's bill (v7.52.1): say so when the seconds come off, and clear the reminder.
                const bill = newGameState.warioTimeDebt;
                timerDuration -= bill;
                newGameState.warioTimeDebt = 0;
                newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'warioWarp');
                newGameState.lastPowerPlayResult = { message: `💰 Wario's bill: you lost ${bill} seconds off your clock.`, scoreChange: 0 };
            }
    
            if (newGameState.activePowerPlays.timeTurner && newGameState.activePowerPlays.timeTurner.rounds > 0) {
                ppSeconds += powerPlaySeconds(TIME_BONUS.timeTurner);
                const newTimeTurnerState = { rounds: newGameState.activePowerPlays.timeTurner.rounds - 1 };
                if (newTimeTurnerState.rounds > 0) {
                    newGameState.activePowerPlays = { ...newGameState.activePowerPlays, timeTurner: newTimeTurnerState };
                } else {
                    delete newGameState.activePowerPlays.timeTurner;
                    newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'timeTurner');
                }
            }
            
            if (newGameState.activePowerPlays.saveByTheBell && newGameState.activePowerPlays.saveByTheBell.rounds > 0) {
                ppSeconds += powerPlaySeconds(TIME_BONUS.saveByTheBell);
                const newSaveByTheBellState = { rounds: newGameState.activePowerPlays.saveByTheBell.rounds - 1 };
                if (newSaveByTheBellState.rounds > 0) {
                    newGameState.activePowerPlays = { ...newGameState.activePowerPlays, saveByTheBell: newSaveByTheBellState };
                     const buffIndex = newGameState.activeBuffs.findIndex(b => b.id === 'saveByTheBell');
                    if (buffIndex > -1) {
                        const newBuff = {...newGameState.activeBuffs[buffIndex], description: `Adds +5 seconds for ${newSaveByTheBellState.rounds} more turn(s).` };
                        newGameState.activeBuffs[buffIndex] = newBuff;
                    }
                } else {
                    delete newGameState.activePowerPlays.saveByTheBell;
                    newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'saveByTheBell');
                }
            }

            if (newGameState.activePowerPlays.mutationProtocol) {
                const newMutationState = { rounds: newGameState.activePowerPlays.mutationProtocol.rounds - 1 };
                if (newMutationState.rounds > 0) {
                    newGameState.activePowerPlays = { ...newGameState.activePowerPlays, mutationProtocol: newMutationState };
                    const buffIndex = newGameState.activeBuffs.findIndex(b => b.id === 'mutationProtocol');
                    if (buffIndex > -1) {
                        const newBuff = {...newGameState.activeBuffs[buffIndex], description: `Guaranteed 1 Super Tile for ${newMutationState.rounds} more round(s).` };
                        newGameState.activeBuffs[buffIndex] = newBuff;
                    }
                } else {
                    delete newGameState.activePowerPlays.mutationProtocol;
                    newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'mutationProtocol');
                }
            }

            if (newGameState.activePowerPlays.treehouseOfHorror) {
                const newTreehouseState = { rounds: newGameState.activePowerPlays.treehouseOfHorror.rounds - 1 };
                if (newTreehouseState.rounds >= 0) {
                    // There are still rounds left (including this one, which is the last one if rounds is 0 now).
                    hand = hand.map(tile => tile ? { ...tile, tempPoints: Math.floor(Math.random() * 10) + 1, tempPointsSource: TREEHOUSE_NAME } : null);
                    if (newTreehouseState.rounds > 0) {
                       newGameState.activePowerPlays = { ...newGameState.activePowerPlays, treehouseOfHorror: newTreehouseState };
                    } else {
                        // This was the last round. Remove the effect for the upcoming turn.
                        delete newGameState.activePowerPlays.treehouseOfHorror;
                        newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== 'treehouseOfHorror');
                    }
                }
            }

            if (newGameState.activePowerPlays.duckHunt && !newGameState.activePowerPlays.duckHunt.ready) {
                const duckHuntState = newGameState.activePowerPlays.duckHunt;
                newGameState.activePowerPlays.duckHunt = { ...duckHuntState, ready: true };

                const buffIndex = newGameState.activeBuffs.findIndex(b => b.id === 'duckHunt');
                if (buffIndex > -1) {
                    const newBuff = { ...newGameState.activeBuffs[buffIndex], description: `🦆 Use a '${duckHuntState.letter}' this round for +50 pts!` };
                    newGameState.activeBuffs[buffIndex] = newBuff;
                }
            }
    
            if (newGameState.activePowerPlays.sonicSpeed) {
                if (newGameState.activePowerPlays.sonicSpeed.count === 2) timerDuration = Math.min(timerDuration, 8);
                else if (newGameState.activePowerPlays.sonicSpeed.count === 1) timerDuration = Math.min(timerDuration, 7);
            }
            
            // Gem Tiles (v7.42): the gem a long word earned lands on a plain tile of this hand.
            if ((newGameState.pendingGem ?? 0) > 0 && newGameState.roundType !== 'golden') {
                const plain = hand.filter((t): t is Tile => !!t && !t.isCombo && !t.isSuper && !(t.multiplier && t.multiplier > 1) && t.id !== newGameState.goldenTileId);
                if (plain.length > 0) {
                    const pick = [...plain].sort((a, b) => a.id.localeCompare(b.id))[Math.floor(gameUtils.dailyRank(newGameState.runSeed, newGameState.log.length, 'gem') * plain.length)];
                    const multiplier = newGameState.pendingGem!;
                    hand = hand.map(t => (t && t.id === pick.id ? { ...t, multiplier, isGem: true } : t));
                    newGameState.lastPowerPlayResult = { message: `💎 Gem tile! Your ${pick.letter} is a x${multiplier} word tile.`, scoreChange: 0 };
                    newGameState.pendingGem = 0;
                }
            }

            // 🃏 JOKER (v8.9.0): the wild tile lands on a plain tile of this hand as a "?" (pick its letter on tap).
            if (newGameState.pendingWild && newGameState.roundType !== 'golden') {
                const plain = hand.filter((t): t is Tile => !!t && !t.isCombo && !t.isSuper && !t.isGem && !t.collector && !t.wild && !(t.multiplier && t.multiplier > 1) && t.id !== newGameState.goldenTileId && t.letter.length === 1);
                if (plain.length > 0) {
                    const pick = [...plain].sort((a, b) => a.id.localeCompare(b.id))[Math.floor(gameUtils.dailyRank(newGameState.runSeed, newGameState.log.length, 'wild') * plain.length)];
                    hand = hand.map(t => (t && t.id === pick.id ? { ...t, letter: '?', points: 0, wild: true } : t));
                    tileBag = [...tileBag, pick.letter];
                    newGameState.lastPowerPlayResult = { message: '🃏 Wild tile! Tap the ? tile to make it any letter. It only lasts this hand.', scoreChange: 0 };
                    newGameState.pendingWild = false;
                }
            }

            // 💿 Collector's Tiles (v7.96.0): each owned tile that isn't already in play lands on a plain
            // tile of this hand: a fresh purchase always, after that `returnChance` of the time.
            if ((newGameState.collectorTiles ?? []).length > 0 && newGameState.roundType !== 'golden') {
                const landed = landCollectors(hand, state.buildRow, newGameState);
                hand = landed.hand;
                newGameState.collectorTiles = landed.owned;
                if (landed.messages.length) newGameState.lastPowerPlayResult = { message: landed.messages.join(' '), scoreChange: 0 };
            }

            const diceRollCharm = newGameState.activeCharms.find(c => c.id === 'diceRollProtocol');
    
            const diceRounds = (newGameState.charmUses['diceRollProtocol'] || 0) + 1;
            if (diceRollCharm) newGameState.charmUses = { ...newGameState.charmUses, diceRollProtocol: diceRounds };
            if (diceRollCharm && diceRounds % 3 === 0) {
                const handTiles = hand.filter((t): t is Tile => t !== null);
                if (handTiles.length > 0) {
                    const tileToReplaceIndex = Math.floor(Math.random() * handTiles.length);
                    const tileToReplace = handTiles[tileToReplaceIndex];
                    const originalHandIndex = hand.findIndex(t => t?.id === tileToReplace.id);
                    
                    const { newTiles, remainingBag } = gameUtils.drawTiles(1, [...tileBag, tileToReplace.letter]);
                    tileBag = remainingBag;
                    if(originalHandIndex !== -1) {
                        const newTile = newTiles[0];
                        if (newTile) {
                            newTile.multiplier = 2;
                            hand[originalHandIndex] = newTile;
                        }
                    }
    
                }
            }
    
            const nextLevel = runLevel(newGameState);
            const charmApplied = bonusTime(charmSeconds, timerDuration, nextLevel);
            const bonusApplied = bonusTime(bonusSeconds, timerDuration, nextLevel);
            // Boss Badge seconds are earned, so they skip the level shrink (still halved above 60s).
            const badgeApplied = taxWordTime(newGameState.pendingBadgeTime ?? 0, timerDuration + charmApplied + bonusApplied);
            newGameState.pendingBadgeTime = 0;
            const finalTime = clampTime(timerDuration + charmApplied + bonusApplied + ppSeconds + badgeApplied, bankMax(newGameState));
            const charmCut = charmSeconds > 0 && charmApplied < charmSeconds
                ? { full: charmSeconds, paid: charmApplied, percent: charmTimeAt(charmSeconds, nextLevel).percent, halved: charmApplied < charmTimeAt(charmSeconds, nextLevel).paid }
                : undefined;
            const gained = finalTime - settled.time;
            const fromWord = Math.max(0, Math.min(taxedWordTime, gained));
            newGameState = creditTime(creditTime(newGameState, 'words', fromWord), 'powerUps', gained - fromWord);

            return {
                ...state,
                awaitingNextRound: false,
                hand,
                tileBag,
                modalContent: null,
                isPaused: false,
                time: finalTime,
                timeGain: { seconds: gained, key: Date.now(), taxed: taxedWordTime < wordTime || (bonusSeconds > 0 && bonusApplied < bonusSeconds), charm: charmCut },
                gameState: withSesameLetter({ ...newGameState, wordsThisRound: 0, roundStartClock: finalTime })
            };
        }
        
        case 'PASS_CHARM': {
            const charmCooldowns = { ...gameState.charmCooldowns };
            action.payload.allOffered.forEach(c => { charmCooldowns[c.id] = 3; });
            return { ...state, gameState: { ...gameState, charmCooldowns } };
        }

        // Charm upgrade (v7.33): with every slot full, an offer can upgrade an equipped charm instead.
        case 'UPGRADE_CHARM': {
            const { charmId, allOffered } = action.payload;
            const charm = gameState.activeCharms.find(c => c.id === charmId);
            const upgrades = gameState.charmUpgrades ?? [];
            if (!charm || !UPGRADABLE_CHARM_IDS.has(charmId) || upgrades.includes(charmId)) return state;
            const charmCooldowns = { ...gameState.charmCooldowns };
            allOffered.forEach(c => { charmCooldowns[c.id] = 3; });
            const entry: EventLogEntry = {
                type: 'event', id: `charm-upgrade-${Date.now()}`, name: 'Charm Upgrade', icon: '⭐',
                description: `Upgraded ${charm.icon} ${charm.name}: its point bonuses pay ${CHARM_UPGRADE.percent}% more.`,
                scoreChange: 0, cumulativeScore: gameState.score,
            };
            return { ...state, gameState: {
                ...gameState, charmCooldowns, charmUpgrades: [...upgrades, charmId], log: [...gameState.log, entry],
                lastPowerPlayResult: { message: `⭐ ${charm.icon} ${charm.name} upgraded! Its points pay ${CHARM_UPGRADE.percent}% more.`, scoreChange: 0 },
            } };
        }

        case 'CHOOSE_CHARM': {
            const { charm, hand, allOffered, replaceId } = action.payload;
            let newHand = hand;
            let returnedBag = state.tileBag;
            let newGameState = { ...gameState };
            // A charm that leaves (or comes back fresh) loses its upgrade.
            newGameState.charmUpgrades = (newGameState.charmUpgrades ?? []).filter(id => id !== replaceId && id !== charm.id);
            // Tick-Tock Croc counts from the moment it's equipped.
            if (charm.id === 'tickTockCroc') newGameState.crocWords = 0;
            if (charm.id === 'majorAward') newGameState.majorAwardWords = 0;
            // v7.87.0: a fragile charm's 5 words start counting when it's equipped.
            if (charm.breaks) newGameState.fragileWords = { ...(newGameState.fragileWords ?? {}), [charm.id]: 0 };
            if (charm.id === 'hammPiggyBank') newGameState.piggyBank = 0;
            // ♟️ Deep Blue (v8.21.0): a fresh one has all its taps.
            if (charm.id === DEEP_BLUE.charmId) { newGameState.deepBlueUses = DEEP_BLUE.uses; newGameState.deepBlueSince = newGameState.log.filter(e => e.type === 'word' && e.status === 'valid').length; }
            let newTime = state.time;

            // Charm slots: a new charm beyond the limit must replace one.
            const droppedCharm = replaceId ? newGameState.activeCharms.find(c => c.id === replaceId) : undefined;
            if (droppedCharm) {
                newGameState.log = [...newGameState.log, {
                    type: 'event', id: `charm-swap-${Date.now()}`, name: 'Charm Swap', icon: '🔄',
                    description: `Swapped ${droppedCharm.icon} ${droppedCharm.name} for ${charm.icon} ${charm.name}.`,
                    scoreChange: 0, cumulativeScore: newGameState.score,
                } as EventLogEntry];
                newGameState.lastPowerPlayResult = { message: `🔄 Charm swapped! ${droppedCharm.icon} ${droppedCharm.name} out, ${charm.icon} ${charm.name} in.`, scoreChange: 0 };
            }
            // Dropping Hold That Thought hands back the parked tile (or returns it to the bag if the hand is full).
            if (replaceId === HOLD_SLOT.charmId && newGameState.holdTile) {
                const held = newGameState.holdTile;
                const slot = newHand.indexOf(null);
                if (slot !== -1) { newHand = [...newHand]; newHand[slot] = held; }
                else returnedBag = [...returnedBag, held.letter];
                newGameState.holdTile = null;
            }
            if (replaceId) {
                newGameState.activeCharms = newGameState.activeCharms.filter(c => c.id !== replaceId);
                newGameState.activeBuffs = newGameState.activeBuffs.filter(b => b.id !== replaceId);
                if (replaceId === 'powerGlove') newTime = clampTime(newTime, GAMEPLAY.timeBank.max);
            } else if (newGameState.activeCharms.length >= CHARM_SLOTS && !newGameState.activeCharms.some(c => c.id === charm.id)) {
                return state;
            }
            if (charm.id === 'powerGlove') {
                const before = newTime;
                newTime = clampTime(newTime + 15, POWER_GLOVE_BANK_MAX);
                // v7.72.4: logged, so the Gear menu shows the seconds it gave.
                if (newTime > before) newGameState.log = [...newGameState.log, { type: 'event', id: `glove-${Date.now()}`, name: charm.name, icon: charm.icon, description: `Equipped: +${newTime - before}s.`, scoreChange: 0, cumulativeScore: newGameState.score }];
            }

            const stateChanges = charm.activate(newGameState);

            const newCharmCooldowns = {...newGameState.charmCooldowns};
            allOffered.forEach(offeredCharm => {
                if (offeredCharm.id === charm.id) {
                    newCharmCooldowns[offeredCharm.id] = 5; // 5-turn cooldown for the chosen charm
                } else {
                    newCharmCooldowns[offeredCharm.id] = 3; // 3-turn cooldown for unchosen charms
                }
            });
            newGameState.charmCooldowns = newCharmCooldowns;

            if (charm.id === 'goldenSnitch') {
                newGameState.consecutiveSuccesses = 0;
            }
            if (charm.id === 'duckHuntCombo') {
                newGameState.duckHuntComboState = { streakLetters: null, streakCount: 0 };
            }
            if (charm.id === 'drMariosCure') {
                newGameState.drMarioCureStreak = 0;
            }
            if (charm.id === 'powerStarResidual') {
                newGameState.powerStarResidualActive = false;
            }
            if (charm.id === 'gottaCatchEmAll') newGameState.pokedexVowels = '';
            if (charm.id === 'crossTheRoad') newGameState.frogStreak = 0;
            if (charm.id === 'survivor') newGameState.survivorWords = 0;
            // Double Dare (v7.35) comes with a Challenge.
            if (charm.id === 'doubleDare') newGameState.challengeCount = Math.max(0, newGameState.challengeCount) + CHARM_BONUS.doubleDareChallenges;
            if (charm.id === 'weWereOnABreak') newGameState.breakReady = false;
            // I'm Ready! pays on the first word of a level after this one (or this one, if the next word starts it).
            if (charm.id === 'imReady') {
                const validWords = newGameState.log.filter(e => e.type === 'word' && e.status === 'valid').length;
                newGameState.readyLevel = levelFor(Math.max(0, validWords - 1));
            }
            
            if (charm.effectType === 'selection') {
                return {
                    ...state,
                    gameState: { ...newGameState, availableCharms: [...newGameState.availableCharms, charm] }
                };
            }
            
            const charmAlreadyActive = newGameState.activeCharms.some(c => c.id === charm.id);
            const newActiveCharms = charmAlreadyActive ? newGameState.activeCharms : [...newGameState.activeCharms, charm];

            // Charm sets (v7.41): say so when this pick starts a set paying or completes one (v7.61.0: 2 of a trio pays).
            const payBefore = new Map(payingSets(gameState.activeCharms.map(c => c.id)).map(s => [s.set.id, s.points]));
            const raised = payingSets(newActiveCharms.map(c => c.id)).filter(s => s.points > (payBefore.get(s.set.id) ?? 0));
            if (raised.length > 0) {
                const text = raised.map(s => `${s.set.icon} ${s.set.name}: +${s.points} points on every word${s.complete ? '' : ` (${s.held}/${s.set.members.length}, more with the last piece)`}`).join(' · ');
                newGameState.log = [...newGameState.log, ...raised.map(s => ({
                    type: 'event', id: `charm-set-${s.set.id}-${Date.now()}`, name: `${s.complete ? 'Set complete' : 'Set paying'}: ${s.set.name}`, icon: s.set.icon,
                    description: `${s.held} of ${s.set.members.length} charms held: +${s.points} points on every word while they stay together.`,
                    scoreChange: 0, cumulativeScore: newGameState.score,
                } as EventLogEntry))];
                newGameState.lastPowerPlayResult = { message: `🧩 ${raised.some(s => s.complete) ? 'SET COMPLETE' : 'SET PAYING'}! ${text}`, scoreChange: 0 };
            }

            return {
                ...state,
                hand: newHand,
                tileBag: returnedBag,
                time: newTime,
                gameState: withSesameLetter({
                    ...newGameState,
                    ...stateChanges,
                    activeCharms: newActiveCharms,
                    activeBuffs: [...(stateChanges.activeBuffs || newGameState.activeBuffs)],
                    // Happy Little Accidents: equipping it gives this level's free mistake.
                    ...(charm.id === 'happyLittleAccidents' ? { happyAccidentLevel: undefined } : {}),
                })
            }
        }
        
        case 'KEEP_POWER_PLAY': {
            const powerPlayCooldowns = { ...gameState.powerPlayCooldowns };
            action.payload.allOffered.forEach(p => { powerPlayCooldowns[p.id] = 3; });
            return {
                ...state,
                gameState: {
                    ...gameState,
                    powerPlayOffer: [],
                    powerPlayCooldowns,
                    powerPlayProgress: { ...gameState.powerPlayProgress, targetDigit: null, streak: 0, turnsSinceLastOffer: 0 },
                },
            };
        }

        case 'CHOOSE_POWER_PLAY': {
            const { powerPlay, allOffered } = action.payload;
            // The PowerPlay in the player's pocket, if any: every outcome says what happened to it.
            // You hold one PowerPlay at a time: picking ANY card (instant ones too) swaps the held one out.
            // Once-per-run PowerPlays are spent when taken; one swapped away unused can be offered again.
            // 🚔 TARDIS (v8.25.0): with room in the pocket nothing is swapped out; when it's full, the PowerPlay
            // held longest goes. Without it the pocket holds one, as before.
            const pocket = gameState.availablePowerPlays;
            const room = pocket.length < pocketSize(gameState);
            const held = room ? null : (pocket[0] ?? null);
            const keep = room ? pocket : pocket.slice(1);
            const swapped = !!held && held.id !== powerPlay.id;
            const swappedOut = swapped ? ` ${held.icon} ${held.name} was swapped out.` : '';
            const oncePerRunTaken = [
                ...(gameState.oncePerRunTaken ?? []).filter(id => !(swapped && held?.oncePerRun && id === held.id)),
                ...(powerPlay.oncePerRun ? [powerPlay.id] : []),
            ];
            const swapLog: EventLogEntry[] = swapped ? [{
                type: 'event', id: `pp-swap-${Date.now()}`, name: 'PowerPlay Swap', icon: '🔄',
                description: `Swapped ${held.icon} ${held.name} for ${powerPlay.icon} ${powerPlay.name}.`,
                scoreChange: 0, cumulativeScore: gameState.score,
            }] : [];
            gameState = { ...gameState, oncePerRunTaken, availablePowerPlays: keep, log: [...gameState.log, ...swapLog] };
            // Mystery Tape (v7.41): taking the face-down card pays on the spot (a prize), then it's a normal PowerPlay.
            if (gameState.mysteryTapeId === powerPlay.id) {
                const tapePoints = prizeFor(MYSTERY_TAPE.points, runLevel(gameState));
                gameState = {
                    ...gameState,
                    score: gameState.score + tapePoints,
                    tapeBonusId: powerPlay.id,
                    log: [...gameState.log, {
                        type: 'event', id: `mystery-tape-${Date.now()}`, name: 'Mystery Tape', icon: '📼',
                        description: `Taken blind: it was ${powerPlay.icon} ${powerPlay.name}. +${tapePoints} points, +${prizeFor(MYSTERY_TAPE.usePoints, runLevel(gameState))} more when you use it.`,
                        scoreChange: tapePoints, cumulativeScore: gameState.score + tapePoints,
                    } as EventLogEntry],
                };
            }
            gameState = { ...gameState, mysteryTapeId: null };

            const resetProgress = {
                targetDigit: null,
                streak: 0,
                turnsSinceLastOffer: 0,
            };
            
            const newPowerPlayCooldowns = {...gameState.powerPlayCooldowns};
            allOffered.forEach(offeredPP => {
                if (offeredPP.id === powerPlay.id) {
                    newPowerPlayCooldowns[offeredPP.id] = 5; // 5-turn cooldown for the chosen one
                } else {
                    newPowerPlayCooldowns[offeredPP.id] = 3; // 3-turn cooldown for unchosen ones
                }
            });

            if (powerPlay.id === 'thwomped') {
                let newGameState = { ...gameState };
                const newChallengeCount = newGameState.challengeCount <= 0 ? 1 : newGameState.challengeCount + 1;
                const changes = { challengeCount: newChallengeCount };
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-thwomped-${Date.now()}`, name: powerPlay.name,
                    description: 'Gained an extra STUCK? check.', icon: '🧱',
                    scoreChange: 0, cumulativeScore: newGameState.score
                };
                const newLog = [...newGameState.log, newLogEntry];
                
                newGameState = {
                    ...newGameState,
                    ...changes,
                    log: newLog,
                    powerPlayOffer: [],
                    powerPlayProgress: resetProgress,
                    powerPlayCooldowns: newPowerPlayCooldowns,
                };
                const newModalContent: ModalContent = { type: 'info', title: 'Thwomped!', content: `You got an extra STUCK? check!${swappedOut}` };
                // The card takes the offer's place (see CARD_ON_PICK): queued, it was wiped by the next round.
                return {
                    ...state,
                    gameState: newGameState,
                    isPaused: true,
                    modalContent: newModalContent,
                };
            }

            if (powerPlay.id === 'fluncleIsProud') {
                // v7.96.8: a sure prize plus PowerPlay seconds (full at any level).
                const scoreChange = prizeFor(POWER_PLAY_VALUES.fluncleProud, runLevel(gameState));
                const newScore = gameState.score + scoreChange;
                const time = clampTime(state.time + powerPlaySeconds(POWER_PLAY_VALUES.fluncleSeconds), bankMax(gameState));
                const secs = time - state.time;
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-fluncleIsProud-${Date.now()}`, name: powerPlay.name,
                    description: `Fluncle is proud! +${scoreChange} points${secs > 0 ? ` and +${secs} sec` : ''}.`, icon: '🧓',
                    scoreChange, cumulativeScore: newScore,
                };
                const newGameState = {
                    ...gameState,
                    score: newScore,
                    log: [...gameState.log, newLogEntry],
                    powerPlayOffer: [],
                    powerPlayProgress: resetProgress,
                    powerPlayCooldowns: newPowerPlayCooldowns,
                };
                const newModalContent: ModalContent = { type: 'info', title: 'Fluncle is Proud', content: `Fluncle is very proud of you. You gain ${scoreChange} points${secs > 0 ? ` and ${secs} seconds` : ''}!${swappedOut}` };
                // The card takes the offer's place (see CARD_ON_PICK): queued, it was wiped by the next round.
                return {
                    ...state,
                    time,
                    timeGain: secs > 0 ? { seconds: secs, key: Date.now() } : state.timeGain,
                    gameState: newGameState,
                    isPaused: true,
                    modalContent: newModalContent,
                };
            }

            if (INSTANT_POWER_PLAY_IDS.has(powerPlay.id)) {
                let newGameState = {
                    ...gameState,
                    powerPlayOffer: [],
                    powerPlayProgress: resetProgress,
                    powerPlayCooldowns: newPowerPlayCooldowns,
                };
                
                const changes = powerPlay.activate(newGameState);
                newGameState = { ...newGameState, ...changes };
                // Turn Back Time (v7.67.7): its seconds come with the strike it erases.
                const rewindSecs = powerPlay.id === 'rewind' && gameState.strikes > 0 ? powerPlaySeconds(TIME_BONUS.rescue) : 0;
                // Timed challenges start on the clock as it stands now (it runs once the offer closes).
                if (powerPlay.id === 'popQuizHotshot') newGameState.activePowerPlays = { ...newGameState.activePowerPlays, popQuizHotshot: { startClock: state.time, startMs: state.quizMs ?? 0 } };
                const raceRate = rivalRateFor(wordPointsIn(state.gameState.log), state.playMs ?? 0);
                if (powerPlay.id === 'smellYaLater') newGameState.activePowerPlays = { ...newGameState.activePowerPlays, smellYaLater: { ...newGameState.activePowerPlays.smellYaLater, clock: state.time, startMs: state.quizMs ?? 0, rate: raceRate } };
                const startsNow: Record<string, string> = {
                    popQuizHotshot: `🚌 Pop quiz! Play a word within ${POWER_PLAY_VALUES.popQuizSeconds} seconds.`,
                    smellYaLater: `🏃 The race is on! Gary scores ${raceRate} ${raceRate === 1 ? 'point' : 'points'} a second, a bit under your word pace this run. Beat him!`,
                    birdBox: `🙈 Bird Box: look now. Your tiles flip face down in ${POWER_PLAY_VALUES.birdBoxSeconds} seconds.`,
                    scroogeSwipe: `🎩 Money Bin! Score ${POWER_PLAY_VALUES.moneyBinScore}+ with your next word for ${POWER_PLAY_VALUES.moneyBinCredits} Credits.`,
                    dailyDouble: `❓ Daily Double! Wager ${newGameState.activePowerPlays.dailyDouble?.wager ?? 0}: your next word needs ${POWER_PLAY_VALUES.dailyDoubleLetters}+ letters.`,
                };
                if (startsNow[powerPlay.id]) {
                    newGameState.lastPowerPlayResult = { message: `${startsNow[powerPlay.id]}${swappedOut}`, scoreChange: 0 };
                } else if (!changes.lastPowerPlayResult) {
                    newGameState.lastPowerPlayResult = { message: `⚡ ${powerPlay.icon} ${powerPlay.name} fired!${swappedOut}`, scoreChange: 0 };
                }
                
                // The Price Is Right (v7.36.5): the bid card opens as the offer closes, before any tiles move.
                // v7.36.6: the bid card takes the offer's place directly. Queued behind the offer, it was
                // skipped: closing the offer saw an empty queue and started the next round.
                if (powerPlay.id === 'priceIsRight' || powerPlay.id === 'psychicFriends' || powerPlay.id === 'missionImpossible' || powerPlay.id === 'fifthGrader' || powerPlay.id === 'centerSquare') {
                    newGameState.lastPowerPlayResult = null;
                    return {
                        ...state,
                        gameState: newGameState,
                        isPaused: true,
                        modalContent: { type: 'gamble', title: powerPlay.name, data: { id: powerPlay.id, icon: powerPlay.icon } },
                    };
                }

                return {
                    ...state,
                    gameState: newGameState,
                    ...(rewindSecs ? { time: clampTime(state.time + rewindSecs, bankMax(newGameState)), timeGain: { seconds: rewindSecs, key: Date.now() } } : {}),
                };
            } 
            
            return {
                ...state,
                gameState: {
                    ...gameState,
                    lastPowerPlayResult: {
                        message: swapped
                            ? `🔄 Swapped! ${held.icon} ${held.name} out, ${powerPlay.icon} ${powerPlay.name} in your pocket.`
                            : `🎒 ${powerPlay.icon} ${powerPlay.name} is in your pocket. Tap ▶ USE when you're ready.`,
                        scoreChange: 0,
                    },
                    // You hold one PowerPlay at a time (two with 🚔 TARDIS): a new pick swaps out the oldest.
                    availablePowerPlays: [...keep, powerPlay],
                    powerPlayOffer: [],
                    powerPlayProgress: resetProgress,
                    powerPlayCooldowns: newPowerPlayCooldowns,
                }
            };
        }
        
        case 'ACTIVATE_POWER_PLAY': {
            const powerPlay = action.payload;
            if (RANDOM_TILE_POWER_PLAYS.has(powerPlay.id)) state = withBuildRowReturned(state);
            let changes = {};
            let newLog = [...state.gameState.log];
            let newModalContent: ModalContent = null;
            let shouldPause = false;

            // Fortune's Favor is a Magic 8-Ball card since v7.72.5 (FortuneBall in GambleCard.tsx).

            if (powerPlay.id === 'donkeyKongSmash') {
                const tilesToReturn = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => t != null);
                const lettersToReturn = tilesToReturn.map(t => t.letter);
                const newBagForShuffle = gameUtils.shuffleArray([...state.tileBag, ...lettersToReturn]);
                
                const { newTiles, remainingBag } = gameUtils.drawTiles(HAND_SIZE, newBagForShuffle, false);
                
                const paddedHand = Array(RACK_SIZE).fill(null);
                newTiles.forEach((tile, i) => { if (i < RACK_SIZE) paddedHand[i] = tile; });
                
                const { newHand: smashedHand, newBag: finalBag } = gameUtils.postProcessHand(paddedHand, remainingBag, false);
                // A barrel: one tile of the fresh hand becomes a word multiplier tile.
                const finalHand = [...smashedHand];
                const barrelSlots = finalHand.map((t, i) => (t ? i : -1)).filter(i => i >= 0);
                const barrelIndex = barrelSlots[Math.floor(Math.random() * barrelSlots.length)];
                if (barrelIndex !== undefined) finalHand[barrelIndex] = { ...finalHand[barrelIndex]!, multiplier: POWER_PLAY_VALUES.donkeyKongMultiplier };
                const barrelLetter = barrelIndex !== undefined ? finalHand[barrelIndex]!.letter : '';
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: `Your hand was smashed and replaced! '${barrelLetter}' is a ${POWER_PLAY_VALUES.donkeyKongMultiplier}x tile.`, icon: '🐵',
                    scoreChange: 0, cumulativeScore: state.gameState.score
                };
                
                return {
                    ...state,
                    hand: finalHand,
                    tileBag: finalBag,
                    buildRow: Array(BUILD_ROW_SIZE).fill(null),
                    modalContent: outcome(powerPlay, `'${barrelLetter}' IS A ${POWER_PLAY_VALUES.donkeyKongMultiplier}X TILE`, 'Fresh hand, plus a barrel: that tile multiplies the word it is in.', 'win'),
                    isPaused: true,
                    gameState: {
                        ...state.gameState,
                        log: [...state.gameState.log, newLogEntry],
                        availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                };
            }
        
            if (powerPlay.id === 'actClear') {
                const { actClearMaxSeconds, actClearPointsPerSecond, actClearKeepSeconds } = POWER_PLAY_VALUES;
                const seconds = Math.min(actClearMaxSeconds, Math.max(0, state.time - actClearKeepSeconds));
                if (seconds <= 0 || state.gameState.roundType === 'golden') {
                    const why = state.gameState.roundType === 'golden' ? 'during a Golden Round' : `with ${actClearKeepSeconds} seconds or less on the clock`;
                    return { ...state, gameState: { ...state.gameState, lastPowerPlayResult: { message: `🦔 Act Clear! can't cash in time ${why}. It's still in your pocket.`, scoreChange: 0 } } };
                }
                const scoreChange = prizeFor(seconds * actClearPointsPerSecond, runLevel(state.gameState));
                const newScore = state.gameState.score + scoreChange;
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: `Cashed in ${seconds} seconds for ${scoreChange} points.`, icon: '🦔',
                    scoreChange, cumulativeScore: newScore
                };
                return {
                    ...state,
                    time: state.time - seconds,
                    timeGain: { seconds: -seconds, key: Date.now() },
                    modalContent: { type: 'info', title: '🦔 Act Clear!', content: `Time bonus! ${seconds} seconds → +${scoreChange} points.` },
                    isPaused: true,
                    gameState: {
                        ...state.gameState,
                        score: newScore,
                        log: [...state.gameState.log, newLogEntry],
                        availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                };
            }

            if (powerPlay.id === 'bobKelso') {
                const scoreChange = 100;
                const newScore = state.gameState.score + scoreChange;
        
                const tilesToReturn = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => t != null);
                const lettersToReturn = tilesToReturn.map(t => t.letter);
                const newBagForShuffle = gameUtils.shuffleArray([...state.tileBag, ...lettersToReturn]);
                
                const { newTiles, remainingBag } = gameUtils.drawTiles(HAND_SIZE, newBagForShuffle, false);
                
                const paddedHand = Array(RACK_SIZE).fill(null);
                newTiles.forEach((tile, i) => { if (i < RACK_SIZE) paddedHand[i] = tile; });
        
                const { newHand: finalHand, newBag: finalBag } = gameUtils.postProcessHand(paddedHand, remainingBag, false);
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: 'Gained 100 points and a free hand shuffle.', icon: '👨‍⚕️',
                    scoreChange: scoreChange, cumulativeScore: newScore
                };
                
                return {
                    ...state,
                    hand: finalHand,
                    tileBag: finalBag,
                    buildRow: Array(BUILD_ROW_SIZE).fill(null),
                    modalContent: { type: 'info', title: 'Bob Kelso!', content: '+100 points and a fresh hand.' },
                    isPaused: true,
                    gameState: {
                        ...state.gameState,
                        score: newScore,
                        log: [...state.gameState.log, newLogEntry],
                        availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                };
            }

            if (powerPlay.id === 'rescueDrop') {
                const handTiles = state.hand.filter((t): t is Tile => t !== null);
                if (handTiles.length === 0) {
                    // This is handled in the component now, but as a reducer safeguard:
                    return state; // Do nothing, consume no power play
                }
        
                const randomIndex = Math.floor(Math.random() * handTiles.length);
                const tileToRescue = handTiles[randomIndex];
                const originalHandIndex = state.hand.findIndex(t => t?.id === tileToRescue.id);
        
                const newHand = [...state.hand];
                if (originalHandIndex !== -1) {
                    newHand[originalHandIndex] = null;
                }
        
                const buffDescription = `🐿️ '${tileToRescue.letter}' returns next round worth 20 pts!`;
                const buff = { 
                    ...powerPlay, 
                    description: buffDescription,
                    instanceId: `rescueDrop_${tileToRescue.id}`
                };
        
                const activationChanges = {
                    activePowerPlays: { ...state.gameState.activePowerPlays, rescueDrop: { tile: tileToRescue } },
                    activeBuffs: [...state.gameState.activeBuffs, buff]
                };

                return {
                    ...state,
                    hand: newHand,
                    modalContent: outcome(powerPlay, `'${tileToRescue.letter}' WAS RESCUED`, `Your '${tileToRescue.letter}' tile left your hand. It comes back next round worth 20 points.`),
                    isPaused: true,
                    gameState: {
                      ...gameState,
                      ...activationChanges,
                      availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                  };
            }

            if (powerPlay.id === 'morphinTime') {
                const handTilesWithIndices = state.hand
                    .map((tile, index) => ({ tile, index }))
                    .filter((item): item is { tile: Tile, index: number } => item.tile !== null);
                
                if (handTilesWithIndices.length < 2) {
                    return { ...state, message: "Not enough tiles to morph!" };
                }
        
                const shuffledItems = gameUtils.shuffleArray(handTilesWithIndices).slice(0, 2);
                const indicesToReplace = shuffledItems.map(item => item.index);
                const tilesToReturn = shuffledItems.map(item => item.tile.letter);
                
                const newBagForDraw = gameUtils.shuffleArray([...state.tileBag, ...tilesToReturn]);
                const { newTiles, remainingBag } = gameUtils.drawTiles(2, newBagForDraw);
        
                if (newTiles.length < 2) { return state; } // Abort on draw failure
        
                const newHand = [...state.hand];
                
                const morphedTiles = gameUtils.shuffleArray([
                    { ...newTiles[0], multiplier: 2 },
                    { ...newTiles[1], multiplier: 4 }
                ]);
                
                newHand[indicesToReplace[0]] = morphedTiles[0];
                newHand[indicesToReplace[1]] = morphedTiles[1];

                const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(newHand, remainingBag);
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: 'Two tiles morphed into a 2x and 4x multiplier tile!', icon: '⚡️',
                    scoreChange: 0, cumulativeScore: state.gameState.score
                };
                
                let modalText = 'It\'s Morphin Time!';
                if (balancingMessage) {
                    modalText += `\n\n${balancingMessage}`;
                }
                
                return {
                    ...state,
                    hand: finalHand,
                    tileBag: finalBag,
                    modalContent: outcome(powerPlay, `NEW '${morphedTiles.find(t => t.multiplier === 2)!.letter}' 2X · '${morphedTiles.find(t => t.multiplier === 4)!.letter}' 4X`, modalText, 'win'),
                    isPaused: true,
                    gameState: {
                        ...state.gameState,
                        log: [...state.gameState.log, newLogEntry],
                        availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                };
            }

            if (powerPlay.id === 'slimShadyShuffle') {
                const tilesToReturn = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => t != null);
                const lettersToReturn = tilesToReturn.map(t => t.letter);
                const newBagForShuffle = gameUtils.shuffleArray([...state.tileBag, ...lettersToReturn]);
                
                const { newTiles, remainingBag } = gameUtils.drawTiles(HAND_SIZE, newBagForShuffle, false);
                
                const paddedHand = Array(RACK_SIZE).fill(null);
                newTiles.forEach((tile, i) => { if (i < RACK_SIZE) paddedHand[i] = tile; });
                
                const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, remainingBag, false);
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: 'Hand replaced. Next word +50 bonus.', icon: '🎤',
                    scoreChange: 0, cumulativeScore: state.gameState.score
                };
                
                let modalText = `Your hand has been replaced. Your next valid word gets a +50 bonus.`;
                if (balancingMessage) {
                    modalText += `\n\n${balancingMessage}`;
                }
                
                const activationChanges = powerPlay.activate(state.gameState);

                return {
                    ...state,
                    hand: finalHand,
                    tileBag: finalBag,
                    buildRow: Array(BUILD_ROW_SIZE).fill(null),
                    modalContent: { type: 'info', title: 'Slim Shady Shuffle!', content: modalText },
                    isPaused: true,
                    gameState: {
                        ...state.gameState,
                        ...activationChanges,
                        log: [...state.gameState.log, newLogEntry],
                        availablePowerPlays: state.gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    }
                };
            }

            if (powerPlay.id === 'pinkyAndTheBrain') {
                let immediateBonus = 0;
                if (state.gameState.highestScoringWord) {
                    immediateBonus = Math.round(state.gameState.highestScoringWord.score / 2);
                }
    
                const newScore = state.gameState.score + immediateBonus;
                const description = `Gained ${immediateBonus} points (${state.gameState.highestScoringWord ? `half of ${state.gameState.highestScoringWord.score}` : 'no best word yet'}). Next word is doubled.`;
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: description, icon: '🧠',
                    scoreChange: immediateBonus, cumulativeScore: newScore
                };
                newLog.push(newLogEntry);
                changes = { score: newScore, log: newLog };
                
                newModalContent = { type: 'info', title: 'Pinky and the Brain!', content: `Genius! ${description}` };
                shouldPause = true;
            }


            // Handle immediate score effects and logging
            if (powerPlay.id === 'echoesOfThePast') {
              if (state.gameState.highestScoringWord) {
                const scoreChange = state.gameState.highestScoringWord.score;
                const newScore = state.gameState.score + scoreChange;
                newLog.push({
                  type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                  description: `Replayed "${state.gameState.highestScoringWord.word.toUpperCase()}"`, icon: '🔁',
                  scoreChange, cumulativeScore: newScore
                });
                changes = { score: newScore, log: newLog };
                newModalContent = { type: 'info', title: 'Echoes of the Past', content: `Replayed "${state.gameState.highestScoringWord.word.toUpperCase()}" for ${scoreChange} points!` };
                shouldPause = true;
              }
            }

            let newHand = state.hand;
            let newBag = state.tileBag;
            let newBuildRow = state.buildRow;

            // Handle immediate tile-based effects
            // Shake It Like a Polaroid: keep the vowels, redraw every consonant (no time added).
            if (powerPlay.id === 'shakeItLikeAPolaroid') {
                const allTiles = [...state.hand.filter((t): t is Tile => t !== null), ...state.buildRow.filter(i => i).map(item => item!.tile)];
                const vowels = allTiles.filter(t => VOWELS.has(t.letter));
                const consonantCount = allTiles.length - vowels.length;
                const { newTiles, remainingBag } = gameUtils.drawTiles(consonantCount, state.tileBag);
                // v7.35: one of the new tiles is a word-multiplier tile.
                if (newTiles.length > 0) newTiles[0] = { ...newTiles[0], multiplier: POWER_PLAY_VALUES.shakeTileMultiplier };
                const padded: (Tile | null)[] = Array(RACK_SIZE).fill(null);
                [...vowels, ...newTiles].forEach((t, i) => { if (i < RACK_SIZE) padded[i] = t; });
                newHand = padded;
                newBag = remainingBag;
                newBuildRow = Array(BUILD_ROW_SIZE).fill(null);
                newModalContent = { type: 'info', title: '📸 Shake It Like a Polaroid!', content: `Kept your ${vowels.length} vowel${vowels.length === 1 ? '' : 's'} and redrew ${consonantCount} consonant${consonantCount === 1 ? '' : 's'}.${newTiles.length > 0 ? ` Your new ${newTiles[0].letter} is a ${POWER_PLAY_VALUES.shakeTileMultiplier}x word tile.` : ''}` };
                shouldPause = true;
                newLog = [...newLog, { type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `Redrew ${consonantCount} consonants, kept the vowels.`, scoreChange: 0, cumulativeScore: state.gameState.score } as EventLogEntry];
                changes = { ...changes, log: newLog };
            }
            if (powerPlay.id === 'nuclearOption') {
                const currentHandTiles = state.hand.filter((t): t is Tile => t !== null);
                const buildRowTiles = state.buildRow.filter(i => i).map(item => item!.tile);
                const tilesToReturn = [...currentHandTiles, ...buildRowTiles];
                
                const { hand: freshHand, tileBag: freshBag } = gameUtils.dealNewHand(state.tileBag, tilesToReturn);
                newHand = freshHand;
                newBag = freshBag;
                newBuildRow = Array(BUILD_ROW_SIZE).fill(null);
            }
            if (powerPlay.id === 'redWedding') {
                const handTilesWithIndices = state.hand.map((tile, index) => ({ tile, index })).filter(item => item.tile !== null);
                const shuffled = gameUtils.shuffleArray(handTilesWithIndices);
                const tilesToRemove = shuffled.slice(0, 2);
                const tempHand = [...state.hand];
                tilesToRemove.forEach(item => { if(item.tile) tempHand[item.index] = null; });
                newHand = tempHand;
                const lost = tilesToRemove.map(item => `'${item.tile!.letter}'`).join(' AND ');
                newModalContent = outcome(powerPlay, `${lost} ${tilesToRemove.length === 1 ? 'IS' : 'ARE'} GONE`, 'Two tiles met an untimely end. Your next word scores x5.');
                shouldPause = true;
            }
            if (powerPlay.id === 'animaniacsMayhem') {
                const tilesToReturn = [...state.hand, ...state.buildRow.map(item => item?.tile)].filter((t): t is Tile => t != null);
                const lettersToReturn = tilesToReturn.map(t => t.letter);
                const newBagForShuffle = gameUtils.shuffleArray([...state.tileBag, ...lettersToReturn]);
                
                const letters = Object.keys(TILE_DISTRIBUTION);
                const randomLetter1 = letters[Math.floor(Math.random() * letters.length)];
                const multiplierTile1: Tile = {
                    id: `${randomLetter1}-animaniacs-${Math.random()}`,
                    letter: randomLetter1,
                    points: TILE_DISTRIBUTION[randomLetter1]?.points || 0,
                    multiplier: 2
                };

                const randomLetter2 = letters[Math.floor(Math.random() * letters.length)];
                const multiplierTile2: Tile = {
                    id: `${randomLetter2}-animaniacs-${Math.random()}`,
                    letter: randomLetter2,
                    points: TILE_DISTRIBUTION[randomLetter2]?.points || 0,
                    multiplier: 2
                };
                
                const { newTiles, remainingBag } = gameUtils.drawTiles(HAND_SIZE - 2, newBagForShuffle, false);
                
                const freshHandTiles = gameUtils.shuffleArray([multiplierTile1, multiplierTile2, ...newTiles]);
                const paddedHand = Array(RACK_SIZE).fill(null);
                freshHandTiles.forEach((tile, i) => { if (i < RACK_SIZE) paddedHand[i] = tile; });

                const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, remainingBag, false);

                newHand = finalHand;
                newBag = finalBag;
                newBuildRow = Array(BUILD_ROW_SIZE).fill(null);
                
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: 'Hand reshuffled with two 2x tiles!', icon: '🌪️',
                    scoreChange: 0, cumulativeScore: state.gameState.score
                };
                newLog.push(newLogEntry);
                changes = { log: newLog };
                
                let modalText = 'Total chaos! Your hand has been reshuffled with guaranteed 2x tiles.';
                if (balancingMessage) {
                    modalText += `\n\n${balancingMessage}`;
                }
                newModalContent = outcome(powerPlay, `'${randomLetter1}' AND '${randomLetter2}' ARE 2X`, modalText, 'win');
                shouldPause = true;
            }
            if (powerPlay.id === 'treehouseOfHorror') {
                newModalContent = outcome(powerPlay, 'TILE VALUES SCRAMBLED', 'Things just got weird. Every tile has a random value for 3 turns: check the numbers on your tiles.');
                shouldPause = true;
            }
            
            if (powerPlay.id === 'oneTileToRuleThemAll') {
                const slots = newHand.map((tile, index) => ({ tile, index })).filter((item): item is { tile: Tile; index: number } => item.tile !== null);
                if (slots.length > 0) {
                    const chosen = slots[Math.floor(Math.random() * slots.length)];
                    newHand = [...newHand];
                    newHand[chosen.index] = { ...chosen.tile, tempPoints: 30, tempPointsSource: powerPlay.name };
                    newModalContent = outcome(powerPlay, `'${chosen.tile.letter}' IS WORTH 30`, `Your '${chosen.tile.letter}' tile is worth 30 points this round. Use it in your word!`, 'win');
                    shouldPause = true;
                }
            }
            if (powerPlay.id === 'gadgetHands') {
                const { newTiles, remainingBag } = gameUtils.drawTiles(2, newBag);
                newHand = [...newHand];
                newTiles.forEach(tile => {
                    const empty = newHand.indexOf(null);
                    if (empty !== -1) newHand[empty] = tile;
                });
                newBag = remainingBag;
                newModalContent = { type: 'info', title: '🦾 Go-Go-Gadget Hands!', content: 'Wowsers! +2 tiles now, and your hand refills to 10 for 2 rounds.' };
                shouldPause = true;
            }
            if (powerPlay.id === 'boardGameNight') {
                // The board is new to most players, so it explains itself (an auto-opened card: tap guard).
                newModalContent = { type: 'board-game-night', title: 'Board Game Night' };
                shouldPause = true;
            }
            if (powerPlay.id === 'warpZone') {
                newModalContent = { type: 'info', title: '🍄 Warp Zone!', content: 'Your next valid word starts a Golden Round.' };
                shouldPause = true;
            }
            if (powerPlay.id === 'whoYouGonnaCall') {
                newModalContent = { type: 'info', title: '👻 Ghostbusted!', content: 'All strikes busted! That cost you some time.' };
                shouldPause = true;
            }
            if (powerPlay.selectionType === 'tile_transform') {
                return {
                    ...state,
                    modalContent: { type: 'charm-activation', title: `Activate: ${powerPlay.name}`, data: powerPlay },
                    isPaused: true,
                };
            }

            const activationChanges = powerPlay.activate(state.gameState);
            let timeChange = 0;
            if (powerPlay.id === 'timeBoost') timeChange = powerPlaySeconds(TIME_BONUS.timeBoost);
            if (powerPlay.id === 'rewind' && state.gameState.strikes > 0) timeChange = powerPlaySeconds(TIME_BONUS.rescue);
            if (powerPlay.id === 'whoYouGonnaCall') timeChange = -Math.min(15, Math.max(0, state.time - 5));

            if (powerPlay.id === 'sonicSpeed') {
                newModalContent = {
                    type: 'info',
                    title: 'Sonic Speed Activated!',
                    content: 'Word 1: 8s timer, 2x score\nWord 2: 7s timer, 4x score'
                };
                shouldPause = true;
            }
            
            // If it's a selection type that requires a modal (e.g., has a selectionType)
            // Buy a Vowel costs points: if the player can't afford it, keep it for later.
            if (powerPlay.id === 'buyAVowel' && state.gameState.score < POWER_PLAY_VALUES.buyAVowelCost) {
                return { ...state, gameState: { ...state.gameState, lastPowerPlayResult: { message: `🎡 You need ${POWER_PLAY_VALUES.buyAVowelCost} points to buy a vowel. It's still in your pocket.`, scoreChange: 0 } } };
            }
            if (powerPlay.effectType === 'selection' && powerPlay.selectionType) {
                return {
                    ...state,
                    modalContent: { type: 'powerplay-activation', title: `Activate: ${powerPlay.name}`, data: powerPlay },
                    isPaused: true,
                };
            }
            
            return {
              ...state,
              time: clampTime(state.time + timeChange, bankMax(gameState)),
              hand: newHand,
              tileBag: newBag,
              buildRow: newBuildRow,
              modalContent: newModalContent,
              isPaused: shouldPause,
              gameState: {
                ...gameState,
                ...activationChanges,
                ...changes,
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                powerPlayProgress: {
                    targetDigit: null,
                    streak: 0,
                    turnsSinceLastOffer: 0,
                },
              }
            }
        }
        
        case 'COMPLETE_POWER_PLAY_ACTIVATION': {
          const { powerPlay, option } = action.payload;

          // Buy a Vowel: pay the cost, the picked vowel joins the hand.
          if (powerPlay.id === 'buyAVowel' && option?.letter) {
              const cost = POWER_PLAY_VALUES.buyAVowelCost;
              const slot = state.hand.findIndex(t => t === null);
              if (slot === -1 || gameState.score < cost) {
                  return { ...state, modalContent: null, isPaused: false, gameState: { ...gameState, lastPowerPlayResult: { message: slot === -1 ? '🎡 Your hand is full. Play a word first.' : `🎡 You need ${cost} points to buy a vowel.`, scoreChange: 0 } } };
              }
              const hand = [...state.hand];
              hand[slot] = gameUtils.createTile(option.letter);
              const score = gameState.score - cost;
              return {
                  ...state,
                  hand,
                  modalContent: null,
                  isPaused: false,
                  gameState: {
                      ...gameState,
                      score,
                      log: [...gameState.log, { type: 'event', id: `pp-buyAVowel-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `Bought an ${option.letter} for ${cost} points.`, scoreChange: -cost, cumulativeScore: score } as EventLogEntry],
                      lastPowerPlayResult: { message: `🎡 One ${option.letter}, coming up! (−${cost} pts)`, scoreChange: -cost },
                      availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                      powerPlayToActivate: null,
                  },
              };
          }
          
          if (powerPlay.id === 'wordionaire' && option?.choice) {
            let changes: Partial<GameState> = {};
            let scoreChange = 0;
            
            if (option.choice === 'cash') {
                scoreChange = 100;
                changes = {
                    score: gameState.score + scoreChange
                };
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-wordionaire-cash-${Date.now()}`, name: "Wordionaire: Fast Cash",
                    description: "Gained 100 points.", icon: '💡',
                    scoreChange, cumulativeScore: gameState.score + scoreChange
                };
                changes.log = [...gameState.log, newLogEntry];
            } else if (option.choice === 'double') {
                changes = {
                    activePowerPlays: { ...gameState.activePowerPlays, wordionaireDouble: true }
                };
            }
            // 'phone': the word reveal runs in handlePhoneAFriend (it needs the dictionary); this spends the PowerPlay.
            
            // Add the buff to the tray for double
            if(option.choice === 'double') {
              const buffDescription = 'Next word gets x2 score.';
              const buff = { ...powerPlay, description: buffDescription, instanceId: `wordionaire_double` };
              changes.activeBuffs = [...gameState.activeBuffs, buff];
            }
        
            return {
                ...state,
                modalContent: null,
                isPaused: false,
                gameState: {
                    ...gameState,
                    ...changes,
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayToActivate: null,
                }
            };
          }

          if (powerPlay.id === 'neosChoice' && option?.choice) {
            let changes = {};
            let timeChange = 0;
            if (option.choice === 'time') {
                timeChange = powerPlaySeconds(TIME_BONUS.rescue);
            } else if (option.choice === 'strike') {
                changes = { strikes: Math.max(0, gameState.strikes - 1) };
            }
            return {
                ...state,
                time: clampTime(state.time + timeChange, bankMax(gameState)),
                modalContent: null,
                isPaused: false,
                gameState: {
                    ...gameState,
                    ...changes,
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayToActivate: null,
                }
            };
          }
          if (powerPlay.id === 'hookshot' && state.tileForSelection) {
            const { tile } = state.tileForSelection;
            const newTile: Tile = {
              ...tile,
              id: `${tile.letter}-hookshot-${Math.random()}`,
              isDuplicate: true,
              points: tile.points * POWER_PLAY_VALUES.hookshotMultiplier, // v7.35: the twin is worth more
            };
      
            let newHand = [...state.hand];
            const emptySlotIndex = newHand.indexOf(null);
            
            if (emptySlotIndex !== -1) {
              newHand[emptySlotIndex] = newTile;
            }

            const { newHand: finalHand, newBag: finalBag } = gameUtils.handleDuplicateLetters(newHand, state.tileBag);
      
            return {
              ...state,
              hand: finalHand,
              tileBag: finalBag,
              modalContent: null,
              isPaused: false,
              tileForSelection: null,
              gameState: {
                ...gameState,
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                powerPlayToActivate: null,
              }
            };
          }
          if (powerPlay.id === 'cassiesClue' && option?.tilesToDiscard) {
            let newHand = [...state.hand];
            const newTiles = ['C', 'A', 'T'].map(l => gameUtils.createTile(l));

            option.tilesToDiscard.forEach((item: { originalIndex: number}) => {
                newHand[item.originalIndex] = null;
            });
      
            newTiles.forEach(tile => {
                const emptyIndex = newHand.findIndex(slot => slot === null);
                if (emptyIndex !== -1) {
                    newHand[emptyIndex] = tile;
                }
            });
            const changes = powerPlay.activate(state.gameState);
            const { newHand: finalHand, newBag: finalBag } = gameUtils.handleDuplicateLetters(newHand, state.tileBag);
            return {
              ...state,
              hand: finalHand,
              tileBag: finalBag,
              modalContent: null,
              isPaused: false,
              tilesToSwap: [],
              gameState: {
                  ...gameState,
                  ...changes,
                  availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                  powerPlayToActivate: null,
              }
            };
          }

          if (powerPlay.id === 'captainPlanet' && state.tileForSelection) {
            let newGameState = { ...state.gameState };
            const handCopy = [...state.hand];
            const tileIndex = state.tileForSelection.originalIndex;
            const picked = handCopy[tileIndex];
            if (picked) {
                handCopy[tileIndex] = { ...picked, tempPoints: CAPTAIN_PLANET_POINTS, tempPointsSource: powerPlay.name };
            }
            const changes = powerPlay.activate(state.gameState);
            const letter = picked?.letter ?? '?';
            newGameState.log = [...newGameState.log, {
                type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon,
                description: `Your ${letter} tile is worth ${CAPTAIN_PLANET_POINTS} points for your next word.`,
                scoreChange: 0, cumulativeScore: newGameState.score,
            } as EventLogEntry];
            newGameState.lastPowerPlayResult = { message: `🌎 The power is yours! ${letter} is worth ${CAPTAIN_PLANET_POINTS} points: play it in your next word!`, scoreChange: 0 };
            return {
                ...state,
                hand: handCopy,
                modalContent: null,
                isPaused: false,
                tileForSelection: null,
                gameState: {
                    ...changes,
                    ...newGameState,
                    availablePowerPlays: newGameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayToActivate: null,
                }
            };
          }

          if (powerPlay.id === 'moreThanMeets' && state.tileForSelection) {
            const { originalIndex } = state.tileForSelection;
            
            const randomComboTileData = gameUtils.shuffleArray(COMBO_TILES)[0];
            const newTile = gameUtils.createTile(randomComboTileData.letter);

            const newHand = [...state.hand];
            newHand[originalIndex] = newTile;
            
            const { newHand: finalHand, newBag: finalBag } = gameUtils.handleDuplicateLetters(newHand, state.tileBag);
            // v7.35: the first word played with the new combo tile scores a multiplier (armed until then).
            const comboBuff = { ...powerPlay, description: `Play your ${newTile.letter} tile: that word scores x${POWER_PLAY_VALUES.moreThanMeetsMultiplier}.` };
            
            return {
                ...state,
                hand: finalHand,
                tileBag: finalBag,
                modalContent: null,
                isPaused: false,
                tileForSelection: null,
                gameState: {
                    ...gameState,
                    activePowerPlays: { ...gameState.activePowerPlays, moreThanMeets: { tileId: newTile.id } },
                    activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== 'moreThanMeets'), comboBuff],
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayToActivate: null,
                }
            };
          }

          // Duck Hunt (Zapper, v7.29.1): the shot tile is replaced by a random one worth triple.
          if (powerPlay.id === 'duckHunt' && state.tileForSelection) {
              const { tile, originalIndex } = state.tileForSelection;
              const { newTiles, remainingBag } = gameUtils.drawTiles(1, gameUtils.shuffleArray([...state.tileBag, tile.letter]));
              const drawn = newTiles[0];
              const mult = POWER_PLAY_VALUES.zapperMultiplier;
              const newHand = [...state.hand];
              newHand[originalIndex] = { ...drawn, tempPoints: drawn.points * mult, tempPointsSource: powerPlay.name };
              const entry: EventLogEntry = { type: 'event', id: `pp-duckHunt-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon, description: `Shot '${tile.letter}': a '${drawn.letter}' worth ${drawn.points * mult} landed.`, scoreChange: 0, cumulativeScore: gameState.score };
              return {
                  ...state,
                  hand: newHand,
                  tileBag: remainingBag,
                  modalContent: outcome(powerPlay, `'${drawn.letter}' IS WORTH ${drawn.points * mult}`, `You shot the '${tile.letter}'. A '${drawn.letter}' landed in its place, worth ${mult}x (${drawn.points} → ${drawn.points * mult}) for your next word.`, 'win'),
                  isPaused: true,
                  tileForSelection: null,
                  gameState: {
                      ...gameState,
                      log: [...gameState.log, entry],
                      availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                      powerPlayToActivate: null,
                  }
              };
          }

          const changes = powerPlay.activate(state.gameState, option);
          return { 
              ...state,
              modalContent: null, 
              isPaused: false, 
              gameState: { 
                  ...gameState, 
                  ...changes, 
                  availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id), 
                  powerPlayToActivate: null,
              }
          };
        }
        
        case 'SELECT_TILE_TO_TRANSFORM': {
            return { ...state, tileToTransform: action.payload };
        }
        case 'COMPLETE_CHARM_ACTIVATION': {
            const { charm, option } = action.payload;
            if (charm.id === 'shapeshiftersTongue' && state.tileToTransform && option?.letter) {
                const { originalIndex } = state.tileToTransform;
                const newLetter = option.letter;

                // v7.35: the chosen letter's tile is worth more.
                const newTile = { ...gameUtils.createTile(newLetter), points: POWER_PLAY_VALUES.shapeshifterPoints };

                const newHand = [...state.hand];
                newHand[originalIndex] = newTile;

                const { newHand: finalHand, newBag: finalBag } = gameUtils.handleDuplicateLetters(newHand, state.tileBag);
                
                const newCharmUses = { ...gameState.charmUses, [charm.id]: (gameState.charmUses[charm.id] || 0) + 1 };

                return {
                    ...state,
                    hand: finalHand,
                    tileBag: finalBag,
                    modalContent: null,
                    isPaused: false,
                    tileToTransform: null,
                    gameState: {
                        ...gameState,
                        availableCharms: gameState.availableCharms.filter(c => c.id !== charm.id),
                        availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== charm.id),
                        charmUses: newCharmUses,
                    }
                };
            }
            // If something went wrong, just close the modal without changes.
            return { ...state, modalContent: null, isPaused: false, tileToTransform: null };
        }
        case 'ADD_TILE_TO_SWAP': {
            const max = state.modalContent?.data?.swapConfig?.max ?? 2;
            if(state.tilesToSwap.length >= max) return state;
            return {...state, tilesToSwap: [...state.tilesToSwap, { tile: action.payload.tile, originalIndex: action.payload.originalIndex }]};
        }
        case 'REMOVE_TILE_FROM_SWAP': {
            return {...state, tilesToSwap: state.tilesToSwap.filter(t => t.originalIndex !== action.payload.originalIndex)};
        }
        case 'EXECUTE_SWAP': {
            const powerPlay = state.modalContent?.data as PowerPlay | undefined;
            if (!powerPlay) return state; // Safety check

            const newPowerPlayUses = { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 };
            
            let newAvailablePowerPlays = [...gameState.availablePowerPlays];
            const isConsumed = newPowerPlayUses[powerPlay.id] >= (powerPlay.maxUses || 1);

            if (isConsumed) {
                newAvailablePowerPlays = gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id);
            }
            
            return {
                ...state,
                modalContent: null,
                isPaused: false,
                gameState: { 
                  ...gameState, 
                  availablePowerPlays: newAvailablePowerPlays, 
                  powerPlayToActivate: null,
                  powerPlayUses: newPowerPlayUses,
                },
                tilesToSwap: []
            }
        }

        // The run is over (v7.42): Last Words first (one untimed word from the final hand, once),
        // then the Game Over summary.
        case 'END_RUN': {
            // 🐷 Hamm's Piggy Bank (v7.73.1, the owner's call): a run that ends with him still whole
            // (the clock ran out) loses his savings. Smash him before time's up.
            let piggyLost = 0;
            if (state.gameState.activeCharms.some(c => c.id === 'hammPiggyBank')) {
                const gs0 = state.gameState;
                const lost = gs0.piggyBank ?? 0;
                piggyLost = lost;
                const entry: EventLogEntry = { type: 'event', id: `piggy-lost-${Date.now()}`, name: "Hamm's Piggy Bank", icon: '🐷',
                    description: `Time ran out before you smashed Hamm: ${lost.toLocaleString()} in savings lost.`, scoreChange: 0, cumulativeScore: gs0.score };
                state = { ...state, gameState: { ...gs0, piggyBank: 0,
                    activeCharms: gs0.activeCharms.filter(c => c.id !== 'hammPiggyBank'),
                    activeBuffs: gs0.activeBuffs.filter(b => b.id !== 'hammPiggyBank'),
                    log: [...gs0.log, entry] } };
            }
            const tilesLeft = [...state.hand, ...state.buildRow.map(b => b?.tile ?? null)].filter(Boolean).length;
            if (state.gameState.lastWordsDone || tilesLeft < 3) return gameReducer(state, { type: 'GAME_OVER_INITIATED', payload: action.payload });
            const back = withBuildRowReturned(state);
            // The held tile joins the final hand.
            const held = state.gameState.holdTile ?? null;
            const freeSlot = back.hand.indexOf(null);
            const finalHand = held && freeSlot !== -1 ? back.hand.map((t, i) => (i === freeSlot ? held : t)) : back.hand;
            return {
                ...state, ...back, hand: finalHand,
                isPaused: true,
                modalQueue: [],
                gameState: { ...state.gameState, lastWordsDone: true, holdTile: held && freeSlot !== -1 ? null : held },
                // 💡 Final Jeopardy (v7.75.0): the category is dealt now and saved with the card, so a quit can't reroll it.
                modalContent: { type: 'last-words', title: 'Last Words', data: { reason: action.payload.reason, category: finalCategoryDeal(), ...(piggyLost > 0 ? { piggyLost } : {}) } },
            };
        }

        // Phoenix Down: the run just ended; offer (once) to keep it going for Credits.
        case 'OFFER_CONTINUE':
            return {
                ...state,
                isPaused: true,
                modalQueue: [],
                gameState: { ...state.gameState, continueOffered: true },
                modalContent: { type: 'continue-offer', title: PHOENIX_DOWN.name, data: { reason: action.payload.reason } },
            };

        case 'ACCEPT_CONTINUE': {
            if (state.modalContent?.type !== 'continue-offer') return state;
            const gs = state.gameState;
            const reason: 'strikes' | 'time' = state.modalContent?.data?.reason === 'strikes' ? 'strikes' : 'time';
            const time = Math.max(state.time ?? 0, PHOENIX_DOWN.seconds);
            return {
                ...state,
                time,
                modalContent: null,
                isPaused: false,
                gameState: {
                    ...gs,
                    // The charm burns up: its slot is free again.
                    activeCharms: gs.activeCharms.filter(c => c.id !== PHOENIX_DOWN.id),
                    activeBuffs: gs.activeBuffs.filter(b => b.id !== PHOENIX_DOWN.id),
                    charmUpgrades: (gs.charmUpgrades ?? []).filter(id => id !== PHOENIX_DOWN.id),
                    strikes: 0,
                    continued: true,
                    log: [...gs.log, {
                        type: 'event', id: `phoenix-down-${Date.now()}`, name: PHOENIX_DOWN.name, icon: PHOENIX_DOWN.icon,
                        description: `${reason === 'strikes' ? 'Struck out' : 'Out of time'}, then rose again for ${PHOENIX_DOWN.cost} Credits: strikes wiped, ${time} seconds on the clock.`,
                        scoreChange: 0, cumulativeScore: gs.score,
                    } as EventLogEntry],
                },
            };
        }

        case 'GAME_OVER_INITIATED': {
            const { reason, word, lastWords } = action.payload;
            let title = "GAME OVER";
            let content: React.ReactNode;
            const finalGameState = { ...state.gameState, endReason: reason, playMs: state.playMs ?? 0 };

            if (finalGameState.activePowerPlays.sonicSpeed) {
                delete finalGameState.activePowerPlays.sonicSpeed;
                finalGameState.activeBuffs = finalGameState.activeBuffs.filter(b => b.id !== 'sonicSpeed');
            }
            
            const finalHandLetters = state.hand.filter((t): t is Tile => t !== null).map(t => t.letter);
            const gameOverLogEntry: GameOverLogEntry = {
                type: 'game_over',
                id: `game-over-${Date.now()}`,
                reason: reason,
                finalHand: finalHandLetters,
                activeBuffs: finalGameState.activeBuffs.map(b => ({ name: b.name, icon: b.icon })),
                cumulativeScore: finalGameState.score,
            };
            // A boss still on the board when the run ends: say how the fight stood (v7.44.7).
            const openFight = finalGameState.boss;
            const openBoss = openFight ? bossById(openFight.id) : undefined;
            if (openFight && openBoss) {
                finalGameState.log = [...finalGameState.log, {
                    type: 'event', id: `boss-unfinished-${openBoss.id}-${Date.now()}`, name: `${openBoss.name} was still standing`, icon: openBoss.icon,
                    description: `The run ended mid-fight: ${openFight.hits}/${bossHitsToWin(finalGameState, openBoss)} hits, ${openFight.wordsLeft} ${openFight.wordsLeft === 1 ? 'word' : 'words'} left.`,
                    scoreChange: 0, cumulativeScore: finalGameState.score,
                } as EventLogEntry];
            }
            finalGameState.log = [...finalGameState.log, gameOverLogEntry];
            
            if (reason === 'strikes') {
                title = "☠️ Three Strikes, You're Out! ☠️";
                if (word) {
                    content = (
                        <>
                            <p className="my-4 text-slate-200">The oracles found a word you missed, sealing your fate.</p>
                            <p className="font-bold text-red-400">Final Strike Word: <span className="text-2xl font-digital">{word}</span></p>
                        </>
                    );
                } else {
                    content = (
                        <>
                            <p className="my-4 text-slate-200">"Looks like your luck ran out. The house always wins. Or in this case, the dictionary. Better luck next time, pal."</p>
                        </>
                    );
                }
            } else { // time
                title = "⏰ Time's Up! ⏰";
                content = (
                    <>
                        <p className="my-4 text-slate-200">"It seems the clock was not on your side. Like sand through the hourglass, so are the points of our lives. Or something dramatic like that."</p>
                    </>
                );
            }
            
            return {
                ...state,
                gameState: finalGameState,
                isPaused: true,
                modalContent: {
                    type: 'game-over-summary',
                    title,
                    content: content,
                    // v8.3.0: RunOverCard renders from this (the content above stays for anything that reads it).
                    data: { ending: { reason, ...(word ? { strikeWord: word } : {}), ...(lastWords ? { lastWords } : {}) } satisfies RunEnding },
                }
            };
        }
        
        default: return state;
    }
}

export const GameScreen: React.FC<GameScreenProps> = ({ playerName, onGameOver, onSaveGame, onLeaveRun, isResuming, onTimeLow, onGoldenRoundChange, onBossRoundChange, onScoreUpdate, onLexCoinChange, tileClass, powerWord, daily = null, lexCoins = 0 }) => {
    // A Daily Run saves to its own slot, so a regular run can't wipe an unfinished daily attempt.
    const saveSlot = daily ? STORAGE_KEYS.savedDailyGame : STORAGE_KEYS.savedGame;
    // v7.85.0: the score the last word really earned, popped on the stage after submit.
    const [landed, setLanded] = useState<{ word: string; total: number; base: number; key: number; tiles?: number; lines?: { name: string; d: string }[] } | null>(null);
    // v7.94.0 (the owner's call): the clock waits while the score counts up after a word.
    const [tallying, setTallying] = useState(false);
    // v8.23.0: a first-time spotlight on a board element holds the clock for a moment.
    const [spotlit, setSpotlit] = useState(false);
    // v7.67.5: only the newest open copy of the game may write this save slot. The owner found an
    // old run coming back on Continue: a second window (the app and a browser tab, or one left in
    // the background) still had the old run open, and its auto-save wrote it over the new run every
    // few seconds. Each GameScreen claims the slot when it opens; a copy that loses the claim stops
    // saving and shows a card that sends it back to the start screen.
    const ownerKey = daily ? STORAGE_KEYS.savedDailyGameOwner : STORAGE_KEYS.savedGameOwner;
    const instanceId = React.useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).current;
    React.useState(() => { storage.setString(ownerKey, instanceId); return null; }); // claim before any save
    const ownsSave = () => { const owner = storage.getString(ownerKey); return !owner || owner === instanceId; };
    const [lostSave, setLostSave] = React.useState(false);
    const [endingRun, setEndingRun] = React.useState(false);
    const leaving = React.useRef(false);
    // Stop using the daily's seeded tile luck once this run leaves the screen.
    useEffect(() => () => gameUtils.setTileStream(null), []);
    // Bones: load other players' fallen runs in the background (no ghosts if it fails).
    useEffect(() => { void refreshBones(); }, []);
    
    /**
     * A robust safeguard to ensure the hand state is always a valid, renderable array.
     * Prevents crashes from corrupted data generated by complex game logic.
     * @param hand The potentially corrupted hand array.
     * @returns A clean, valid hand array of the correct size.
     */
    const sanitizeHand = (hand: (Tile | null)[] | undefined | null): (Tile | null)[] => {
        const potentiallyCorruptedHand = Array.isArray(hand) ? hand : [];
        
        const cleanedHand = potentiallyCorruptedHand.map(tile => 
            (tile && typeof tile === 'object' && tile.id && tile.letter) ? tile : null
        );

        const finalHand = Array(RACK_SIZE).fill(null);
        for (let i = 0; i < RACK_SIZE; i++) {
            if (i < cleanedHand.length) {
                finalHand[i] = cleanedHand[i];
            }
        }
        return finalHand;
    };

    const [state, dispatch] = useReducer(gameReducer, screenInitialState, (initialArg) => {
    if (isResuming) {
        const savedData = storage.getJSON<any>(saveSlot, null);
        if (savedData) {
            try {
                // We need to ensure transient state like isLoading is reset on resume.
                savedData.gameScreenState.isLoading = false;
                savedData.gameScreenState.loadingMessage = null;
                savedData.gameScreenState.highlightedTileIds = { first: null, rest: [] }; // Reset this non-persistent state
                savedData.gameScreenState.longWordBonusNotified = false; // Also reset this
                savedData.gameScreenState.timeGain = undefined; // Don't replay the last +Ns flash
                // Rehydrate sets
                if(savedData.gameScreenState.gameState.duckHuntComboState.streakLetters) {
                    savedData.gameScreenState.gameState.duckHuntComboState.streakLetters = new Set(savedData.gameScreenState.gameState.duckHuntComboState.streakLetters);
                }
                // Migration logic for Groundhog's Day
                if (savedData.gameScreenState.gameState.groundhogDayCharges === undefined) {
                    const charmIsActiveInList = savedData.gameScreenState.gameState.activeCharms.some((c: Charm) => c.id === 'groundhogsDay');
                    savedData.gameScreenState.gameState.groundhogDayCharges = charmIsActiveInList ? 1 : 0;
                }
                // Sanitize the hand on resume just in case it was saved in a bad state
                savedData.gameScreenState.hand = sanitizeHand(savedData.gameScreenState.hand);
                savedData.gameScreenState.gameState = rehydratePowerUps(savedData.gameScreenState.gameState);
                // Pop-ups saved mid-choice (a charm or PowerPlay offer) get their item definitions back.
                savedData.gameScreenState.modalContent = rehydrateModal(savedData.gameScreenState.modalContent ?? null);
                savedData.gameScreenState.modalQueue = (savedData.gameScreenState.modalQueue ?? []).map(rehydrateModal).filter(Boolean);
                savedData.gameScreenState.resumeCountdown = RESUME_COUNTDOWN;
                savedData.gameScreenState.isPaused = true;
                // A resumed Daily Run continues the day's tile sequence where it was saved.
                const savedDaily = savedData.gameScreenState.gameState.daily;
                gameUtils.setTileStream(savedDaily ? seededStream(savedDaily.rng ?? savedDaily.seed) : null);
                return savedData.gameScreenState;
            } catch (e) {
                console.error("Error parsing saved game. Starting fresh.", e);
                storage.remove(saveSlot);
            }
        }
    }
    return createScreenInitialState();
  });
  const { gameState, time, hand, buildRow, tileBag, message, isPaused, isLoading, modalContent, tilesToSwap, lastTurnState, longWordBonusNotified, tileToTransform } = state;
  // Latest real play time, for Pop Quiz's timing inside the submit callback.
  const quizMsRef = React.useRef(0);
  quizMsRef.current = state.quizMs ?? 0;
  const isChallengeLock = gameState.challengeActive;
  // The clock stops while the app is in the background so switching apps never costs a run.
  const isVisible = useDocumentVisible();

  // LEX coin milestones: report every new high score, whatever raised it (words, PowerPlays,
  // bonuses). Tracking the run's highest score means undoing a turn can't earn a coin twice.
  const highestScoreRef = React.useRef(gameState.score);
  useEffect(() => {
      if (gameState.score > highestScoreRef.current) {
          onScoreUpdate(highestScoreRef.current, gameState.score);
          highestScoreRef.current = gameState.score;
      }
  }, [gameState.score, onScoreUpdate]);
  const [isMuted, setIsMuted] = useState(soundService.getMuteState());

  // Daily missions: every run gets an id (kept in saves) so "in one run" missions can tell runs apart.
  const fallbackRunId = React.useRef(`run-${Date.now()}`);
  const runKey = gameState.runId ?? fallbackRunId.current;
  useEffect(() => {
      if (!gameState.runId) dispatch({ type: 'UPDATE_GAME_STATE', payload: { runId: fallbackRunId.current } });
  }, [gameState.runId]);
  const trackMission = useCallback((event: MissionEvent) => {
      const payout = recordMissionEvent(event, runKey);
      if (payout.total <= 0) return;
      const [first] = payout.completed;
      const label = payout.completed.length === 1
          ? `✅ Mission complete: ${first.template.text}! +${payout.total} 🪙`
          : payout.completed.length > 1
              ? `✅ ${payout.completed.length} missions complete! +${payout.total} 🪙`
              : `🧹 Daily sweep! +${payout.total} 🪙`;
      onLexCoinChange(payout.total, payout.sweepBonus && payout.completed.length ? `${label} 🧹 Daily sweep!` : label);
  }, [runKey, onLexCoinChange]);
  
  const wordFromBuildRow = useMemo(() => (buildRow ?? []).filter(i => i).map(item => item!.tile.letter).join(''), [buildRow]);
  const totalWords = useMemo(() => (gameState?.log ?? []).filter(e => e.type === 'word' && e.status === 'valid').length, [gameState?.log]);


  useEffect(() => {
    // v7.83.0: no toast here any more: the stage's live payoff shows the length bonus, and the toast sat
    // over the tiles and SUBMIT while the player was still spelling.
    if ((wordFromBuildRow?.length ?? 0) >= 5 && !longWordBonusNotified) {
        dispatch({ type: 'SET_LONG_WORD_BONUS_NOTIFIED', payload: true });
    } else if ((wordFromBuildRow?.length ?? 0) < 5 && longWordBonusNotified) {
        dispatch({ type: 'SET_LONG_WORD_BONUS_NOTIFIED', payload: false });
    }
  }, [wordFromBuildRow, longWordBonusNotified]);

  useEffect(() => {
    onGoldenRoundChange(gameState?.roundType === 'golden');
  }, [gameState?.roundType, onGoldenRoundChange]);

  useEffect(() => {
    onBossRoundChange?.(!!gameState?.boss && gameState.roundType !== 'golden');
  }, [gameState?.boss, gameState?.roundType, onBossRoundChange]);


  const handleMuteToggle = () => {
    soundService.initialize();
    const newMuteState = soundService.toggleMute();
    setIsMuted(newMuteState);
  };

  const showMessage = useCallback((text: string, duration = 3000) => {
    dispatch({ type: 'SET_MESSAGE', payload: text });
    setTimeout(() => dispatch({ type: 'CLEAR_MESSAGE', payload: text }), duration);
  }, []);

  const applyMutation = useCallback((tiles: Tile[], isForGoldenRound = false): Tile[] => {
    if (isForGoldenRound) {
        return tiles;
    }

    let newTiles = [...tiles]; // Work on a copy

    if (gameState?.activePowerPlays?.treehouseOfHorror) {
        newTiles = newTiles.map((tile): Tile | null => tile ? { ...tile, tempPoints: Math.floor(Math.random() * 10) + 1, tempPointsSource: TREEHOUSE_NAME } : null).filter((t): t is Tile => t !== null);
    }

    const mutationActive = gameState?.activePowerPlays?.mutationProtocol && gameState.activePowerPlays.mutationProtocol.rounds >= 1;
    
    if (mutationActive) {
        // Guarantee one super tile
        const nonSuperTileIndices = newTiles
            .map((tile, index) => (tile && !tile.isSuper ? index : -1))
            .filter(index => index !== -1);

        if (nonSuperTileIndices.length > 0) {
            const randomIndexToMutate = nonSuperTileIndices[Math.floor(Math.random() * nonSuperTileIndices.length)];
            newTiles[randomIndexToMutate] = { ...newTiles[randomIndexToMutate]!, isSuper: true };
            showMessage("✨ Super Tile Guaranteed! ✨", 1500);
            soundService.playPowerUp();
        }
        return newTiles;
    }

    // Base 1% random mutation if power-up is not active
    let tileWasMutated = false;
    const mutatedTiles = newTiles.map(tile => {
        if (tile && !tile.isSuper && Math.random() < 0.01) { // 1% base chance
            tileWasMutated = true;
            return { ...tile, isSuper: true };
        }
        return tile;
    });

    if (tileWasMutated) {
        showMessage("✨ Super Tile Created! ✨", 1500);
        soundService.playPowerUp();
    }
    
    return mutatedTiles;
  }, [gameState?.activePowerPlays?.mutationProtocol, gameState?.activePowerPlays?.treehouseOfHorror, showMessage]);

  useEffect(() => {
    // This effect is specifically for the Power Surge Ready notification
    if (gameState?.powerSurgeProgress === 4) {
      soundService.playPowerSurgeReady();
      showMessage("⚡ COMBO READY! Next word x2 score!", 2500);
    }
  }, [gameState?.powerSurgeProgress, showMessage]);

  const handleStartNextRound = useCallback(() => {
    dispatch({ type: 'START_NEXT_ROUND' });
  }, []);

  const handleShowMilestoneInfo = useCallback((milestone: Milestone) => {
    soundService.playModalOpen();
    dispatch({
        type: 'SET_MODAL_CONTENT',
        payload: {
            type: 'milestone-info',
            title: milestone.name,
            data: milestone,
        }
    });
  }, []);

  const handleShowEventLog = useCallback(() => {
      soundService.playModalOpen();
      dispatch({
          type: 'SET_MODAL_CONTENT',
          payload: {
              type: 'event-log',
              title: 'Event Log',
          }
      });
  }, []);

    const resetRound = useCallback((currentGameState: GameState, currentHand: (Tile | null)[], currentBuildRow: ({tile: Tile, originalIndex: number} | null)[], currentTileBag: string[]) => {
    const allTiles = [...currentHand.filter((t): t is Tile => t !== null), ...currentBuildRow.filter(i => i).map(item => item!.tile)];
    let { hand: newHandTiles, tileBag: finalBag } = gameUtils.dealNewHand(currentTileBag, allTiles, currentGameState.roundType === 'golden');
    
    newHandTiles = applyMutation(newHandTiles, currentGameState.roundType === 'golden');

    const paddedHand = Array(RACK_SIZE).fill(null);
    newHandTiles.forEach((tile, i) => paddedHand[i] = tile);

    const { newHand: finalHand, newBag: processedBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, finalBag, currentGameState.roundType === 'golden');
    if (balancingMessage) {
        showMessage(balancingMessage, 1500);
    }

    dispatch({ type: 'RESET_ROUND', payload: { hand: sanitizeHand(finalHand), tileBag: processedBag } });
  }, [showMessage, applyMutation]);

  /** Ends a Golden Round without a scoring word (invalid word or its clock ran out). */
  const endGoldenRound = useCallback((message: string) => {
    soundService.playInvalidWord();
    sendStat({ type: 'golden', level: levelFor(totalWords), score: 0, tile: false, ok: false });
    showMessage(message, 3000);

    const updatedGameState = {
        ...gameState,
        roundType: 'normal' as const,
        // v7.60.0: a missed Golden Round doesn't raise the next target (only a played one does).
        goldenTileId: null,
        ...afterGoldenRound(gameState, false),
    };

    // Dispatch the state update first so resetRound deals a normal hand and restores the time bank.
    dispatch({ type: 'UPDATE_GAME_STATE', payload: updatedGameState });
    resetRound(updatedGameState, hand, buildRow, tileBag);
  }, [gameState, hand, buildRow, tileBag, resetRound, showMessage, totalWords]);

  const maxStrikes = useMemo(() => maxStrikesFor(gameState), [gameState?.charmUses, gameState?.activeCharms]);

  // Auto-save: the run is written to the save slot after every word, whenever a pop-up opens or
  // closes, every few seconds, and the moment the game leaves the screen (app switcher, lock,
  // another app). A run lost to an accidental swipe comes back with Resume. Once the run is
  // over the save is cleared instead, so a finished run can't be resumed.
  const autoSave = React.useRef<() => void>(() => {});
  autoSave.current = () => {
      if (!state.gameState || state.isLoading || (state.resumeCountdown ?? 0) > 0 || leaving.current) return;
      if (!ownsSave()) { leaving.current = true; setLostSave(true); dispatch({ type: 'PAUSE_GAME' }); return; }
      if (state.gameState.log.some(e => e.type === 'game_over') || state.modalContent?.type === 'game-over-summary') {
          storage.remove(saveSlot);
          return;
      }
      storage.setJSON(saveSlot, { playerName, savedAt: Date.now(), gameScreenState: withDailyStream(savableScreenState(state)) });
  };
  useEffect(() => { autoSave.current(); }, [state.gameState?.log.length, state.gameState?.strikes, state.modalContent, state.awaitingNextRound]);
  // v8.9.1: the scored Daily's try is used by its first word (valid or not), not by starting the run.
  const dailyPlayed = !!daily && !daily.practice && !!state.gameState?.log.some(e => e.type === 'word');
  useEffect(() => { if (dailyPlayed && daily) markScoredRunPlayed(daily.key); }, [dailyPlayed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
      const saveNow = () => autoSave.current();
      const onHide = () => { if (document.visibilityState === 'hidden') saveNow(); else if (!ownsSave() && !leaving.current) { leaving.current = true; setLostSave(true); dispatch({ type: 'PAUSE_GAME' }); } };
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', saveNow);
      const every = setInterval(saveNow, 5000);
      return () => {
          document.removeEventListener('visibilitychange', onHide);
          window.removeEventListener('pagehide', saveNow);
          clearInterval(every);
      };
  }, []);

  // A resumed run counts down 3-2-1 before the clock starts again.
  useEffect(() => {
      if (!state.resumeCountdown) return;
      const t = setTimeout(() => dispatch({ type: 'RESUME_COUNTDOWN_TICK' }), 1000);
      return () => clearTimeout(t);
  }, [state.resumeCountdown]);

  // Back gesture guard (Android edge swipe, browser back): stay in the run and ask first.
  useEffect(() => {
      history.pushState({ wordNerdRun: true }, '');
      const onBack = () => {
          autoSave.current();
          history.pushState({ wordNerdRun: true }, '');
          dispatch({ type: 'SHOW_SAVE_MODAL' });
      };
      window.addEventListener('popstate', onBack);
      return () => window.removeEventListener('popstate', onBack);
  }, []);

  // 🎵 Event music (v7.77.0, the owner's ask): the Golden Round and boss fights get their own track,
  // then the player's own comes back. Not over the end of a run, and never once the screen is gone.
  // The Sound panel's switch is read by the music service, so turning it off takes effect at once.
  const runEnding = state.modalContent?.type === 'last-words' || state.modalContent?.type === 'game-over-summary' || state.modalContent?.type === 'continue-offer';
  const eventTrack = runEnding ? null : gameState?.roundType === 'golden' ? 'eventGolden' : gameState?.boss ? 'eventBoss' : null;
  useEffect(() => { musicService.setEvent(eventTrack); }, [eventTrack]);
  useEffect(() => () => musicService.setEvent(null), []);

  // 👓 Where's Waldo? (a charm): each new hand, one tile that starts a playable word glows.
  const waldoOn = !!gameState?.activeCharms?.some(c => c.id === 'wheresWaldo');
  const handKey = (state.hand ?? []).map(t => t?.id ?? '-').join(',');
  useEffect(() => {
      if (!waldoOn || state.highlightedTileIds.first || state.gameState?.roundType === 'golden') return;
      const tiles = (state.hand ?? []).filter((t): t is Tile => t !== null);
      if (tiles.length < 3) return;
      let cancelled = false;
      dictionaryService.findPlayableWord(tiles.map(t => t.letter), { minLength: 3 }).then(word => {
          if (cancelled || !word) return;
          const first = assignTilesToWord(word.toUpperCase(), tiles.map(t => t.letter))?.[0];
          if (first !== undefined) dispatch({ type: 'SET_HIGHLIGHTED_TILES', payload: { first: tiles[first].id, rest: [] } });
      });
      return () => { cancelled = true; };
  }, [waldoOn, handKey]);
  const isStrikeChallenge = useMemo(() => (gameState?.challengeCount ?? 0) <= 0, [gameState?.challengeCount]);
  const strikesRemaining = useMemo(() => maxStrikes - (gameState?.strikes ?? 0), [maxStrikes, gameState?.strikes]);


  // Power word hint (v7.41): the tiles in play (hand + word row) can spell a power word that's
  // ready to fire. One hint a level; the chip stays while those tiles can still spell it.
  const tilesInPlay = useMemo(() => [
      ...(hand ?? []).filter((t): t is Tile => !!t).map(t => t.letter),
      ...(buildRow ?? []).filter(Boolean).map(b => b!.tile.letter),
  ], [hand, buildRow]);
  const hintLevel = levelFor(totalWords);
  const powerHint = useMemo(
      () => (gameState?.roundType === 'golden' ? null : powerWordHintStands(gameState?.powerHint, tilesInPlay, gameState?.powerWordLevels, hintLevel)),
      [gameState?.powerHint, gameState?.powerWordLevels, gameState?.roundType, tilesInPlay, hintLevel]);
  useEffect(() => {
      if (!gameState || isLoading || isPaused || gameState.roundType === 'golden') return;
      if (gameState.powerHint?.level === hintLevel || tilesInPlay.length === 0) return;
      const found = findPowerWordHint(tilesInPlay, gameState.powerWordLevels, hintLevel);
      if (found) {
          dispatch({ type: 'UPDATE_GAME_STATE', payload: { powerHint: { level: hintLevel, id: found.id } } });
          sendStat({ type: 'pw_hint', power: found.effect, level: hintLevel });
      }
  }, [gameState, isLoading, isPaused, tilesInPlay, hintLevel]);
  // Heads-up cards (v7.91.0, the owner's ask: players never noticed the power word hint up at
  // the top of the board). The first time each shows up in a level, a small card says so and waits for OK;
  // closing it flashes the matching notice. Shown once a level each (gameState.headsUp), never mid-pop-up;
  // the power word card only the first time each power word shows up in a run (v8.19.2).
  useEffect(() => {
      if (!gameState || isLoading || isPaused || state.modalContent || (state.resumeCountdown ?? 0) > 0 || gameState.roundType === 'golden') return;
      const seen = gameState.headsUp ?? {};
      const level = runLevel(gameState);
      if (powerHint && seen.power !== hintLevel) {
          // v8.19.2 (the owner's call): the full card shows once per power word per run (`pw_<id>` in headsUp).
          // After that the same word only gets the yellow notice in the rail.
          const key = `pw_${powerHint.id}`;
          if (seen[key] !== undefined) { dispatch({ type: 'UPDATE_GAME_STATE', payload: { headsUp: { ...seen, power: hintLevel } } }); return; }
          // v7.97.0 (the owner's design): the card gives the whole clue and the choice in one step: light the
          // tiles for POWER_WORD_EFFECTS.lightSeconds, or find it yourself. Either answer closes it and play goes on.
          const info = powerWordInfo(powerHint.effect);
          dispatch({ type: 'UPDATE_GAME_STATE', payload: { headsUp: { ...seen, power: hintLevel, [key]: hintLevel } } });
          soundService.playModalOpen();
          dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'heads-up', title: 'Power word', data: { notice: 'power', icon: `⚡${powerHint.icon}`,
              headline: 'POWER WORD IN THIS HAND!',
              power: { prize: info.prize, length: powerHint.length, first: powerHint.first, cost: POWER_WORD_EFFECTS.lightSeconds },
              text: info.does } } });
      }
  }, [gameState, isLoading, isPaused, state.modalContent, state.resumeCountdown, powerHint, hintLevel]);
  // Skill Shot (v7.42): on the level's first word, one tile in the hand is lit. If the lit tile
  // leaves (a shuffle), another lights. The pick is seeded, so a Daily Run lights the same tile.
  // Only on a level reached in this run: a new run's opening hand never has one, and every run starts its streak at zero.
  const skillShotOpen = totalWords % GAMEPLAY.levels.wordsPerLevel === 0 && hintLevel >= SKILL_SHOT.fromLevel;
  const skillShotTileId = skillShotOpen && gameState?.skillShot?.level === hintLevel ? gameState.skillShot.tileId : '';
  useEffect(() => {
      if (!gameState || isLoading || isPaused || !skillShotOpen || gameState.roundType === 'golden') return;
      const tiles = [...(hand ?? []).filter((t): t is Tile => !!t), ...(buildRow ?? []).filter(Boolean).map(b => b!.tile)];
      if (tiles.length === 0) return;
      const shot = gameState.skillShot;
      if (shot?.level === hintLevel && (shot.tileId === '' || tiles.some(t => t.id === shot.tileId))) return;
      const sorted = [...tiles].sort((a, b) => a.id.localeCompare(b.id));
      const pick = sorted[Math.floor(gameUtils.dailyRank(gameState.runSeed, hintLevel * 131 + (gameState.shuffleCount ?? 0), 'skill-shot') * sorted.length)];
      dispatch({ type: 'UPDATE_GAME_STATE', payload: { skillShot: { level: hintLevel, tileId: pick.id, streak: shot?.streak ?? 0 } } });
      // The first couple of times a player meets a lit tile, a card explains it (once per level, never on a relight).
      if (shot?.level !== hintLevel) {
          const shown = Number(storage.getJSON<number>(playerKey(STORAGE_KEYS.skillShotTips), 0)) || 0;
          if (shown < SKILL_SHOT.introShows) {
              storage.setJSON(playerKey(STORAGE_KEYS.skillShotTips), shown + 1);
              dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'skill-intro', title: 'Skill Shot', data: { letter: pick.letter, points: pick.points } } });
          }
      }
  }, [gameState, isLoading, isPaused, skillShotOpen, hand, buildRow, hintLevel]);

  // Gem Tiles (v7.53.1): the first couple of times a player gets a gem, a card explains it. It waits
  // for any open pop-up and for the Skill Shot card (both can arrive on the same hand).
  const gemIntroSeen = useRef<string>('');
  useEffect(() => {
      if (!gameState || isLoading || isPaused || state.modalContent || (state.resumeCountdown ?? 0) > 0) return;
      if (skillShotOpen && gameState.skillShot?.level !== hintLevel) return;
      const gem = (hand ?? []).find((t): t is Tile => !!t && !!t.isGem);
      if (!gem || gemIntroSeen.current === gem.id) return;
      gemIntroSeen.current = gem.id;
      const shown = Number(storage.getJSON<number>(playerKey(STORAGE_KEYS.gemTips), 0)) || 0;
      if (shown >= GEM_INTRO_SHOWS) return;
      storage.setJSON(playerKey(STORAGE_KEYS.gemTips), shown + 1);
      dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'gem-intro', title: 'Gem Tile', data: { letter: gem.letter, points: gem.points, multiplier: gem.multiplier ?? 3 } } });
  }, [gameState, isLoading, isPaused, state.modalContent, state.resumeCountdown, hand, skillShotOpen, hintLevel]);

  // v7.96.0: first-time explainers for Genre Levels and each Collector's Tile (once per player each).
  useEffect(() => {
      if (!gameState || isLoading || isPaused || state.modalContent || (state.resumeCountdown ?? 0) > 0) return;
      const col = (hand ?? []).find((t): t is Tile => !!t && !!t.collector && !introSeen(`tile-${t.collector}`));
      if (col) {
          const info = collectorInfo(col.collector!)!;
          markIntro(`tile-${col.collector}`);
          soundService.playModalOpen();
          dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'heads-up', title: info.name, data: { icon: info.icon,
              headline: `YOUR ${info.name.toUpperCase()}!`,
              text: `${info.text} ${COLLECTOR_RULE}`,
              next: col.collector === 'static' ? 'Tap the 📺 tile in your hand to pick its letter.' : `It's the ${col.letter} with the ${info.icon} in the corner.` } } });
          return;
      }
      const g = GENRES.find(x => (gameState.genreStars?.[x.id] ?? 0) > 0);
      if (g && !introSeen('genres')) {
          markIntro('genres');
          soundService.playModalOpen();
          const stars = gameState.genreStars?.[g.id] ?? 0;
          dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'heads-up', title: 'Genre Levels', data: { icon: '🎬',
              headline: 'GENRE LEVELS!',
              text: `Your words have genres. ${g.icon} ${g.name} (words with ${g.rule}) is now ★${stars}: each of those words earns +${stars * (GENRE_VALUES.perStar[g.id] ?? 0)} points. Genres gain a ★ by playing them, or from a poster in the Video Store.`,
              next: 'Your 🎒 Gear shows every genre, its stars and how close the next one is.' } } });
      }
  }, [gameState, isLoading, isPaused, state.modalContent, state.resumeCountdown, hand]);

  const handlePowerHintInfo = useCallback(() => {
      if (!powerHint) return;
      soundService.playModalOpen();
      const info = powerWordInfo(powerHint.effect);
      dispatch({ type: 'SET_MODAL_CONTENT', payload: {
          type: 'info', title: `⚡ Power word in your hand`,
          content: `Power words are secret words that set off an effect instead of a bonus. One of them can be spelled from your tiles right now.\n\n🔤 It has ${powerHint.length} letters and starts with ${powerHint.first}.\n\n${powerHint.icon} ${info.does}\n\nFind it and play it. You get one hint like this per level.`,
      } });
  }, [powerHint]);

  /**
   * Phoenix Down: pay and play on, or let the run end the way it was going to. It answers only
   * the offer that's open, and only once: a second call (a double tap, a stale handler) is ignored,
   * so it can never charge twice or end a run that was just paid for.
   */
  const continueModal = state.modalContent?.type === 'continue-offer' ? state.modalContent : null;
  const continueModalRef = useRef(continueModal);
  continueModalRef.current = continueModal;
  const continueAnswered = useRef<ModalContent>(null);
  const handleContinueOffer = useCallback((accept: boolean) => {
    const offer = continueModalRef.current;
    if (!offer || continueAnswered.current === offer) return;
    continueAnswered.current = offer;
    const reason: 'strikes' | 'time' = offer.data?.reason === 'strikes' ? 'strikes' : 'time';
    const paid = accept && lexCoins >= PHOENIX_DOWN.cost;
    sendStat({ type: 'continue_offer', taken: paid, level: levelFor(totalWords), reason });
    if (paid) {
      onLexCoinChange(-PHOENIX_DOWN.cost);
      soundService.playMilestone();
      dispatch({ type: 'ACCEPT_CONTINUE' });
      return;
    }
    dispatch({ type: 'END_RUN', payload: { reason } });
  }, [lexCoins, onLexCoinChange, totalWords]);

  // v7.66.0: a run saved with the old Fork card open just closes it (the Fork is gone).
  useEffect(() => { if (state.modalContent?.type === 'fork' || state.modalContent?.type === 'triforce') handleCloseModal(); }, [state.modalContent]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Tick-Tock Croc: a clock was picked; pay what the croc rolled. */

  /**
   * Scratch-off ticket (v7.66.0): the player banked a prize (or hit a skull). A charm goes on through
   * CHOOSE_CHARM (the deal only offers charms with a slot open); everything else is SCRATCH_RESULT,
   * which also shows the outcome card.
   */
  const scratchAnswered = useRef<unknown>(null);
  const handleScratchDone = (prize: ScratchPrize | null) => {
    const card = state.modalContent;
    if (card?.type !== 'scratch' || scratchAnswered.current === card) return;
    scratchAnswered.current = card;
    if (prize?.kind === 'charm') {
        const charm = CHARMS_LIST.find(c => c.id === prize.id);
        if (charm && gameState.activeCharms.length < CHARM_SLOTS) dispatch({ type: 'CHOOSE_CHARM', payload: { charm, hand: hand ?? [], allOffered: [charm] } });
    }
    dispatch({ type: 'SCRATCH_RESULT', payload: { prize } });
  };

  // 📼 The Video Store (v7.96.0).
  const handleStoreRent = (index: number) => { soundService.playPowerUp(); dispatch({ type: 'STORE_RENT', payload: { index } }); };
  const handleStoreRestock = () => { soundService.playTileClick(); dispatch({ type: 'STORE_RESTOCK' }); };
  const handleStoreTradeIn = (charmId: string) => { soundService.playTileClick(); dispatch({ type: 'STORE_TRADE_IN', payload: { charmId } }); };
  const handleStoreUndoTrade = (line: number) => { soundService.playTileClick(); dispatch({ type: 'STORE_UNDO_TRADE', payload: { line } }); };
  const handleStoreLeave = () => {
    const card = state.modalContent;
    if (card?.type !== 'video-store' || card.data?.left) return;
    const lines = (card.data?.lines ?? []) as { t: string; d: number }[];
    sendStat({ type: 'store', level: Number(card.data?.level ?? 0), rented: ((card.data?.sold ?? []) as number[]).length,
        spent: -lines.filter(l => l.d < 0).reduce((a, l) => a + l.d, 0), back: lines.filter(l => l.d > 0).reduce((a, l) => a + l.d, 0),
        restocks: Number(card.data?.deal ?? 0), walked: lines.length === 0 });
    dispatch({ type: 'STORE_LEAVE' });
    handleCloseModal();
  };
  const handleStaticLetter = (letter: string) => {
    const card = state.modalContent;
    if (card?.type !== 'static-tile') return;
    dispatch({ type: 'SET_STATIC_LETTER', payload: { tileId: String(card.data?.tileId), letter } });
    dispatch({ type: 'CLOSE_MODAL' });
  };

  /**
   * Bones: the ghost's word was found (or not). A win opens a charm offer made of the fallen
   * player's charms, in the card's place, so closing it carries on like any offer.
   */
  const handleBonesDone = (word: string | null) => {
    if (state.modalContent?.type !== 'bones') return;
    const bone = state.modalContent.data?.bone as Bone | undefined;
    const charms = bone ? bone.charms.map(id => CHARMS_LIST.find(c => c.id === id)).filter((c): c is Charm => !!c && !gameState.activeCharms.some(a => a.id === c.id)) : [];
    sendStat({ type: 'bones', taken: !!word && charms.length > 0, level: levelFor(totalWords) });
    if (!bone || !word || charms.length === 0) { handleCloseModal(); return; }
    markLooted(bone.id);
    dispatch({ type: 'UPDATE_GAME_STATE', payload: {
        log: [...gameState.log, {
            type: 'event', id: `bones-${bone.id}`, name: `Bones: ${bone.name}`, icon: '👻',
            description: `Found ${bone.name}'s last hand on level ${bone.level} and spelled ${word}.`,
            scoreChange: 0, cumulativeScore: gameState.score,
        } as EventLogEntry],
    } });
    dispatch({ type: 'SET_MODAL_CONTENT', payload: {
        type: 'charm-selection', title: `👻 ${bone.name}'s charms`,
        content: `${word}! Take one of the charms ${bone.name} was carrying.`, data: charms,
    } });
  };

  /** Last Words: bank the parting word (if any), then the run ends. Answers the open card once. */
  const lastWordsModal = state.modalContent?.type === 'last-words' ? state.modalContent : null;
  const lastWordsRef = useRef(lastWordsModal);
  lastWordsRef.current = lastWordsModal;
  const lastWordsAnswered = useRef<ModalContent>(null);
  const handleLastWords = useCallback((r: { word: string; points: number } | null, info?: { fitWord?: string; timedOut?: boolean }) => {
    const card = lastWordsRef.current;
    if (!card || lastWordsAnswered.current === card) return;
    lastWordsAnswered.current = card;
    const reason: 'strikes' | 'time' = card.data?.reason === 'strikes' ? 'strikes' : 'time';
    let score = gameState.score;
    const log = [...gameState.log];
    if (r && r.points > 0) {
      score += r.points;
      log.push({ type: 'event', id: `last-words-${Date.now()}`, name: 'Last Words', icon: '🎤',
          description: `${r.word} as a parting shot, at x${LAST_WORDS.multiplier}: +${r.points} points.`,
          scoreChange: r.points, cumulativeScore: score } as EventLogEntry);
    }
    // 💡 Final Jeopardy (v7.75.0): the bet saved on the card wins if the last word fits the category.
    const bet = Number((card.data?.saved as Record<string, unknown> | undefined)?.fjBet) || 0;
    // v7.92.0: the category actually played is the one the card checked against the hand (fjCategory).
    const savedCat = (card.data?.saved as Record<string, unknown> | undefined)?.fjCategory;
    const category = FINAL_CATEGORIES[String(typeof savedCat === 'string' ? savedCat : card.data?.category ?? '')];
    let fjSummary: { bet: number; won: boolean; betChange: number; category: string } | undefined;
    if (bet > 0 && category) {
      const won = !!r && category.test(r.word);
      const change = finalJeopardyTotal(gameState.score, r?.points ?? 0, bet, won).betChange;
      fjSummary = { bet, won, betChange: change, category: category.label };
      score += change;
      log.push({ type: 'event', id: `final-jeopardy-${Date.now()}`, name: 'Final Jeopardy', icon: '💡',
          description: won ? `Bet ${bet.toLocaleString()} on ${category.label}: ${r!.word} fits. +${bet.toLocaleString()}.` : `Bet ${bet.toLocaleString()} on ${category.label}: ${r ? `${r.word} doesn't fit` : 'no last word'}. -${bet.toLocaleString()}.`,
          scoreChange: change, cumulativeScore: score } as EventLogEntry);
    }
    if (score !== gameState.score || log.length !== gameState.log.length) dispatch({ type: 'UPDATE_GAME_STATE', payload: { score, log } });
    // v8.3.0: the run-over card tells the whole Last Words / Final Jeopardy story in one place.
    const lastWords = { word: r?.word, points: r?.points ?? 0, total: score - gameState.score, ...(fjSummary ?? {}),
        ...(fjSummary && !fjSummary.won && info?.fitWord ? { fitWord: info.fitWord } : {}), ...(info?.timedOut ? { timedOut: true } : {}) };
    dispatch({ type: 'GAME_OVER_INITIATED', payload: { reason, lastWords } });
  }, [gameState]);

  const handleCloseModal = useCallback(() => {
    soundService.playUIClick();
    const lastModalType = state.modalContent?.type;
    const lastModalTitle = state.modalContent?.title || '';

    if (lastModalType === 'game-over-summary') {
        onGameOver(state.gameState);
        return;
    }
    
    const wasLastInQueue = state.modalQueue.length === 0;

    if (lastModalTitle === '❌ There was a word' || lastModalTitle === '❌ Strike Challenge Lost') {
        dispatch({ type: 'CLOSE_MODAL' });
        if (state.gameState.strikes < maxStrikes) {
            // Not game over yet, so reset the round.
            const allTiles = [...state.hand.filter((t): t is Tile => t !== null)];
            resetRound(state.gameState, allTiles, [], state.tileBag);
        }
        // If it is game over, the main timer useEffect will catch it now that the modal is closed.
        return;
    }

    if (lastModalTitle.includes('Groundhog’s Day')) {
        dispatch({ type: 'RESTART_ROUND_GROUNDHOG' });
        return;
    }

    if (lastModalTitle === CONTINUE_TITLE) {
      // A once-per-run rescue: the full seconds, outside the bonus-time rules.
      dispatch({ type: 'ADD_TIME', payload: TIME_BONUS.continueScreen });
      dispatch({ type: 'CLOSE_MODAL' });
      return;
    }

    if (lastModalTitle.includes('Everybody Chill')) {
      dispatch({ type: 'ADD_TIME', payload: powerPlaySeconds(TIME_BONUS.rescue) });
      dispatch({ type: 'CLOSE_MODAL' });
      return;
    }

    dispatch({ type: 'CLOSE_MODAL' });

    const postWordModals = POST_WORD_MODALS;
    const afterAWord = state.awaitingNextRound || lastModalTitle.includes('Sonic Speed');
    if (afterAWord && wasLastInQueue && lastModalType && (postWordModals.includes(lastModalType) || lastModalTitle.includes('Sonic Speed')) && lastModalTitle !== '❌ Strike Challenge Lost') {
        if (state.gameState.roundType === 'normal') {
            handleStartNextRound();
        }
    }
  }, [state.modalContent, state.modalQueue, state.gameState, state.awaitingNextRound, handleStartNextRound, onGameOver, state.hand, state.tileBag, maxStrikes, resetRound]);
  // 🐊 Tick-Tock Croc (v8.24.0): pay the picked pad, then close the card (no second "You got" card).
  const handleCrocPick = (picked: number) => { if (state.modalContent?.type !== 'croc') return; dispatch({ type: 'CROC_RESULT', payload: { picked } }); handleCloseModal(); };


  // v7.66.2 (the owner's call): no pop-up closes on its own any more. Every card with a Continue
  // button waits for the player to tap it; quick results used to vanish after 2-3 seconds, before
  // they could be read. (`autoClose` on old cards and saves is ignored.)


  const initialDeal = useCallback(() => {
    // A Daily Run deals from the day's seed: the same bag, offers and bosses for everyone.
    gameUtils.setTileStream(daily ? seededStream(daily.seed) : null);
    if (daily) dispatch({ type: 'UPDATE_GAME_STATE', payload: { daily: { ...daily }, runSeed: daily.seed } });
    let bag = gameUtils.createTileBag();
    let { hand: newHand, tileBag: newBag } = gameUtils.dealNewHand(bag);

    newHand = applyMutation(newHand);

    const paddedHand = Array(RACK_SIZE).fill(null);
    newHand.forEach((tile, i) => paddedHand[i] = tile);
    
    const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, newBag);
    if (balancingMessage) {
        showMessage(balancingMessage, 1500);
    }
    
    dispatch({ type: 'SET_HAND_AND_BAG', payload: { hand: sanitizeHand(finalHand), tileBag: finalBag } });

    // Head Start (v7.42): extra starting seconds after early endings. Not on the scored Daily Run.
    const head = daily && !daily.practice ? 0 : headStartSeconds();
    if (head > 0) {
        dispatch({ type: 'ADD_TIME', payload: head });
        dispatch({ type: 'UPDATE_GAME_STATE', payload: { headStart: head } });
    }
  }, [showMessage, applyMutation, daily]);

  // Whether this game was resumed is decided once, when the screen mounts. Reacting to later
  // changes of the prop used to deal a fresh hand over a resumed game.
  const resumedOnMount = React.useRef(isResuming).current;

  useEffect(() => {
    dispatch({ type: 'SET_IS_LOADING', payload: true });
    if (resumedOnMount) {
        // State is already loaded by reducer initializer.
        // We can show a welcome message.
        showMessage(`Welcome back, ${playerName}!`, 2500);
    } else {
        // This is a new game, deal the initial hand.
        initialDeal();
    }
    dispatch({ type: 'SET_IS_LOADING', payload: false });
    // Run once per mounted game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // This effect is dedicated to notifying the parent about the time status.
    const isLow = (time ?? 0) > 0 && (time ?? 0) <= 3 && !isPaused && !isLoading;
    onTimeLow(isLow);
  }, [time, isPaused, isLoading, onTimeLow]);

  useEffect(() => {
    if (state.modalContent?.title === 'Sonic Speed Activated!') {
      const timerId = setTimeout(() => {
        if (state.modalContent?.title === 'Sonic Speed Activated!') {
          dispatch({ type: 'CLOSE_MODAL' });
        }
      }, 2000);
      return () => clearTimeout(timerId);
    }
  }, [state.modalContent, dispatch]);
  
  // Real time already spent toward the next clock tick, kept across restarts of the clock effect below.
  const tickCarry = useRef(0);
  useEffect(() => {
      // Apply guards for pause, load, a backgrounded app, or special rounds/power-ups that stop time.
      if (!isVisible || isPaused || tallying || spotlit || isLoading || (state.resumeCountdown ?? 0) > 0 || gameState?.activePowerPlays?.leafOnTheWind) return;

      // Phoenix Down: the continue card opens only for a player holding the charm (once a run).
      const continueOpen = !gameState?.continueOffered && !(gameState?.daily && !gameState.daily.practice)
          && (gameState?.activeCharms ?? []).some(c => c.id === PHOENIX_DOWN.id);

      // First, check for game-ending strike condition.
      if ((gameState?.strikes ?? 0) >= maxStrikes) {
          soundService.playInvalidWord();
          dispatch({ type: continueOpen ? 'OFFER_CONTINUE' : 'END_RUN', payload: { reason: 'strikes' } });
          return;
      }

      // CTU Safe House (v7.67): once a level, the clock dropping under the line pays charm time.
      if (gameState && (time ?? 0) > 0 && (time ?? 0) < TIME_BONUS.ctuSafeHouseBelow && gameState.roundType !== 'golden'
          && gameState.activeCharms.some(c => c.id === 'ctuSafeHouse') && gameState.ctuLevel !== runLevel(gameState)) {
          const gained = bonusTime(TIME_BONUS.ctuSafeHouse, time ?? 0, runLevel(gameState));
          dispatch({ type: 'CTU_RESCUE' });
          showMessage(`🏠 CTU Safe House! Jack pulled you out: +${Math.round(gained)} seconds.`, 3000);
          soundService.playPowerUp();
          return;
      }

      // The rest of the timer logic runs only if time is not paused.
      if ((time ?? 0) <= 0) {
          // A Golden Round running out of time just ends the Golden Round; the bank comes back.
          if (gameState?.roundType === 'golden') {
              endGoldenRound("Time's up! Golden Round over.");
              return;
          }
          
          // 🥶 Demolition Man (v8.25.0): seconds on ice thaw by themselves when the clock hits 0.
          if (gameState?.activePowerPlays?.demolitionMan) {
              dispatch({ type: 'DEMOLITION_THAW', payload: { auto: true } });
              soundService.playMilestone();
              return;
          }
          // Deep Freeze (PowerPlay) check first
          if (gameState?.activePowerPlays?.deepFreeze) {
              dispatch({ type: 'PAUSE_GAME' });
              const { deepFreeze, ...remainingPowerPlays } = gameState.activePowerPlays;
              dispatch({
                  type: 'UPDATE_GAME_STATE',
                  payload: {
                      activePowerPlays: remainingPowerPlays,
                      activeBuffs: (gameState?.activeBuffs ?? []).filter(b => b.id !== 'deepFreeze'),
                  }
              });
              dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'info', title: '❄️ Everybody Chill! ❄️', content: 'Time froze solid. You get 10 bonus seconds. Make them count!' }});
              soundService.playMilestone();
              return;
          }

          // Groundhog's Day Check SECOND
          if ((gameState?.groundhogDayCharges ?? 0) > 0 && (gameState?.wordsThisRound ?? 0) === 0) {
              dispatch({ type: 'PAUSE_GAME' });
              
              const newCharges = gameState.groundhogDayCharges - 1;
              let payload: Partial<GameState> = { groundhogDayCharges: newCharges };
              
              if (newCharges === 0) {
                  payload.activeBuffs = (gameState.activeBuffs || []).filter(b => b.id !== 'groundhogsDay');
                  payload.activeCharms = (gameState.activeCharms || []).filter(c => c.id !== 'groundhogsDay');
              }

              dispatch({ type: 'UPDATE_GAME_STATE', payload });

              dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'info', title: '🔄 Groundhog’s Day! 🔄', content: 'Same tiles. Same time. You get one more shot.' }});
              soundService.playMilestone();
              return;
          }

          // Continue? (PowerPlay) last: it costs points, so the free rescues go first.
          if (gameState?.activePowerPlays?.continueScreen) {
              dispatch({ type: 'PAUSE_GAME' });
              const { continueScreen, ...remainingPowerPlays } = gameState.activePowerPlays;
              const cost = continueCost(gameState.score);
              const newScore = gameState.score - cost;
              dispatch({
                  type: 'UPDATE_GAME_STATE',
                  payload: {
                      score: newScore,
                      activePowerPlays: remainingPowerPlays,
                      activeBuffs: (gameState.activeBuffs ?? []).filter(b => b.id !== 'continueScreen'),
                      log: [...gameState.log, {
                          type: 'event', id: `pp-continueScreen-${Date.now()}`, name: 'Continue?', icon: '🕹️',
                          description: `Continued with ${TIME_BONUS.continueScreen} seconds for ${cost.toLocaleString()} points.`,
                          scoreChange: -cost, cumulativeScore: newScore,
                      } as EventLogEntry],
                  }
              });
              dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'info', title: CONTINUE_TITLE, content: `Coin inserted! You keep playing with ${TIME_BONUS.continueScreen} seconds. It cost ${cost.toLocaleString()} points.` }});
              soundService.playMilestone();
              return;
          }
          
          soundService.playInvalidWord();
          dispatch({ type: continueOpen ? 'OFFER_CONTINUE' : 'END_RUN', payload: { reason: 'time' } });
          return;
      }
      
      // ❄️ Power word freeze: the bank holds still, one real second at a time.
      const frozen = gameState.roundType !== 'golden' && (gameState.freezeLeft ?? 0) > 0;
      if (!frozen && (time ?? 0) > 0 && (time ?? 0) <= 10) {
        soundService.playTick();
      }

      // Speed-up levels make the bank drain faster; the Golden Round's own clock stays at real time.
      // 🦥 Slow motion (a power word) stretches each tick.
      const slowMo = gameState.roundType !== 'golden' && (gameState.slowWords ?? 0) > 0 ? POWER_WORD_EFFECTS.slowFactor : 1;
      // 🛑 Hammer Time (a charm) slows every tick a little.
      const hammer = gameState.roundType !== 'golden' && gameState.activeCharms.some(c => c.id === 'hammerTime') ? 100 / (100 - CHARM_BONUS.hammerTimeSlowPercent) : 1;
      const slow = slowMo * hammer;
      // ⏪ REWIND (a power word) runs this level's clock at the previous level's speed.
      const clockLevel = levelFor(totalWords) - (gameState.rewindLevel === levelFor(totalWords) ? 1 : 0);
      const tickMs = frozen ? 1000 : gameState.roundType === 'golden' ? 1000 : tickMsFor(Math.max(1, clockLevel)) * slow;
      // v7.90.2 (a player's report: tapping a tile in and out over and over stopped the clock): this effect
      // restarts whenever the game state changes, and a plain setInterval restarted the full tick every
      // time, so moves faster than one a tick meant the clock never ticked. The time already spent toward
      // the next tick is carried over (tickCarry), so a restart never pushes a tick later than it was due.
      let last = performance.now();
      let timer = setTimeout(function fire() {
          dispatch(frozen ? { type: 'TICK_FREEZE' } : { type: 'TICK_TIMER', ms: tickMs });
          tickCarry.current = 0;
          last = performance.now();
          timer = setTimeout(fire, tickMs);
      }, Math.max(0, tickMs - tickCarry.current));

      return () => {
          clearTimeout(timer);
          tickCarry.current = Math.min(tickMs, tickCarry.current + (performance.now() - last));
      };
  }, [gameState, time, onGameOver, isPaused, tallying, spotlit, isLoading, isVisible, showMessage, maxStrikes, endGoldenRound, totalWords]);
  
  // First time a player's clock runs low (ever), point them at the Shuffle lifeline.
  const lowOnTime = !!gameState && gameState.roundType !== 'golden' && !isPaused && !isLoading
      && time > 0 && time <= GAMEPLAY.timeBank.lifelineHintBelow && gameState.shuffleCount > 0;
  useEffect(() => {
    if (!lowOnTime) return;
    try {
      if (localStorage.getItem(LIFELINE_TIP_KEY)) return;
      localStorage.setItem(LIFELINE_TIP_KEY, '1');
    } catch { return; }
    showMessage(`⏱ Running low? Hold Shuffle for +${GAMEPLAY.timeBank.shuffleTimeBonus} seconds!`, 3500);
  }, [lowOnTime, showMessage]);

  useEffect(() => {
    if (gameState?.lastPowerPlayResult) {
        showMessage(gameState.lastPowerPlayResult.message, 3000);
        dispatch({ type: 'UPDATE_GAME_STATE', payload: { lastPowerPlayResult: null } });
    }
  }, [gameState?.lastPowerPlayResult, showMessage]);

  // Hold Slot (v7.43): tap HOLD, then a tile, to park it; tap the held tile to take it back.
  const [holdArmed, setHoldArmed] = useState(false);
  // The Hold slot comes from a charm (v7.45): it's there while Hold That Thought is equipped.
  const holdOpen = (gameState?.activeCharms ?? []).some(c => c.id === HOLD_SLOT.charmId);
  const handleHoldTap = () => {
    if (!holdOpen || isPaused || isChallengeLock) return;
    soundService.playTileClick();
    if (gameState?.holdTile) {
        if ((hand ?? []).indexOf(null) === -1) { showMessage('No room in your hand for the held tile.', 1800); return; }
        dispatch({ type: 'HOLD_RETURN' });
        return;
    }
    setHoldArmed(a => !a);
  };

  // ♟️ Deep Blue (v8.21.0): tap PLAY IT and the longest everyday word in the hand goes onto the stage. Secret and
  // power words are never picked (it can't farm them); in a boss fight it picks a word that follows the rule if it can.
  const deepBlueOpen = (gameState?.activeCharms ?? []).some(c => c.id === DEEP_BLUE.charmId) && gameState?.roundType !== 'golden';
  const [deepBlueBusy, setDeepBlueBusy] = useState(false);
  // ⏯️ Click (v8.25.0): once per level, a PAUSE button stops the clock for a few seconds.
  const clickOpen = (gameState?.activeCharms ?? []).some(c => c.id === 'click') && gameState?.roundType !== 'golden';
  const clickReady = clickOpen && gameState?.clickLevel !== levelFor(totalWords) && !((gameState?.freezeLeft ?? 0) > 0);
  const handleClick = () => {
    if (!clickReady || isPaused || isLoading) return;
    soundService.playShimmer?.();
    dispatch({ type: 'CLICK_PAUSE' });
  };
  const handleDeepBlue = async () => {
    if (!deepBlueOpen || deepBlueBusy || isPaused || isLoading || isChallengeLock || !gameState) return;
    // The hand as it would be with the stage's tiles back in their spots.
    const merged = [...(hand ?? [])];
    (buildRow ?? []).forEach(item => { if (item) merged[item.originalIndex] = item.tile; });
    setDeepBlueBusy(true);
    try {
        const usable = merged.filter((t): t is Tile => !!t && !t.wild && t.collector !== 'static' && t.letter !== '?');
        const words = await dictionaryService.playableWords(usable.map(t => t.letter), DEEP_BLUE.minLength);
        const exclude = new Set(SECRET_BONUSES.filter(b => b.word).map(b => b.word!.toUpperCase()));
        const boss = gameState.boss ? bossById(gameState.boss.id) : undefined;
        const rack = merged.filter((t): t is Tile => !!t);
        const last = [...gameState.log].reverse().find(e => e.type === 'word' && e.status === 'valid') as WordLogEntry | undefined;
        const score = (word: string, tiles: Tile[]) => gameUtils.calculateScore(word, tiles, gameState).totalScore;
        const pick = pickAutoWord(words, merged, {
            exclude, minLength: DEEP_BLUE.minLength, score,
            boss: boss ? (word, tiles) => boss.check(word, rack, { last: (last?.word ?? '').toUpperCase(), score: score(word, tiles), lastScore: last?.score ?? 0 }) : undefined,
        });
        const usesNow = gameState.deepBlueUses ?? DEEP_BLUE.uses;
        const level = runLevel(gameState);
        if (!pick) {
            sendStat({ type: 'charm_use', charm: DEEP_BLUE.charmId, level, length: 0, left: usesNow });
            soundService.playInvalidWord();
            showMessage('♟️ No word in these tiles. Try STUCK? (the use is not spent)', 3000);
            return;
        }
        // The tiles fly up one after another like taps would (the place sound climbs per letter).
        pick.word.split('').forEach((_, n) => setTimeout(() => soundService.playTilePlace?.(n), n * 60));
        dispatch({ type: 'DEEP_BLUE_PLAY', payload: { word: pick.word, indexes: pick.indexes, fitsBoss: pick.fitsBoss } });
        sendStat({ type: 'charm_use', charm: DEEP_BLUE.charmId, level, length: pick.word.length, left: Math.max(0, usesNow - 1),
            ...(boss ? { boss: boss.id, fits: !!pick.fitsBoss } : {}) });
        if (boss && !pick.fitsBoss) showMessage('♟️ No word fits the boss: here is your longest instead.', 3000);
    } finally {
        setDeepBlueBusy(false);
    }
  };

   const handleMoveToBuild = (tile: Tile, fromIndex: number) => {
    if (holdArmed && tile.wild) {
        showMessage("🃏 The wild tile only lasts this hand, so it can't be held.", 2500);
        setHoldArmed(false);
        return;
    }
    if (holdArmed && !gameState?.holdTile && !tile.isLocked && !isChallengeLock) {
        soundService.playTileClick();
        dispatch({ type: 'HOLD_STASH', payload: { tile, fromIndex } });
        setHoldArmed(false);
        return;
    }
    if (tile.isLocked || isChallengeLock || (buildRow?.filter(t => t).length ?? 0) >= BUILD_ROW_SIZE) return;
    // 📺 A Static Tile's blank asks for its letter first (the clock waits while you pick).
    if ((tile.collector === 'static' || tile.wild) && tile.letter === '?') {
        soundService.playModalOpen();
        dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'static-tile', title: tile.wild ? 'Wild Tile' : 'Static Tile', data: { tileId: tile.id, wild: !!tile.wild } } });
        return;
    }
    
    if (gameState?.activePowerPlays?.['wordLock'] && (buildRow?.filter(t => t).length ?? 0) >= 5) {
        showMessage("Game Genie allows a max of 5 tiles.", 2000);
        return;
    }

    // v7.80.0: the tock climbs with each letter in the word.
    soundService.playTilePlace((buildRow ?? []).filter(t => t).length);
    soundService.haptic(8);
    dispatch({ type: 'MOVE_TILE_TO_BUILD', payload: { tile, fromIndex } });
  };

  const handleReturnToHand = (fromBuildIndex: number) => {
    if (isChallengeLock) return;
    soundService.playTileReturn();
    soundService.haptic(6);
    dispatch({ type: 'RETURN_TILE_TO_HAND', payload: { fromBuildIndex } });
  };
  
  const handleShuffle = (isFree = false, isFromChallengeWin = false) => {
    if((!isFree && (gameState?.shuffleCount ?? 0) <= 0) || isPaused || isChallengeLock || isLoading || gameState?.roundType === 'golden') return;
    if (!isFromChallengeWin && gameState?.activeCharms.some(c => c.id === 'castAway')) {
        showMessage("🏐 Cast Away: no shuffles while you hold it. Stuck? Try STUCK?.", 3000);
        return;
    }


    soundService.playShuffle();

    const allTilesInPlay = [...(hand ?? []), ...(buildRow ?? []).map(item => item?.tile)].filter((t): t is Tile => t != null);
    // One-turn tile boosts (One Tile, Captain Planet, Rescue Drop) go back in the bag on a shuffle.
    // v7.100.1: a Captain Planet / Rescue Rangers tile stays in the hand (it used to go back in the bag, losing the boost).
    // v8.9.0: JOKER's wild tile stays too (it lasts this hand, and a shuffle isn't a new hand).
    const kept = allTilesInPlay.filter(tile => tile.wild || (tile.tempPointsSource && KEPT_BOOSTS.has(tile.tempPointsSource)));
    const boosted = allTilesInPlay.find(tile => tile.tempPointsSource && tile.tempPointsSource !== TREEHOUSE_NAME && !KEPT_BOOSTS.has(tile.tempPointsSource));
    if (boosted) {
        showMessage(`${boosted.tempPointsSource}: your ${boosted.tempPoints}-point ${boosted.letter} went back in the bag.`, 2500);
    } else if (kept.some(t => t.tempPointsSource)) {
        const k = kept.find(t => t.tempPointsSource)!;
        showMessage(`${k.tempPointsSource}: your ${k.tempPoints}-point ${k.letter} stays in your hand.`, 2500);
    }

    const tilesToReturn = [...(hand ?? []), ...(buildRow ?? []).map(item => item?.tile)].filter((t): t is Tile => t != null && !kept.includes(t));
    let { hand: newHandTiles, tileBag: newBagForShuffle } = gameUtils.dealNewHand(tileBag, tilesToReturn, gameState?.roundType === 'golden');
    if (kept.length) {
        // Swap dealt tiles back into the bag to make room, so the hand stays the same size.
        const dropped = newHandTiles.slice(Math.max(0, newHandTiles.length - kept.length));
        newHandTiles = [...kept, ...newHandTiles.slice(0, Math.max(0, newHandTiles.length - kept.length))];
        newBagForShuffle = [...newBagForShuffle, ...dropped.map(t => t.letter)];
    }
    
    newHandTiles = applyMutation(newHandTiles, gameState?.roundType === 'golden');

    const paddedHand = Array(RACK_SIZE).fill(null);
    newHandTiles.forEach((tile, i) => { 
        if (i < RACK_SIZE) paddedHand[i] = tile;
    });

    const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, newBagForShuffle, gameState?.roundType === 'golden');
    if (balancingMessage) {
        showMessage(balancingMessage, 1500);
    }
    
    dispatch({ 
        type: 'PERFORM_SHUFFLE', 
        payload: { 
            hand: sanitizeHand(finalHand), 
            tileBag: finalBag,
            isFree: isFree,
            isFromChallengeWin: isFromChallengeWin,
        } 
    });
  };

  const completeSubmission = useCallback(async (
    word: string, 
    submittedTiles: Tile[],
    finalWordScore: number, 
    rawBaseScoreParam: number,
    baseBonuses: ScoreBonusInfo[],
    validationDef: string,
    wordLockActive: boolean,
    infoMessage?: string | ModalContent,
    scoreBreakdown?: Pick<ScoreCalculationResult, 'scoreBeforeMultiplier' | 'wordMultiplier' | 'capped'>
    ) => {
      dispatch({ type: 'STORE_LAST_TURN' });
      let newState = { ...gameState };
      const willTriggerGoldenRound = (newState.consecutiveValidWords + 1) >= newState.goldenRoundThreshold && newState.roundType === 'normal';
      const rawBaseScore = rawBaseScoreParam;
      const now = Date.now();
      const modalQueue: ModalContent[] = [];
      // Charm cards whose numbers are filled in once the word's boosts are known (charmCardPay, v8.0.3).
      const charmCards: { id: string; base: number; title: string; intro: string }[] = [];
      // v8.25.0: fragile charms this word broke by their own rule (Ricky Bobby, Lara's Idol), and why.
      const snaps: { id: string; why: string }[] = [];
      if (infoMessage) {
        modalQueue.push(typeof infoMessage === 'string' ? { type: 'info', title: 'PowerPlay Result', content: infoMessage } : infoMessage);
      }
      const eventLogQueue: EventLogEntry[] = [];
      const oldScore = newState.score;
      const totalWordsSubmitted = totalWords + 1;
      let scoreResult: ScoreCalculationResult = { totalScore: finalWordScore, baseScore: rawBaseScoreParam, bonuses: [...baseBonuses], ...scoreBreakdown };
      // A gamble that wipes or caps the word (Heisenberg, Double or Nothing, Space Invader, Schrute
      // Bucks, Gift From Thanos, Fast Cash): the word ends at this many points. 0 means 0, so the
      // flat bonuses added later (chain, charms, Super Hand...) don't sneak points back on.
      let wordCeiling: number | null = scoreResult.capped ? scoreResult.totalScore : null;
      // Upgraded charms, as equipped when the word was played (a charm can leave mid-word, like the Snitch).
      const upgradedCharmNames = newState.activeCharms.filter(c => (newState.charmUpgrades ?? []).includes(c.id)).map(c => c.name);
      // Charms the long-word boost covers (one-off payouts are left out), and the level PowerPlay prizes pay at.
      const lengthBoostCharmNames = newState.activeCharms.filter(c => !NO_LENGTH_BOOST_CHARM_IDS.has(c.id)).map(c => c.name);
      const prizeLevel = runLevel(newState);

      // Level-up charms: My Precious pays for unused shuffles, Hit the Flagpole for clock seconds.
      const payLevelUp = (result: ScoreCalculationResult) => {
          if (newState.activeCharms.some(c => c.id === 'myPrecious') && newState.shuffleCount > 0) {
              const pts = CHARM_BONUS.myPrecious * newState.shuffleCount;
              result.totalScore += pts;
              result.bonuses.push({ name: 'My Precious', description: `+${pts} pts (${newState.shuffleCount} shuffles kept)` });
          }
          if (newState.activeCharms.some(c => c.id === 'hitTheFlagpole') && time > 0) {
              const pts = CHARM_BONUS.flagpolePerSecond * Math.floor(time);
              result.totalScore += pts;
              result.bonuses.push({ name: 'Hit the Flagpole', description: `+${pts} pts (${Math.floor(time)}s on the clock)` });
          }
      };

      // v7.97.3 (a player's report): Pop Quiz, Hotshot is graded on the next valid word, Golden or not. A Golden word
      // used to skip this, so the quiz kept counting through the whole Golden Round and the next normal word was
      // graded on all of it ("TOO SLOW"). Real seconds since the pick (older saves without startMs use the clock).
      const gradePopQuiz = (scoreBefore: number): number => {
          const quiz = newState.activePowerPlays.popQuizHotshot as { startClock: number; startMs?: number } | undefined;
          if (!quiz) return 0;
          const V = POWER_PLAY_VALUES;
          const { popQuizHotshot: _q, ...rest } = newState.activePowerPlays;
          newState.activePowerPlays = rest;
          newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'popQuizHotshot');
          const tookExact = quiz.startMs !== undefined ? Math.max(0, quizMsRef.current - quiz.startMs) / 1000 : Math.max(0, quiz.startClock - time);
          const fast = tookExact <= V.popQuizSeconds;
          const took = Math.round(tookExact * 10) / 10;
          const quizPoints = prizeFor(V.popQuizPoints, prizeLevel);
          if (fast) newState.ppTimeBonus = (newState.ppTimeBonus || 0) + V.popQuizBonusSeconds;
          else newState.ludicrousTimeCost = (newState.ludicrousTimeCost ?? 0) + V.popQuizPenaltySeconds;
          const gained = fast ? quizPoints : 0;
          eventLogQueue.push({ type: 'event', id: `pp-popQuiz-${Date.now()}`, name: 'Pop Quiz, Hotshot', icon: '🚌', description: fast ? `Answered in ${took < 1 ? 'under a second' : `${took} sec`}: +${quizPoints} points and +${V.popQuizBonusSeconds} sec.` : `Took ${took} sec: -${V.popQuizPenaltySeconds} sec.`, scoreChange: gained, cumulativeScore: scoreBefore + gained });
          modalQueue.push(outcome(ppById('popQuizHotshot'), fast ? `+${quizPoints} POINTS, +${V.popQuizBonusSeconds}s` : `TOO SLOW: -${V.popQuizPenaltySeconds}s`, fast ? `You answered in ${took < 1 ? 'under a second' : `${took} ${took === 1 ? 'second' : 'seconds'}`}. The bus keeps rolling.` : `That took ${took} seconds (you had ${V.popQuizSeconds}). The clock loses ${V.popQuizPenaltySeconds} seconds next round.`, fast ? 'win' : 'lose'));
          return gained;
      };

      // --- A: GOLDEN ROUND SUBMISSION ---
        if (newState.roundType === 'golden') {
            // v7.60.0: the Golden word scores in full first (tiles, length, charms; no PowerPlay
            // multipliers, which a Golden word doesn't count down), then the whole word x2, x4 with
            // the Golden Tile.
            const G = GAMEPLAY.goldenRound;
            const full = gameUtils.calculateScore(word, submittedTiles, { ...newState, roundType: 'normal', activePowerPlays: {} });
            const lines = [...full.bonuses];
            let pts = full.totalScore;
            const goldUp = charmUpgradePoints(lines, upgradedCharmNames);
            if (goldUp > 0) { pts += goldUp; lines.push({ name: '⭐ Charm upgrades', description: `+${goldUp} pts (${CHARM_UPGRADE.percent}% more from upgraded charms)` }); }
            const goldLong = charmLengthPoints(lines, lengthBoostCharmNames, word.length);
            if (goldLong > 0) { pts += goldLong; lines.push({ name: '📏 Long word', description: `+${goldLong} pts (charm points +${charmLengthBoostFor(word.length)}% for ${word.length} letters)` }); }
            const usedGoldenTile = submittedTiles.some(t => t.id === newState.goldenTileId);
            const goldMult = usedGoldenTile ? G.tileMultiplier : G.multiplier;
            const goldExtra = Math.round(pts * (goldMult - 1));
            lines.push({ name: usedGoldenTile ? '🌟 Golden Tile' : '🌟 Golden Round', description: `+${goldExtra} pts (x${goldMult} whole word${usedGoldenTile ? '' : `; the Golden Tile makes it x${G.tileMultiplier}`})` });
            scoreResult = { ...full, totalScore: Math.round(pts * goldMult), bonuses: lines };
            if (newState.activeCharms.some(c => c.id === 'goldenGirls')) {
                const bonus = CHARM_BONUS.goldenGirls;
                scoreResult = { ...scoreResult, totalScore: scoreResult.totalScore + bonus, bonuses: [...scoreResult.bonuses, { name: 'Thank You for Being a Friend', description: `+${bonus} pts` }] };
            }
            if (levelUpModal(totalWords, newState)) payLevelUp(scoreResult);
            const turnScore = scoreResult.totalScore;
            sendStat({ type: 'golden', level: levelFor(totalWords + 1), score: turnScore, tile: usedGoldenTile, ok: true });
            
            newState.score += turnScore;
            
            const wordLogEntry: WordLogEntry = { 
                type: 'word', word, score: turnScore, baseScore: scoreResult.baseScore, bonuses: scoreResult.bonuses,
                definition: validationDef, status: 'valid', cumulativeScore: newState.score
            };
            newState.log = [...newState.log, wordLogEntry];
            // The Golden word is the quiz's "next word" too.
            const quizGain = gradePopQuiz(newState.score);
            if (quizGain || eventLogQueue.length) {
                newState.score += quizGain;
                newState.log = [...newState.log, ...eventLogQueue.splice(0)];
            }
            const goldenGateLog: EventLogEntry[] = [];
            openGates(newState, modalQueue, goldenGateLog, Date.now());
            if (goldenGateLog.length) newState.log = [...newState.log, ...goldenGateLog];
            
            newState.roundType = 'normal';
            newState.goldenTileId = null;
            Object.assign(newState, afterGoldenRound(newState, true));
            newState.pendingTimeBonus = timeForWordAtLevel(word.length, levelFor(totalWords)); // Added back onto the time bank
            const levelUp = levelUpModal(totalWords, newState);
            if (levelUp) modalQueue.push(levelUp);
            const goldenFork = scratchModal(totalWords, newState);
            if (goldenFork) modalQueue.push(goldenFork);
            const goldenStore = storeModal(totalWords, newState);
            if (goldenStore) modalQueue.push(goldenStore);
            const goldenBones = bonesModal(newState, totalWords);
            if (goldenBones) modalQueue.push(goldenBones);
            const goldenCroc = crocModal(newState);
            if (goldenCroc) modalQueue.push(goldenCroc);
            const goldenBossIntro = startBossRound(newState, totalWords);
            if (goldenBossIntro) modalQueue.push(goldenBossIntro);

            showMessage(`Golden Word: ${word.toUpperCase()}! +${turnScore}. Hand reshuffled!`, 3000);
            
            // Perform a full shuffle after the Golden Round. The next round is normal.
            const allTilesFromHand = (hand ?? []).filter((t): t is Tile => t !== null);
            let { hand: newHandTiles, tileBag: finalBag } = gameUtils.dealNewHand(tileBag, allTilesFromHand, false);
            newHandTiles = applyMutation(newHandTiles, false);
            const paddedHand = Array(RACK_SIZE).fill(null);
            newHandTiles.forEach((tile, i) => paddedHand[i] = tile);
            const { newHand: finalHand, newBag: processedBag, balancingMessage } = gameUtils.postProcessHand(paddedHand, finalBag, false);
            if (balancingMessage) {
                showMessage(balancingMessage, 1500);
            }

            trackMission({ type: 'word', word, score: turnScore });
            // Dispatch success with the new shuffled hand.
            dispatch({ type: 'HANDLE_SUBMIT_SUCCESS', payload: { gameState: newState, hand: sanitizeHand(finalHand), tileBag: processedBag, modalQueue } });
            dispatch({ type: 'SET_IS_LOADING', payload: false });
            
            if (modalQueue.length === 0) {
                // If there are no other modals, reset the timer for the new hand.
                dispatch({ type: 'RESET_ROUND', payload: { hand: sanitizeHand(finalHand), tileBag: processedBag } });
            }
            return;
        }

      // --- B: NORMAL ROUND SUBMISSION ---
      // The word's time is added to the bank when the next round starts.
      newState.pendingTimeBonus = timeForWordAtLevel(word.length, levelFor(totalWords));

      const levelUp = levelUpModal(totalWords, newState);
      if (levelUp) modalQueue.push(levelUp);
      const fork = scratchModal(totalWords, newState);
      if (fork) modalQueue.push(fork);
      const store = storeModal(totalWords, newState);
      if (store) modalQueue.push(store);
      const bones = bonesModal(newState, totalWords);
      if (bones) modalQueue.push(bones);
      const croc = crocModal(newState);
      if (croc) modalQueue.push(croc);
      if (levelUp) payLevelUp(scoreResult);

      
      // --- Combo Breaker: a short word scores nothing and breaks the combo (the PowerPlay ends) ---
      if (newState.activePowerPlays.comboBreaker && word.length < POWER_PLAY_VALUES.comboBreakerMinLength) {
          scoreResult.totalScore = 0;
          scoreResult.bonuses = [{ name: 'Combo Breaker', description: `Under ${POWER_PLAY_VALUES.comboBreakerMinLength} letters: 0 pts, combo broken` }];
          showMessage(`🥊 Combo broken! Under ${POWER_PLAY_VALUES.comboBreakerMinLength} letters scores 0.`, 2500);
          const { comboBreaker: _broken, ...stillActive } = newState.activePowerPlays;
          newState.activePowerPlays = stillActive;
          newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'comboBreaker');
      }
      // Ludicrous Speed armed before v7.55.0 (3 words, each costing seconds): settle it the old way.
      const oldLudicrous = newState.activePowerPlays.ludicrousSpeed as { words?: number } | true | undefined;
      if (oldLudicrous && oldLudicrous !== true) {
          newState.ludicrousTimeCost = (newState.ludicrousTimeCost ?? 0) + POWER_PLAY_VALUES.ludicrousSpeedCost;
          if ((oldLudicrous.words ?? 1) > 1) newState.activePowerPlays = { ...newState.activePowerPlays, ludicrousSpeed: { words: (oldLudicrous.words ?? 1) - 1 } };
          else { const { ludicrousSpeed: _old, ...rest } = newState.activePowerPlays; newState.activePowerPlays = rest; newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'ludicrousSpeed'); }
      }

      // --- Heisenberg PowerPlay ---
      if (newState.activePowerPlays.heisenberg) {
        const isWin = Math.random() < 0.5;
        let modalContent = '';
        if (isWin) {
            scoreResult.totalScore *= 3;
            scoreResult.bonuses.push({ name: 'Heisenberg (Win)', description: 'x3 Score' });
            modalContent = "You are the one who knocks! Triple score!";
        } else {
            scoreResult.totalScore = 0;
            scoreResult.bonuses = [{ name: 'Heisenberg (Loss)', description: 'Score x0' }]; // Overwrite bonuses
            wordCeiling = 0;
            modalContent = "You broke bad. Your score for this word is zero.";
        }
        modalQueue.push(outcome(ppById('heisenberg'), isWin ? 'TRIPLE SCORE!' : 'SCORE WIPED TO 0', modalContent, isWin ? 'win' : 'lose'));
      }

      // --- Space Invader PowerPlay: 50% x3, 50% the word is capped at a few points ---
      if (newState.activePowerPlays.spaceInvader) {
        const { spaceInvaderMultiplier: mult, spaceInvaderCap: cap } = POWER_PLAY_VALUES;
        const isWin = Math.random() < 0.5;
        if (isWin) {
            scoreResult = addWordMultiplier(scoreResult, mult);
            scoreResult.bonuses.push({ name: 'Space Invader (Win)', description: `x${mult} Score` });
        } else {
            scoreResult = { ...scoreResult, totalScore: Math.min(scoreResult.totalScore, cap), capped: true };
            wordCeiling = Math.min(wordCeiling ?? cap, cap);
            scoreResult.bonuses.push({ name: 'Space Invader (Miss)', description: `Capped at ${cap} pts` });
        }
        modalQueue.push(outcome(ppById('spaceInvader'), isWin ? `DIRECT HIT: x${mult}!` : `MISSED: ${cap} PTS MAX`, isWin ? 'Wave cleared! Your word scores triple.' : `The invaders got through. This word scores at most ${cap} points.`, isWin ? 'win' : 'lose'));
      }

      // --- 2. WORD COMBO LOGIC ---
      const comboFilled = newState.powerSurgeProgress === 4;
      if (comboFilled) { // This is the 5th word in the streak.
          scoreResult = addWordMultiplier(scoreResult, 2);
          scoreResult.bonuses.push({ name: "⚡ 5-Word Combo!", description: "x2 Score"});
          if (newState.activeCharms.some(c => c.id === 'noteStreak')) {
              scoreResult.totalScore += CHARM_BONUS.noteStreak;
              scoreResult.bonuses.push({ name: 'Note Streak', description: `+${CHARM_BONUS.noteStreak} pts` });
          }
          newState.powerSurgeProgress = 0;
      } else {
          newState.powerSurgeProgress++;
      }

      // Flawless Victory (low clock) and I'm Ready! (first word of a new level) add word multipliers.
      // A word already zeroed (Heisenberg, a broken Combo Breaker) stays at zero.
      const wordScored = scoreResult.totalScore > 0;
      if (wordScored && newState.activeCharms.some(c => c.id === 'finishHim') && time <= CHARM_BONUS.finishHimBelow) {
          scoreResult = addWordMultiplier(scoreResult, CHARM_BONUS.finishHimMultiplier);
          scoreResult.bonuses.push({ name: 'Flawless Victory', description: `x${CHARM_BONUS.finishHimMultiplier} Score`, source: 'word' });
          showMessage(`🥊 Flawless Victory! x${CHARM_BONUS.finishHimMultiplier} score.`, 2000);
      }
      const wordLevel = levelFor(totalWords);
      if (wordScored && newState.activeCharms.some(c => c.id === 'imReady') && wordLevel > (newState.readyLevel ?? 1)) {
          newState.readyLevel = wordLevel;
          scoreResult = addWordMultiplier(scoreResult, CHARM_BONUS.imReadyMultiplier);
          scoreResult.bonuses.push({ name: "I'm Ready!", description: `x${CHARM_BONUS.imReadyMultiplier} Score`, source: 'word' });
          showMessage(`🧽 I'm ready! First word of level ${wordLevel}: x${CHARM_BONUS.imReadyMultiplier}.`, 2500);
      }
      // We Were on a Break! is scored in calculateScore; any valid word uses it up.
      newState.breakReady = false;

      // REDRUM (v7.58.0): the next word scores x2, or x5 if it's also a word backward (STAR/RATS).
      if (wordScored && newState.activePowerPlays.redrum) {
          const reversed = redrumReverse(word);
          const mirror = !!reversed && (await dictionaryService.lookupWord(reversed)).isValid;
          const mult = mirror ? POWER_PLAY_VALUES.redrumMultiplier : POWER_PLAY_VALUES.redrumBase;
          scoreResult = addWordMultiplier(scoreResult, mult);
          scoreResult.bonuses.push({ name: `REDRUM${mirror ? ` (${reversed!.toUpperCase()})` : ''}`, description: `x${mult} Score`, source: 'word' });
          showMessage(mirror ? `🪞 ${word.toUpperCase()} backward is ${reversed!.toUpperCase()}! x${mult}.` : `🪞 REDRUM: x${mult}. (A word that's also a word backward would have been x${POWER_PLAY_VALUES.redrumMultiplier}.)`, 2800);
      }

      // --- 4. STATEFUL & RANDOM BONUSES on top of word score ---
      
      let runningScore = oldScore;
      
      // Power Word Bonus
      if (powerWord && word.toUpperCase() === powerWord.toUpperCase() && !newState.powerWordUsed) {
          newState.powerWordUsed = true; // Mark as used for this run
          const powerWordBonus = powerWordBonusFor(currentStreak());
          scoreResult.totalScore += powerWordBonus;
          scoreResult.bonuses.push({ name: "Power Word!", description: `+${powerWordBonus} pts`});
          const tempRunningScore = runningScore + scoreResult.totalScore;
          eventLogQueue.push({ 
              type: 'event', 
              id: `power-word-${Date.now()}`, 
              name: 'Power Word Bonus!', 
              icon: '💥', 
              description: `You played your daily Power Word: ${powerWord.toUpperCase()}`, 
              scoreChange: powerWordBonus, 
              cumulativeScore: tempRunningScore
          });
          modalQueue.push({ type: 'info', title: '💥 Power Word!', content: `You played your daily Power Word for a +${powerWordBonus.toLocaleString()} point bonus!` });
      }
      
      // Duck Hunt Bonus
      if (newState.activePowerPlays.duckHunt?.ready && word.toUpperCase().includes(newState.activePowerPlays.duckHunt.letter)) {
          const duckHuntBonus = 50;
          scoreResult.totalScore += duckHuntBonus;
          scoreResult.bonuses.push({ name: 'Duck Hunt', description: `+${duckHuntBonus} pts`});
          const tempRunningScore = runningScore + scoreResult.totalScore;
          eventLogQueue.push({ 
              type: 'event', 
              id: `pp-duckHunt-${Date.now()}`, 
              name: 'Duck Hunt', 
              icon: '🦆', 
              description: `Bonus for using the sniped letter '${newState.activePowerPlays.duckHunt.letter}'`, 
              scoreChange: duckHuntBonus, 
              cumulativeScore: tempRunningScore
          });
          showMessage(`🦆 Duck Hunt! +50 point bonus!`, 2500);
      }

      const originalWordScore = scoreResult.totalScore;
      if (newState.activeCharms.some(c => c.id === 'goldenTicket') && Math.random() < CHARM_BONUS.goldenTicketChance) {
        scoreResult.totalScore += CHARM_BONUS.goldenTicket;
        scoreResult.bonuses.push({ name: 'Golden Ticket!', description: `+${CHARM_BONUS.goldenTicket} pts` });
        charmCards.push({ id: 'goldenTicket', base: CHARM_BONUS.goldenTicket, title: '🎟️ Golden Ticket!', intro: 'You found it!' });
      }
      // 🐲 Natural 20 (v8.25.0): every word rolls a d20; a 20 pays the jackpot (with its own card), 15-19 a little.
      if (newState.activeCharms.some(c => c.id === 'natural20')) {
        const roll = 1 + Math.floor(Math.random() * 20);
        const pts = natural20Pay(roll);
        if (pts > 0) {
          scoreResult.totalScore += pts;
          scoreResult.bonuses.push({ name: roll === 20 ? 'Natural 20!' : `Natural 20 (rolled ${roll})`, description: `+${pts} pts` });
          if (roll === 20) charmCards.push({ id: 'natural20', base: pts, title: '🐲 NATURAL 20!', intro: 'Critical hit! The die came up 20.' });
        } else {
          scoreResult.bonuses.push({ name: `🐲 Rolled ${roll}`, description: `no bonus (${CHARM_BONUS.natural20HighFrom}+ pays)` });
        }
      }
      if (newState.activeCharms.some(c => c.id === 'philsosophy')) {
          const rand = Math.random();
          const { philsosophyWin: win, philsosophyLoss: loss } = CHARM_BONUS;
          if (rand < 0.25) {
              scoreResult.totalScore += win;
              scoreResult.bonuses.push({ name: "Phil's-osophy", description: `+${win} pts`});
              showMessage(`🎲 Phil's-osophy: heads! +${win} points.`, 2500);
          } else if (rand < 0.35) {
              scoreResult.totalScore -= loss;
              scoreResult.bonuses.push({ name: "Phil's-osophy", description: `-${loss} pts`});
              showMessage(`🎲 Phil's-osophy: tails. -${loss} points.`, 2500);
          }
      }

      // Check Blue Shell Surprise
      if (newState.activePowerPlays['blueShellSurprise']) {
          const { blueShellWinChance, blueShellMultiplier: mult, blueShellLoss: loss } = POWER_PLAY_VALUES;
          const isWin = Math.random() < blueShellWinChance;
          let modalContent = '';
          if (isWin) {
              const bonus = scoreResult.totalScore * (mult - 1);
              scoreResult.totalScore *= mult;
              scoreResult.bonuses.push({ name: 'Blue Shell (Win)', description: `x${mult} Word Score` });
              modalContent = `It's a direct hit! Your word score is x${mult}! (+${Math.round(bonus)} points)`;
          } else {
              scoreResult.totalScore -= loss;
              scoreResult.bonuses.push({ name: 'Blue Shell (Loss)', description: `-${loss} pts` });
              modalContent = `Oh no, it backfired! You lost ${loss} points from this turn's score.`;
          }
          modalQueue.push(outcome(ppById('blueShellSurprise'), isWin ? `DIRECT HIT: x${mult}!` : `BACKFIRE: -${loss}`, modalContent, isWin ? 'win' : 'lose'));
      }


      const isSecondSubmission = newState.log.filter(e => e.type === 'word' && e.word === word).length > 0;
      if (newState.activeCharms.some(c => c.id === 'doctorStrangesLoop') && isSecondSubmission) {
          scoreResult = addWordMultiplier(scoreResult, 2);
          scoreResult.bonuses.push({ name: "Dr. Strange's Loop", description: "Dr. Strange's Loop: x2 Score"});
          showMessage("🌀 Dr. Strange's Loop! Word replayed for x2 score.", 3000);
      }
      const timeSinceLast = now - newState.lastSubmissionTime;
      if (newState.activeCharms.some(c => c.id === 'momentum') && timeSinceLast < 10000 && newState.consecutiveSuccesses > 0) {
          scoreResult.totalScore += CHARM_BONUS.momentum;
          scoreResult.bonuses.push({ name: "Quarter Mile at a Time", description: `+${CHARM_BONUS.momentum} pts`});
          showMessage(`💨 Quarter Mile at a Time! +${CHARM_BONUS.momentum} bonus points.`, 2000);
      }
      // I Feel the Need… for Speed (v7.66.0): fast 4+ letter words in a row, timed in play seconds
      // (pop-ups and pauses don't count against you). Pays from the 2nd: +25, +50... up to +150.
      if (newState.activeCharms.some(c => c.id === 'needForSpeed')) {
          const playMs = quizMsRef.current;
          const since = newState.speedLastMs != null ? Math.max(0, playMs - newState.speedLastMs) / 1000 : null;
          const streak = nextSpeedStreak(newState.speedStreak ?? 0, word.length, since);
          const pts = speedStreakPoints(streak);
          newState.speedStreak = streak;
          newState.speedLastMs = playMs;
          if (pts > 0) {
              scoreResult.totalScore += pts;
              scoreResult.bonuses.push({ name: 'I Feel the Need… for Speed', description: `+${pts} pts (${streak} fast words in a row)` });
          }
      }
      const scoreBeforeEncore = scoreResult.totalScore;
      
      // Nicole's Grace Check
      if (newState.activeCharms.some(c => c.id === 'nicolesGrace')) {
          const endsInVowel = VOWELS.has(word.toUpperCase().slice(-1));
          if (word.toUpperCase().includes('M') || endsInVowel) {
              const bonus = CHARM_BONUS.nicolesGrace;
              scoreResult.totalScore += bonus;
              scoreResult.bonuses.push({ name: "Nicole's Grace", description: `+${bonus} pts` });
          }
      }

      if (newState.pianoManEncoreActive) {
          const bonus = CHARM_BONUS.pianoMan;
          scoreResult.totalScore += bonus;
          scoreResult.bonuses.push({ name: "Piano Man Encore", description: `+${bonus} pts`});
          showMessage(`🎹 Piano Man Encore! +${bonus} bonus points.`, 2000);
      }
      if (newState.activeCharms.some(c => c.id === 'christiansHoodieMode')) {
          if (timeSinceLast < CHARM_BONUS.christiansHoodieSeconds * 1000 && /[GAM]/.test(word.toUpperCase())) {
              const bonus = CHARM_BONUS.christiansHoodie;
              scoreResult.totalScore += bonus;
              scoreResult.bonuses.push({ name: "Christian’s Hoodie Mode", description: `+${bonus} pts`});
              showMessage(`🎮 Hoodie Mode! +${bonus} bonus points.`, 2000);
          }
      }

      if (newState.activePowerPlays.multiverseOfSadness) {
          const timeBonus = Math.min(TIME_BONUS.multiverseCap, Math.round(scoreResult.totalScore / 2));
          scoreResult.totalScore = Math.floor(scoreResult.totalScore / 2);
          newState.ppTimeBonus = (newState.ppTimeBonus || 0) + timeBonus;
          scoreResult.bonuses.push({ name: "In Time", description: `In Time: /2 Score, +${timeBonus}s next round`});
          showMessage(`🌀 Multiverse: +${timeBonus}s next round!`, 3000);
      }

      // Charm Bonuses that add on top
      if (newState.activeCharms.some(c => c.id === 'downToYourBoxers') && newState.strikes >= maxStrikesFor(newState) - 1) {
        const bonus = CHARM_BONUS.boxers;
        scoreResult.totalScore += bonus;
        scoreResult.bonuses.push({ name: 'Down to Your Boxers', description: `+${bonus} pts` });
      }
      const currentHour = new Date().getHours();
      if (newState.activeCharms.some(c => c.id === 'buffyBonus') && (currentHour >= 20 || currentHour < 8)) {
        scoreResult.totalScore += CHARM_BONUS.buffy;
        scoreResult.bonuses.push({ name: 'Buffy Bonus', description: `+${CHARM_BONUS.buffy} pts` });
      }
      if (newState.activeCharms.some(c => c.id === 'totallyClueless') && originalWordScore < CHARM_BONUS.totallyCluelessBelow) {
        scoreResult.totalScore += CHARM_BONUS.totallyClueless;
        scoreResult.bonuses.push({ name: 'Totally Clueless', description: `+${CHARM_BONUS.totallyClueless} pts` });
      }
      if (newState.activeCharms.some(c => c.id === 'hesOnFire') && time > CHARM_BONUS.hesOnFireAbove) {
        scoreResult.totalScore += CHARM_BONUS.hesOnFire;
        scoreResult.bonuses.push({ name: "He's On Fire!", description: `+${CHARM_BONUS.hesOnFire} pts` });
      }
      const hasCharm = (id: string) => newState.activeCharms.some(c => c.id === id);
      const addTime = (seconds: number) => { newState.multiverseTimeBonus = (newState.multiverseTimeBonus || 0) + seconds; };
      // Supermarket Sweep: a word played within a few seconds of the hand being dealt.
      if (hasCharm('supermarketSweep') && newState.roundStartClock !== undefined && newState.roundStartClock - time <= CHARM_BONUS.supermarketSweepSeconds) {
        scoreResult.totalScore += CHARM_BONUS.supermarketSweep;
        scoreResult.bonuses.push({ name: 'Supermarket Sweep', description: `+${CHARM_BONUS.supermarketSweep} pts` });
      }
      // Hungry Hungry Hippos: the word uses every vowel in the hand (when it holds at least two).
      if (hasCharm('hungryHippos')) {
        const isVowelTile = (t: Tile) => VOWELS.has(t.letter);
        const rackVowels = [...(hand ?? []).filter((t): t is Tile => t !== null), ...submittedTiles].filter(isVowelTile).length;
        if (rackVowels >= CHARM_BONUS.hungryHipposMinVowels && submittedTiles.filter(isVowelTile).length === rackVowels) {
          scoreResult.totalScore += CHARM_BONUS.hungryHippos;
          scoreResult.bonuses.push({ name: 'Hungry Hungry Hippos', description: `+${CHARM_BONUS.hungryHippos} pts` });
        }
      }
      // Cliffhanger: words played with the clock nearly out add a little time.
      if (hasCharm('cliffhanger') && time <= TIME_BONUS.cliffhangerBelow) {
        addTime(TIME_BONUS.cliffhanger);
        scoreResult.bonuses.push({ name: 'Cliffhanger', description: `+${TIME_BONUS.cliffhanger}s next round` });
      }
      // Trade-off charms: points for time. They come last so nothing above can undo them.
      if (hasCharm('goSpeedRacer') && word.length === 3) {
        scoreResult.totalScore = 0;
        addTime(TIME_BONUS.goSpeedRacer);
        scoreResult.bonuses.push({ name: 'Go Speed Racer!', description: `0 pts, +${TIME_BONUS.goSpeedRacer}s next round` });
      }
      if (hasCharm('brewstersMillions')) {
        scoreResult.totalScore = Math.max(0, scoreResult.totalScore - CHARM_BONUS.brewstersMillionsCost);
        addTime(TIME_BONUS.brewstersMillions);
        scoreResult.bonuses.push({ name: "Brewster's Millions", description: `-${CHARM_BONUS.brewstersMillionsCost} pts, +${TIME_BONUS.brewstersMillions}s next round` });
      }
      // Vowel Lover's cost (v7.29): every word drains a little time from the next round.
      if (hasCharm('theValve')) {
        newState.ludicrousTimeCost = (newState.ludicrousTimeCost ?? 0) + CHARM_BONUS.theValveSeconds;
        scoreResult.bonuses.push({ name: "Vanna's Vowels", description: `-${CHARM_BONUS.theValveSeconds}s next round` });
      }
      if (hasCharm('hammerTime')) {
        scoreResult.totalScore = Math.max(0, scoreResult.totalScore - CHARM_BONUS.hammerTimeCost);
        scoreResult.bonuses.push({ name: 'Hammer Time', description: `-${CHARM_BONUS.hammerTimeCost} pts` });
      }
      // Survivor (v7.35): every word pays for each strike you're carrying.
      if (newState.strikes > 0 && newState.activeCharms.some(c => c.id === 'survivor')) {
          const pts = CHARM_BONUS.survivor * newState.strikes;
          scoreResult.totalScore += pts;
          scoreResult.bonuses.push({ name: 'Survivor', description: `+${pts} pts (${newState.strikes} ${newState.strikes === 1 ? 'strike' : 'strikes'})` });
      }

      // --- PERFECT 4-CHAIN LOGIC ---
      if (word.length === 4) {
          newState.perfectChainProgress++;
          const chainBonus = newState.perfectChainProgress * 20;
          scoreResult.totalScore += chainBonus;
          scoreResult.bonuses.push({ name: `4-Letter Chain! (x${newState.perfectChainProgress})`, description: `+${chainBonus} pts` });

          if (newState.perfectChainProgress === 4) {
              const perfectChainBonus = 444;
              scoreResult.totalScore += perfectChainBonus;
              scoreResult.bonuses.push({ name: 'Perfect 4-Chain!', description: `+${perfectChainBonus} pts` });
              
              soundService.playNESFanfare();
              const mainContainer = document.getElementById('main-container');
              if (mainContainer) {
                  mainContainer.classList.add('screen-shake');
                  setTimeout(() => mainContainer.classList.remove('screen-shake'), 500);
              }

              modalQueue.push({
                  type: 'info',
                  title: '⛓️ PERFECT 4-CHAIN! ⛓️',
                  content: `Four 4-letter words in a row! That's some serious skill! You've earned a massive 444 point bonus!`,
              });

              newState.perfectChainProgress = 0; // Reset for the next chain
          }
      } else {
          if (newState.perfectChainProgress > 0) {
              newState.perfectChainProgress = 0;
          }
      }
      
      // Cross the Road (v7.58.0): every 3rd word of 5+ letters pays, in a row or not (a short word or
      // a strike no longer sends the frog back).
      if (newState.activeCharms.some(c => c.id === 'crossTheRoad') && word.length >= CHARM_BONUS.crossTheRoadLetters) {
          const streak = (newState.frogStreak ?? 0) + 1;
          if (streak >= CHARM_BONUS.crossTheRoadWords) {
              scoreResult.totalScore += CHARM_BONUS.crossTheRoad;
              scoreResult.bonuses.push({ name: 'Cross the Road', description: `+${CHARM_BONUS.crossTheRoad} pts` });
              showMessage(`🐸 Crossed the road! +${CHARM_BONUS.crossTheRoad} points.`, 2500);
              newState.frogStreak = 0;
          } else {
              newState.frogStreak = streak;
          }
      }

      // Mixtape: remember the last letter (and grow the chain if this word continued it).
      if (newState.activeCharms.some(c => c.id === 'mixtape')) {
          const upper = word.toUpperCase();
          const prev = newState.mixtapeChain;
          const linked = !!prev?.next && upper.startsWith(prev.next);
          newState.mixtapeChain = { next: upper.slice(-1), links: linked ? prev!.links + 1 : 0 };
      }

      // 🦵 Major Award (v7.70.0, fragile): +50 a word, +50 more for every 10 words it has survived.
      if (newState.activeCharms.some(c => c.id === 'majorAward')) {
          const held = newState.majorAwardWords ?? 0;
          const bonus = Math.min(FRAGILE.majorAwardMax, FRAGILE.majorAwardBase + FRAGILE.majorAwardStep * Math.floor(held / FRAGILE.majorAwardEvery));
          scoreResult.totalScore += bonus;
          scoreResult.bonuses.push({ name: 'Major Award', description: `+${bonus} pts (${held} ${held === 1 ? 'word' : 'words'} survived)` });
          newState.majorAwardWords = held + 1;
      }
      // 🔮 Crystal Ball (v7.70.0, fragile): every word adds charm time.
      if (newState.activeCharms.some(c => c.id === 'crystalBall')) {
          newState.multiverseTimeBonus = (newState.multiverseTimeBonus || 0) + FRAGILE.crystalBallSeconds;
          scoreResult.bonuses.push({ name: 'Crystal Ball', description: `+${FRAGILE.crystalBallSeconds}s on your clock` });
      }
      // v8.25.0: two fragile charms with their own break rule. A word that breaks the rule pays nothing and breaks it.
      if (newState.activeCharms.some(c => c.id === 'rickyBobby')) {
          if (time > FRAGILE.rickyBobbyAbove) {
              scoreResult.totalScore += FRAGILE.rickyBobby;
              scoreResult.bonuses.push({ name: 'Ricky Bobby', description: `+${FRAGILE.rickyBobby} pts (${Math.floor(time)} sec on the clock)` });
          } else snaps.push({ id: 'rickyBobby', why: `you played a word with ${Math.max(0, Math.floor(time))} seconds on the clock (it needs more than ${FRAGILE.rickyBobbyAbove})` });
      }
      if (newState.activeCharms.some(c => c.id === 'larasIdol')) {
          if (word.length >= FRAGILE.larasIdolLetters) {
              scoreResult.totalScore += FRAGILE.larasIdol;
              scoreResult.bonuses.push({ name: "Lara's Idol", description: `+${FRAGILE.larasIdol} pts (${word.length} letters)` });
          } else snaps.push({ id: 'larasIdol', why: `${word.toUpperCase()} has ${word.length} letters (it needs ${FRAGILE.larasIdolLetters}+)` });
      }

      // Execute Order 66 check
      if (newState.activeCharms.some(c => c.id === 'executeOrder66')) {
        const hasDoubleLetter = /(.)\1/i.test(word);
        if (hasDoubleLetter) {
          newState.multiverseTimeBonus = (newState.multiverseTimeBonus || 0) + TIME_BONUS.executeOrder66;
          showMessage(`🛰️ Execute Order 66! +${TIME_BONUS.executeOrder66}s next round.`, 2500);
        }
      }

      // Sands of Time check
      if (newState.activeCharms.some(c => c.id === 'sandsOfTime') && word.length >= TIME_BONUS.sandsOfTimeLetters) {
        newState.multiverseTimeBonus = (newState.multiverseTimeBonus || 0) + TIME_BONUS.sandsOfTime;
        showMessage(`⏳ Sands of Time! +${TIME_BONUS.sandsOfTime}s next round.`, 2500);
      }
      
      // It's Over 9000! (v7.28): every charm bonus worth points on this word pays again.
      if (newState.activePowerPlays.over9000) {
          const charmNames = newState.activeCharms.map(c => c.name);
          const extra = scoreResult.bonuses
              .filter(b => charmNames.some(n => b.name.startsWith(n)))
              .reduce((sum, b) => sum + Number(/^\+(\d+) pts/.exec(b.description)?.[1] ?? 0), 0);
          if (extra > 0) {
              scoreResult.totalScore += extra;
              scoreResult.bonuses.push({ name: "It's Over 9000!", description: `+${extra} pts (charm points doubled)` });
          }
      }

      // --- 5. GAME STATE BONUSES (Refactored) ---
      const wordLocked = wordCeiling !== null;
      if (wordLocked && scoreResult.totalScore > wordCeiling!) {
          scoreResult.totalScore = wordCeiling!;
          scoreResult.bonuses.push({ name: `🔒 Locked at ${wordCeiling} ${wordCeiling === 1 ? 'pt' : 'pts'}`, description: "the bonuses above don't count" });
      }

      // --- v7.28 PowerPlays that settle on this word's points ---
      const V28 = POWER_PLAY_VALUES;
      const dropPP = (id: string) => {
          const { [id]: _gone, ...rest } = newState.activePowerPlays;
          newState.activePowerPlays = rest;
          newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== id);
      };
      const setPP = (id: string, value: unknown, description?: string) => {
          newState.activePowerPlays = { ...newState.activePowerPlays, [id]: value };
          if (description) newState.activeBuffs = newState.activeBuffs.map(b => (b.id === id ? { ...b, description } : b));
      };
      // 🛝 Chutes and Ladders (v8.25.0): a longer word climbs a rung; anything else slides down and ends it.
      const chutesState = newState.activePowerPlays.chutesAndLadders as { step: number; last: number } | undefined;
      if (chutesState && newState.roundType !== 'golden') {
          const rungs = POWER_PLAY_VALUES.chutesMultipliers;
          if (word.length > chutesState.last) {
              const step = chutesState.step + 1;
              if (step >= rungs.length) { dropPP('chutesAndLadders'); showMessage(`🛝 Top of the ladder! x${rungs[rungs.length - 1]} and done.`, 2500); }
              else setPP('chutesAndLadders', { step, last: word.length }, `Rung ${step + 1} of ${rungs.length}: play a word longer than ${word.length} letters for x${rungs[step]}.`);
          } else {
              dropPP('chutesAndLadders');
              showMessage(`🛝 Down the chute: ${word.toUpperCase()} wasn't longer than ${chutesState.last} letters.`, 2800);
              eventLogQueue.push({ type: 'event', id: `pp-chutes-${now}`, name: 'Chutes and Ladders', icon: '🛝', description: `Slid down a chute: ${word.toUpperCase()} wasn't longer than ${chutesState.last} letters.`, scoreChange: 0, cumulativeScore: runningScore });
          }
      }
      // 🧭 Jack Sparrow's Compass (v8.25.0): the lit secret word lasts until the next valid word.
      if (newState.compass) newState.compass = null;
      // The Price Is Right: did the word make the bid? (The prize is paid below, outside the word.)
      // A missed bid costs points (bids armed before v7.28.3 carry no miss cost).
      const priceBid = newState.activePowerPlays.priceIsRight as { bid: number; prize: number; miss?: number } | undefined;
      const priceMade = !!priceBid && scoreResult.totalScore >= priceBid.bid;
      const pricePaid = priceBid && priceMade ? prizeFor(priceBid.prize, prizeLevel) : 0;
      const priceMiss = priceBid && !priceMade ? (priceBid.miss ?? 0) : 0;
      if (priceBid) {
          dropPP('priceIsRight');
          modalQueue.push(outcome(ppById('priceIsRight'), priceMade ? `ACTUAL RETAIL: ${scoreResult.totalScore}. +${pricePaid}!` : `ACTUAL RETAIL: ${scoreResult.totalScore}${priceMiss ? `. -${priceMiss}` : ''}`, priceMade ? `You bid ${priceBid.bid}+ and ${word.toUpperCase()} made it. Come on down!` : `You bid ${priceBid.bid}+ but ${word.toUpperCase()} scored ${scoreResult.totalScore}.${priceMiss ? ` You overbid and lose ${priceMiss} points.` : ' No prize this time.'}`, priceMade ? 'win' : 'lose'));
      }
      // Psychic Friends Network (v7.54.0): did the word match the called length? Paid below, outside
      // the word, like The Price Is Right. A call armed by the old tile-peek version just ends.
      const psychic = newState.activePowerPlays.psychicFriends as { letters?: number; prize?: number; orMore?: boolean } | undefined;
      const psychicCalled = !!psychic && typeof psychic.letters === 'number';
      const psychicMade = psychicCalled && (psychic!.orMore ? word.length >= psychic!.letters! : word.length === psychic!.letters);
      const psychicPaid = psychicMade ? prizeFor(psychic!.prize ?? 0, prizeLevel) : 0;
      if (psychic) {
          dropPP('psychicFriends');
          if (psychicCalled) {
              const call = `${psychic!.letters}${psychic!.orMore ? '+' : ''} letters`;
              modalQueue.push(outcome(ppById('psychicFriends'), psychicMade ? `THE PSYCHIC WAS RIGHT! +${psychicPaid}` : `THE SPIRITS WERE CLOUDY`,
                  psychicMade ? `You called ${call} and ${word.toUpperCase()} has ${word.length}. Your psychic friend saw it coming!` : `You called ${call}, but ${word.toUpperCase()} has ${word.length}. No charge for the call.`, psychicMade ? 'win' : 'neutral'));
          }
      }
      // Scrooge's Money Bin (v7.29.1): a big enough next word earns credits (paid outside the run).
      if (newState.activePowerPlays.scroogeSwipe) {
          const made = scoreResult.totalScore >= V28.moneyBinScore;
          dropPP('scroogeSwipe');
          if (made) {
              onLexCoinChange(V28.moneyBinCredits, `🎩 Money Bin: +${V28.moneyBinCredits}`);
              eventLogQueue.push({ type: 'event', id: `pp-scroogeSwipe-${now}`, name: 'Scrooge’s Money Bin', icon: '🎩', description: `${word.toUpperCase()} scored ${scoreResult.totalScore}: +${V28.moneyBinCredits} Credits.`, scoreChange: 0, cumulativeScore: runningScore });
          }
          modalQueue.push(outcome(ppById('scroogeSwipe'), made ? `+${V28.moneyBinCredits} CREDITS!` : 'THE BIN STAYS SHUT', made ? `${word.toUpperCase()} scored ${scoreResult.totalScore}. Swimming in money! Spend the Credits in Vibez.` : `${word.toUpperCase()} scored ${scoreResult.totalScore} (you needed ${V28.moneyBinScore}+). No Credits this time, and nothing lost.`, made ? 'win' : 'neutral'));
      }
      // Time Capsule: a capsule already buried counts down; a fresh one buries this word.
      let capsulePaid = 0;
      const capsule = newState.activePowerPlays.timeCapsule as true | { points: number; words: number } | undefined;
      if (capsule && capsule !== true) {
          if (capsule.words > 1) {
              setPP('timeCapsule', { ...capsule, words: capsule.words - 1 }, `Buried: ${capsule.points} points, back in ${capsule.words - 1} ${capsule.words - 1 === 1 ? 'word' : 'words'}.`);
          } else {
              capsulePaid = capsule.points;
              dropPP('timeCapsule');
              modalQueue.push(outcome(ppById('timeCapsule'), `CAPSULE OPENED: +${capsule.points}`, `The word you buried came back x${V28.timeCapsuleMultiplier}.`, capsule.points ? 'win' : 'neutral'));
          }
      } else if (capsule === true) {
          const buried = scoreResult.totalScore * V28.timeCapsuleMultiplier;
          setPP('timeCapsule', { points: buried, words: V28.timeCapsuleWords }, `Buried: ${buried} points, back in ${V28.timeCapsuleWords} words.`);
          scoreResult.bonuses.push({ name: 'Time Capsule', description: `Buried: ${buried} pts in ${V28.timeCapsuleWords} words` });
          scoreResult.totalScore = 0;
          showMessage(`📦 ${word.toUpperCase()} is buried. It comes back as +${buried} in ${V28.timeCapsuleWords} words.`, 3000);
      }
      // ⭕ Center Square (v7.74.0): this word claims one open square it fits; after the last word (or
      // a full board) the lines pay, outside the word.
      let centerPaid = 0, centerLines = 0;
      const squares = newState.activePowerPlays.centerSquare as { board: string[]; got: boolean[]; words: number } | undefined;
      if (squares) {
          const slot = centerSquareClaim(squares.board, squares.got, word);
          const got = slot === null ? squares.got : squares.got.map((g, i) => g || i === slot);
          const words = squares.words - 1;
          const full = got.every(Boolean);
          scoreResult.bonuses.push({ name: '⭕ Center Square', description: slot === null ? `no open square fits ${word.toUpperCase()}` : `claimed ${CENTER_SQUARES[squares.board[slot]].label}${full ? ' (full board!)' : ''}` });
          if (words <= 0 || full) {
              dropPP('centerSquare');
              centerLines = centerSquareLines(got);
              centerPaid = prizeFor(centerSquarePrize(got), prizeLevel);
              const grid = [0, 3, 6].map(r => [r, r + 1, r + 2].map(i => (got[i] ? '⭕' : '⬛')).join('')).join('\n');
              modalQueue.push(outcome(ppById('centerSquare'), full ? `FULL BOARD! +${centerPaid}` : centerLines ? `${centerLines} ${centerLines === 1 ? 'LINE' : 'LINES'}: +${centerPaid}` : 'NO LINES THIS TIME',
                  `${grid}\n\n${got.filter(Boolean).length} of 9 squares claimed, ${centerLines} ${centerLines === 1 ? 'line' : 'lines'} of three.${full ? ` The full board pays +${POWER_PLAY_VALUES.centerSquareFull} more.` : ''}`, centerPaid ? 'win' : 'neutral'));
          } else {
              setPP('centerSquare', { ...squares, got, words }, `${got.filter(Boolean).length}/9 squares, ${centerSquareLines(got)} lines, ${words} words left.`);
          }
      }
      runningScore += scoreResult.totalScore;
      const wordPoints = scoreResult.totalScore;
      if (centerPaid) {
          runningScore += centerPaid;
          eventLogQueue.push({ type: 'event', id: `pp-centerSquare-${now}`, name: 'Center Square', icon: '⭕', description: `${centerLines} ${centerLines === 1 ? 'line' : 'lines'} on the board: +${centerPaid}.`, scoreChange: centerPaid, cumulativeScore: runningScore });
      }
      if (pricePaid) {
          runningScore += pricePaid;
          eventLogQueue.push({ type: 'event', id: `pp-priceIsRight-${now}`, name: 'The Price Is Right', icon: '🏷️', description: `Bid ${priceBid!.bid}+, ${word.toUpperCase()} made it: +${pricePaid}.`, scoreChange: pricePaid, cumulativeScore: runningScore });
      }
      if (psychicPaid) {
          runningScore += psychicPaid;
          eventLogQueue.push({ type: 'event', id: `pp-psychicFriends-${now}`, name: 'Psychic Friends Network', icon: '🔮', description: `Called ${psychic!.letters}${psychic!.orMore ? '+' : ''} letters, ${word.toUpperCase()} had ${word.length}: +${psychicPaid}.`, scoreChange: psychicPaid, cumulativeScore: runningScore });
      }
      if (priceMiss) {
          const lost = Math.min(priceMiss, runningScore);
          runningScore -= lost;
          eventLogQueue.push({ type: 'event', id: `pp-priceIsRight-${now}`, name: 'The Price Is Right', icon: '🏷️', description: `Bid ${priceBid!.bid}+, ${word.toUpperCase()} missed it: -${lost}.`, scoreChange: -lost, cumulativeScore: runningScore });
      }
      if (capsulePaid) {
          runningScore += capsulePaid;
          eventLogQueue.push({ type: 'event', id: `pp-timeCapsule-${now}`, name: 'Time Capsule', icon: '📦', description: `The buried word came back: +${capsulePaid}.`, scoreChange: capsulePaid, cumulativeScore: runningScore });
      }
      // Tamagotchi: 4+ letter words feed the pet; a shorter one and it runs off with the pot.
      const pet = newState.activePowerPlays.tamagotchi as { feeds: number } | undefined;
      if (pet) {
          const tama = ppById('tamagotchi');
          if (word.length >= V28.tamagotchiLetters) {
              const feeds = pet.feeds + 1;
              const pot = tamagotchiPot(feeds);
              if (feeds >= V28.tamagotchiWords) {
                  dropPP('tamagotchi');
                  const paid = prizeFor(pot, prizeLevel);
                  runningScore += paid;
                  eventLogQueue.push({ type: 'event', id: `pp-tamagotchi-${now}`, name: tama.name, icon: tama.icon, description: `Fed ${feeds} times and fully grown: +${paid}.`, scoreChange: paid, cumulativeScore: runningScore });
                  modalQueue.push(outcome(tama, `FULLY GROWN! +${paid}`, `${feeds} good meals in a row. Your pet pays out its whole pot${paid !== pot ? ` (${pot}, boosted to ${paid} at level ${prizeLevel})` : ''}.`, 'win'));
              } else {
                  setPP('tamagotchi', { feeds }, `Fed ${feeds}/${V28.tamagotchiWords}. Pot: ${pot}. Next ${V28.tamagotchiLetters}+ letter word adds +${tamagotchiFeed(feeds + 1)}.`);
                  showMessage(`🥚 Yum! Fed ${feeds}/${V28.tamagotchiWords}, pot ${pot}.`, 2000);
              }
          } else {
              dropPP('tamagotchi');
              modalQueue.push(outcome(tama, 'IT RAN AWAY', `${word.toUpperCase()} was too small a meal (${V28.tamagotchiLetters}+ letters keeps it fed). It took its pot of ${tamagotchiPot(pet.feeds)} with it.`, 'lose'));
          }
      }
      // Schrute Bucks (v7.58.0): a beet farm. Each B, E or T in the next words pays right away, with
      // that word (a prize, so it grows with the level). It used to bank the bucks until the last word.
      const farm = newState.activePowerPlays.schruteBucks as { words: number; pot: number } | undefined;
      if (farm && typeof farm === 'object') {
          const farmPP = ppById('schruteBucks');
          const letters = word.toUpperCase().split('').filter(ch => V28.schruteBucksLetters.includes(ch)).length;
          const paid = prizeFor(letters * V28.schruteBucksPerLetter, prizeLevel);
          const pot = farm.pot + paid;
          const left = farm.words - 1;
          if (paid) {
              runningScore += paid;
              scoreResult.bonuses.push({ name: `💵 Schrute Bucks (${letters} × B/E/T)`, description: `+${paid} pts` });
              eventLogQueue.push({ type: 'event', id: `pp-schruteBucks-${now}`, name: farmPP.name, icon: farmPP.icon, description: `${word.toUpperCase()}: ${letters} B/E/T paid ${paid}.`, scoreChange: paid, cumulativeScore: runningScore });
          }
          if (left > 0) {
              setPP('schruteBucks', { words: left, pot }, `Beet farm: every B, E or T pays ${V28.schruteBucksPerLetter} for ${left} more ${left === 1 ? 'word' : 'words'}. ${pot} so far.`);
              showMessage(paid ? `💵 +${paid} Schrute Bucks (${letters} × B/E/T) · ${left} ${left === 1 ? 'word' : 'words'} left` : `💵 No B, E or T in that one. ${left} ${left === 1 ? 'word' : 'words'} left`, 2200);
          } else {
              dropPP('schruteBucks');
              showMessage(pot ? `💵 Beet season's over: +${pot} in all. Bears. Beets. Battlestar Galactica.` : `💵 No B, E or T in ${V28.schruteBucksWords} words. Dwight is disappointed.`, 3000);
          }
      }
      // Smell Ya Later!: your words' points against the rival's points per second.
      // The rival scores per real second of play (v7.36.2): it used the bank clock, which runs up to
      // x2 at high levels and jumps +5 s on Shuffle (wiping the rival's points). Older saves fall back.
      const race = newState.activePowerPlays.smellYaLater as { words: number; mine: number; rival: number; clock?: number; startMs?: number; rate?: number } | undefined;
      if (race) {
          const rivalPP = ppById('smellYaLater');
          const nowMs = quizMsRef.current;
          const startClock = race.clock ?? newState.roundStartClock ?? time;
          const seconds = race.startMs !== undefined ? Math.max(0, nowMs - race.startMs) / 1000 : startClock - time;
          const mine = race.mine + wordPoints;
          const rival = race.rival + rivalScore(seconds, race.rate);
          const left = race.words - 1;
          if (left > 0) {
              setPP('smellYaLater', { words: left, mine, rival, startMs: nowMs, rate: race.rate }, `You ${mine}, rival ${rival}. ${left} ${left === 1 ? 'word' : 'words'} to go.`);
              showMessage(`🏃 You ${mine} · Rival ${rival}`, 2000);
          } else {
              dropPP('smellYaLater');
              const won = mine > rival;
              const rivalPrize = prizeFor(V28.rivalPrize, prizeLevel);
              if (won) runningScore += rivalPrize;
              eventLogQueue.push({ type: 'event', id: `pp-smellYaLater-${now}`, name: rivalPP.name, icon: rivalPP.icon, description: `You ${mine}, rival ${rival}: ${won ? `won +${rivalPrize}` : 'he won'}.`, scoreChange: won ? rivalPrize : 0, cumulativeScore: runningScore });
              modalQueue.push(outcome(rivalPP, won ? `YOU WIN! +${rivalPrize}` : 'YOUR RIVAL WINS', `You ${mine}, rival ${rival}. ${won ? 'Smell ya later!' : 'He scores while you think. Play faster next time.'}`, won ? 'win' : 'lose'));
          }
      }
      // Winner Winner Chicken Dinner: each valid word deals a card to the count.
      const dinner = newState.activePowerPlays.chickenDinner as { total: number; last?: string } | undefined;
      if (dinner) {
          const dinnerPP = ppById('chickenDinner');
          const dealt = blackjackCard(dinner.total);
          const total = dinner.total + dealt.value;
          const target = V28.blackjackTarget;
          if (total > target) {
              dropPP('chickenDinner');
              modalQueue.push(outcome(dinnerPP, `BUST! ${total}`, `${word.toUpperCase()} dealt you a ${dealt.face} (${dealt.value}), over ${target}. No payout.`, 'lose'));
          } else if (total === target) {
              dropPP('chickenDinner');
              const pts = prizeFor(blackjackPayout(total), prizeLevel);
              runningScore += pts;
              eventLogQueue.push({ type: 'event', id: `pp-chickenDinner-${now}`, name: dinnerPP.name, icon: dinnerPP.icon, description: `Hit ${target} exactly: +${pts}.`, scoreChange: pts, cumulativeScore: runningScore });
              modalQueue.push(outcome(dinnerPP, `${target}! +${pts}`, `Dealt a ${dealt.face}. Winner winner, chicken dinner!`, 'win'));
          } else {
              setPP('chickenDinner', { total, last: dealt.face }, `Count: ${total} (last card ${dealt.face}). Tap the 🍗 chip to stand, or keep playing (over ${target} busts).`);
              showMessage(`🍗 Dealt ${dealt.face}: count ${total}${blackjackPayout(total) ? ` (stand for +${prizeFor(blackjackPayout(total), prizeLevel)})` : ''}`, 2200);
          }
      }

      // Inception (v7.62.0): every everyday word hiding inside this one pays (a prize, outside the word).
      const dream = newState.activePowerPlays.inception as { words: number } | undefined;
      if (dream) {
          const dreamPP = ppById('inception');
          const hidden = await dictionaryService.hiddenWords(word).catch(() => [] as string[]);
          const paid = prizeFor(hidden.length * POWER_PLAY_VALUES.inceptionPerWord, prizeLevel);
          const left = (dream.words ?? POWER_PLAY_VALUES.inceptionWords) - 1;
          if (paid > 0) {
              runningScore += paid;
              scoreResult.bonuses.push({ name: `🌀 Inception (${hidden.join(', ')})`, description: `+${paid} pts` });
              eventLogQueue.push({ type: 'event', id: `pp-inception-${now}`, name: dreamPP.name, icon: dreamPP.icon, description: `${word.toUpperCase()} hid ${hidden.join(', ')}: +${paid}.`, scoreChange: paid, cumulativeScore: runningScore });
          }
          const said = paid > 0 ? `🌀 ${word.toUpperCase()} hid ${hidden.join(', ')}: +${paid}` : `🌀 Nothing hiding in ${word.toUpperCase()}`;
          if (left > 0) {
              setPP('inception', { words: left }, `Every real word hiding inside your next ${left === 1 ? 'word' : `${left} words`} pays +${prizeFor(POWER_PLAY_VALUES.inceptionPerWord, prizeLevel)}.`);
              showMessage(`${said} · ${left} ${left === 1 ? 'word' : 'words'} left`, 2400);
          } else {
              dropPP('inception');
              showMessage(`${said}. We need to go deeper… next time.`, 2600);
          }
      }
      // Jenga! (v7.62.0): each valid word of jengaMinLetters+ letters adds a block; a shorter word
      // topples the tower (strikes and invalid words topple it in ADD_STRIKE). The top block cashes out.
      const tower = newState.activePowerPlays.jenga as { blocks: number } | undefined;
      if (tower) {
          const jengaPP = ppById('jenga');
          const V = POWER_PLAY_VALUES;
          if (word.length < V.jengaMinLetters) {
              dropPP('jenga');
              eventLogQueue.push({ type: 'event', id: `pp-jenga-${now}`, name: jengaPP.name, icon: jengaPP.icon, description: `${word.toUpperCase()} was under ${V.jengaMinLetters} letters: the tower fell (${tower.blocks} blocks lost).`, scoreChange: 0, cumulativeScore: runningScore });
              modalQueue.push(outcome(jengaPP, 'TOPPLED!', `${word.toUpperCase()} has under ${V.jengaMinLetters} letters, so the tower of ${tower.blocks} ${tower.blocks === 1 ? 'block' : 'blocks'} came down. The pot of ${prizeFor(jengaPot(tower.blocks), prizeLevel)} is gone.`, 'lose'));
          } else {
              const blocks = tower.blocks + 1;
              const pot = prizeFor(jengaPot(blocks), prizeLevel);
              if (blocks >= V.jengaBlocks) {
                  dropPP('jenga');
                  runningScore += pot;
                  eventLogQueue.push({ type: 'event', id: `pp-jenga-${now}`, name: jengaPP.name, icon: jengaPP.icon, description: `Topped out at ${blocks} blocks: +${pot}.`, scoreChange: pot, cumulativeScore: runningScore });
                  modalQueue.push(outcome(jengaPP, `TOPPED OUT! +${pot.toLocaleString()}`, `${blocks} blocks and it never wobbled. The whole tower cashes in.`, 'win'));
              } else {
                  setPP('jenga', { blocks }, `Tower: ${blocks} ${blocks === 1 ? 'block' : 'blocks'}, ${pot} in the pot. Hold the 🧱 chip to cash out. A word under ${V.jengaMinLetters} letters, an invalid word or a strike topples it.`);
                  showMessage(`🧱 Block ${blocks}: pot ${pot} · next block +${prizeFor(V.jengaStep * (blocks + 1), prizeLevel)}`, 2400);
              }
          }
      }

      // Daily Double and Pop Quiz, Hotshot (v7.25) settle on this word. Separate from the word's
      // own points, so a locked word still settles the bet.
      // Mission: Impossible: each 5+ letter word counts down the promise; a shorter one breaks it.
      // Mission: Impossible (v7.55.0): pull off the dealt mission within a few words for the prize.
      // Paid outside the word; failing costs nothing. A promise armed by the old version just ends.
      const mission = newState.activePowerPlays.missionImpossible as { words: number; mission?: string } | undefined;
      if (mission) {
          const m = missionById(mission.mission);
          const dropMission = () => {
              const { missionImpossible: _m, ...rest } = newState.activePowerPlays;
              newState.activePowerPlays = rest;
              newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'missionImpossible');
          };
          if (!m) dropMission();
          else if (m.test(word.toUpperCase())) {
              dropMission();
              const paid = prizeFor(POWER_PLAY_VALUES.missionPrize, prizeLevel);
              runningScore += paid;
              eventLogQueue.push({ type: 'event', id: `pp-mission-${now}`, name: 'Mission: Impossible', icon: '🕵️', description: `Mission complete with ${word.toUpperCase()}: +${paid}.`, scoreChange: paid, cumulativeScore: runningScore });
              modalQueue.push(outcome(ppById('missionImpossible'), `MISSION COMPLETE: +${paid}`, `${word.toUpperCase()} did it: ${m.text.toLowerCase()}. This message will self-destruct.`, 'win'));
          } else if (mission.words > 1) {
              newState.activePowerPlays = { ...newState.activePowerPlays, missionImpossible: { ...mission, words: mission.words - 1 } };
              showMessage(`🕵️ Not yet. ${mission.words - 1} ${mission.words - 1 === 1 ? 'word' : 'words'} left: ${m.text.toLowerCase()}.`, 2500);
          } else {
              dropMission();
              eventLogQueue.push({ type: 'event', id: `pp-mission-${now}`, name: 'Mission: Impossible', icon: '🕵️', description: `Mission failed: ${m.text.toLowerCase()}. Nothing lost.`, scoreChange: 0, cumulativeScore: runningScore });
              modalQueue.push(outcome(ppById('missionImpossible'), 'MISSION FAILED', `The mission was: ${m.text.toLowerCase()}. No harm done. This message will self-destruct.`, 'neutral'));
          }
      }
      const daily = newState.activePowerPlays.dailyDouble as { wager: number } | undefined;
      if (daily) {
          const V = POWER_PLAY_VALUES;
          const { dailyDouble: _d, ...rest } = newState.activePowerPlays;
          newState.activePowerPlays = rest;
          newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'dailyDouble');
          const won = word.length >= V.dailyDoubleLetters;
          // v7.58.0: a win pays the flat prize (grows with the level); a loss costs the bet.
          const change = won ? prizeFor(V.dailyDoubleWin, prizeLevel) : -Math.min(daily.wager, runningScore);
          runningScore += change;
          eventLogQueue.push({ type: 'event', id: `pp-dailyDouble-${now}`, name: 'Daily Double', icon: '❓', description: won ? `${word.toUpperCase()} has ${word.length} letters: won ${change}.` : `${word.toUpperCase()} is under ${V.dailyDoubleLetters} letters: lost the wager.`, scoreChange: change, cumulativeScore: runningScore });
          modalQueue.push(outcome(ppById('dailyDouble'), won ? `CORRECT! +${change} POINTS` : `WRONG! ${change} POINTS`, won ? `${word.toUpperCase()} has ${word.length} letters. Your ${daily.wager} bet wins ${change}.` : `${word.toUpperCase()} has only ${word.length} letters (you needed ${V.dailyDoubleLetters}+). You lose your ${daily.wager} bet.`, won ? 'win' : 'lose'));
      }
      runningScore += gradePopQuiz(runningScore);

      const isSuperHand = ((hand ?? []).filter(t => t !== null).length === 0);
      if (isSuperHand && !wordLocked) {
          const superHandBonus = SUPER_HAND_BONUS;
          runningScore += superHandBonus;
          scoreResult.bonuses.push({ name: "Super Hand", description: `+${superHandBonus} pts`});
          eventLogQueue.push({ type: 'event', id: `super-hand-${Date.now()}`, name: 'Super Hand!', icon: '✨', description: 'Cleared the entire hand in one word!', scoreChange: superHandBonus, cumulativeScore: runningScore });

          const superHandText = `You've assembled the perfect hand. Consider it a snap. +${SUPER_HAND_BONUS}`;
          modalQueue.push({ type: 'super-hand', title: '✨ SUPER HAND! ✨', content: superHandText, data: { points: superHandBonus } });
      }

      if (word.length === 8 && !wordLocked) {
          const niceRackBonus = 555;
          runningScore += niceRackBonus;
          scoreResult.bonuses.push({ name: "Whoa, Nice Rack!", description: `+${niceRackBonus} pts`});
          modalQueue.push({ 
              type: 'info', 
              title: '😈 "WHOA, NICE RACK!" 😜', 
              content: "Hot dang, you slapped down an 8-letter word that’s turning heads! That full rack’s so loaded, it’s practically bursting—giggity giggity GOO! You’re strutting that word board with a wink and a grin, you sly dog, you.\n\n+555 bonus points! Ohhh yeah!" 
          });
      }

      if (!wordLocked && newState.activeCharms.some(c => c.id === 'fluxCapacitor') && (totalWordsSubmitted) % CHARM_BONUS.fluxCapacitorEvery === 0) {
          const bonus = CHARM_BONUS.fluxCapacitor;
          runningScore += bonus;
          scoreResult.bonuses.push({ name: "Flux Capacitor", description: `+${bonus} pts`});
          showMessage(`🕰️ Flux Capacitor! +${bonus} bonus points.`, 2500);
      }
      if (!wordLocked && newState.activeCharms.some(c => c.id === 'thrillerNight') && (totalWordsSubmitted) % 4 === 0) {
        const thrillerBonus = CHARM_BONUS.thrillerNight;
        runningScore += thrillerBonus;
        scoreResult.bonuses.push({ name: 'Thriller Night', description: `+${thrillerBonus} pts` });
        showMessage(`🧟 Thriller Night! +${thrillerBonus} points.`, 3000);
      }
      
      // --- STREAK BONUSES ---
      newState.consecutiveSuccesses++;
      newState.longestStreak = Math.max(newState.longestStreak, newState.consecutiveSuccesses);
      let shouldResetStreak = false;

      // Glitch in the Code check
      if (newState.activeCharms.some(c => c.id === 'glitchInTheCode')) {
          if (newState.consecutiveSuccesses >= 6) {
              newState.glitchActive = true;
              shouldResetStreak = true;
              showMessage(`🤖 Glitch in the Code! +${TIME_BONUS.glitchInTheCode}s next round.`, 3000);
          }
      }
      
      // Golden Snitch check
      // Each catch needs a longer streak (5, 8, 12); after the last one the Snitch flies away.
      const snitchCharmActive = newState.activeCharms.some(c => c.id === 'goldenSnitch');
      const snitchCatches = newState.snitchCatches ?? 0;
      const snitchTarget = snitchTargetFor(snitchCatches);
      if (snitchCharmActive && snitchTarget !== null && newState.consecutiveSuccesses >= snitchTarget) {
          const snitchBonus = GAMEPLAY.snitchBonus;
          runningScore += snitchBonus;
          scoreResult.bonuses.push({ name: "Golden Snitch", description: `+${snitchBonus} pts`});
          shouldResetStreak = true;
          newState.snitchCatches = snitchCatches + 1;
          const nextTarget = snitchTargetFor(snitchCatches + 1);
          if (nextTarget === null) {
              newState.activeCharms = newState.activeCharms.filter(c => c.id !== 'goldenSnitch');
              newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'goldenSnitch');
              modalQueue.push({ type: 'info', title: '🕊️ Golden Snitch Caught!', content: `${snitchTarget} words in a row! +${snitchBonus} points. That was the last catch: the Snitch flies away and frees up its charm slot.` });
          } else {
              modalQueue.push({ type: 'info', title: '🕊️ Golden Snitch Caught!', content: `${snitchTarget} words in a row! +${snitchBonus} points. It's faster now: catch it again with ${nextTarget} in a row.` });
          }
      }

      if (shouldResetStreak) {
          newState.consecutiveSuccesses = 0;
      }

      // Boss round: does this word follow the boss rule? Every valid word still scores normally.
      const bossRound = newState.boss;
      const boss = bossById(bossRound?.id);
      if (bossRound && !boss) newState.boss = null;
      if (bossRound && boss) {
          const rack = [...(hand ?? []).filter((t): t is Tile => t !== null), ...submittedTiles];
          // This word isn't in the log yet, so the log's last valid word is the one before it.
          const lastWord = [...newState.log].reverse().find(e => e.type === 'word' && e.status === 'valid') as WordLogEntry | undefined;
          const bossCtx = { last: (lastWord?.word ?? '').toUpperCase(), score: scoreResult.totalScore, lastScore: lastWord?.score ?? 0 };
          const followed = boss.check(word.toUpperCase(), rack, bossCtx);
          const missWhy = followed ? '' : boss.missReason?.(word.toUpperCase(), rack, bossCtx) ?? '';
          // Hadouken! (v7.28): a word that breaks the rule still counts as a hit.
          const hadouken = newState.activePowerPlays.hadouken as { hits: number } | undefined;
          const hit = followed || !!hadouken;
          if (!followed && hadouken) {
              if (hadouken.hits > 1) {
                  newState.activePowerPlays = { ...newState.activePowerPlays, hadouken: { hits: hadouken.hits - 1 } };
              } else {
                  const { hadouken: _used, ...rest } = newState.activePowerPlays;
                  newState.activePowerPlays = rest;
                  newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'hadouken');
              }
              scoreResult.bonuses.push({ name: '💥 Hadouken!', description: 'counts as a hit' });
          }
          const need = bossHitsToWin(newState, boss);
          const { round, outcome } = advanceBoss(bossRound, hit, need, bossCloseHits(boss));
          const hits = bossRound.hits + (hit ? 1 : 0);
          const fightWord = BOSS.words - bossRound.wordsLeft + 1;
          scoreResult.bonuses.push(hit
              ? { name: `👊 HIT on ${boss.name} (word ${fightWord} of ${BOSS.words})`, description: `${hits}/${need} hits` }
              : { name: `💨 MISS: ${boss.name} dodged (word ${fightWord} of ${BOSS.words})`, description: `${missWhy || `broke ${boss.rule}`} · ${hits}/${need} hits` });
          newState.boss = round;
          if (hit && newState.activeCharms.some(c => c.id === 'doubleDragon')) {
              runningScore += CHARM_BONUS.doubleDragon;
              scoreResult.bonuses.push({ name: 'Double Dragon', description: `+${CHARM_BONUS.doubleDragon} pts` });
          }
          if (outcome) {
              trackMission({ type: 'boss', id: boss.id, outcome, hits });
              sendStat({ type: 'boss_end', boss: boss.id, number: bossRound.number, outcome, hits });
              recordBossResult(boss.id, outcome);
          }
          // Grudge Match: beating a boss that had got away before pays the badge points again.
          const grudgeBonus = outcome === 'won' && (bossRound.grudge ?? 0) > 0 && grudgePays(newState) ? bossRewardFor(bossRound.number).points * (GRUDGE.multiplier - 1) : 0;
          if (outcome === 'won') newState.bossesBeaten = (newState.bossesBeaten ?? 0) + 1;
          // v8.2.0: a comic-book burst over the board: POW!/BAM!... on a hit, a gray MISS! on a dodge, K.O.! on the win.
          newState.bossFx = outcome === 'won'
              ? { kind: 'ko', word: 'K.O.!', line: `${boss.name} is down!`, at: now }
              : hit
                  ? { kind: 'hit', word: BOSS_HIT_WORDS[(hits - 1) % BOSS_HIT_WORDS.length], line: `HIT ${hits}/${need}`, at: now }
                  : { kind: 'miss', word: 'MISS!', line: missWhy || `broke ${boss.rule}`, at: now };
          if (round) showMessage(hit ? `👊 HIT! ${hits}/${need} on ${boss.name}` : `💨 Dodged! ${missWhy ? missWhy.charAt(0).toUpperCase() + missWhy.slice(1) : boss.rule} · ${round.wordsLeft} left`, 1800);
          const reward = bossRewardFor(bossRound.number);
          if (outcome === 'won') {
              runningScore += reward.points;
              newState.pendingBadgeTime = (newState.pendingBadgeTime ?? 0) + reward.seconds;
              scoreResult.bonuses.push({ name: `📌 Boss Bling: ${boss.name}`, description: `+${reward.points} pts, +${reward.seconds}s` });
              const { isNew, total } = recordBossBadge(boss.id);
              const win = { id: boss.id, level: runLevel(newState), hits, need, words: fightWord, ...((bossRound.grudge ?? 0) > 0 ? { grudge: true } : {}) };
              recordBlingWin(win, now);
              newState.blingWon = [...(newState.blingWon ?? []), win];
              eventLogQueue.push({ type: 'event', id: `boss-${boss.id}-${now}`, name: `Beat ${boss.name}`, icon: '📌', description: `${hits}/${need} hits: Boss Bling earned (+${reward.seconds}s).`, scoreChange: reward.points, cumulativeScore: runningScore });
              if (grudgeBonus > 0) {
                  runningScore += grudgeBonus;
                  scoreResult.bonuses.push({ name: `⚔️ Grudge settled: ${boss.name}`, description: `+${grudgeBonus} pts (badge points x${GRUDGE.multiplier})` });
              }
              const settled = (bossRound.grudge ?? 0) > 0;
              modalQueue.push({ type: 'info', title: settled ? '⚔️ GRUDGE SETTLED!' : '🏅 BOSS DEFEATED!', content: `You beat ${boss.icon} ${boss.name}${settled ? `, after ${bossRound.grudge === 1 ? 'one escape' : `${bossRound.grudge} escapes`}` : ''}! Boss Bling earned: +${reward.points + grudgeBonus} points and +${reward.seconds}s.${grudgeBonus > 0 ? ` That's double for the grudge.` : ''}${isNew ? `\n\nA new button for your jacket (${total}/${BOSSES.length})! It gets pinned on in your locker when the run ends.` : ''}` });
              soundService.playMilestone();
          } else if (outcome === 'close') {
              runningScore += reward.closePoints;
              scoreResult.bonuses.push({ name: `😤 So close: ${boss.name}`, description: `+${reward.closePoints} pts` });
              eventLogQueue.push({ type: 'event', id: `boss-${boss.id}-${now}`, name: `${boss.name} got away`, icon: '😤', description: `${hits}/${need} hits: so close.`, scoreChange: reward.closePoints, cumulativeScore: runningScore });
              modalQueue.push({ type: 'info', title: '😤 SO CLOSE!', content: `${hits}/${need} hits on ${boss.icon} ${boss.name}. +${reward.closePoints} points for the effort, but the badge (and its time) got away.` });
          } else if (outcome === 'escaped') {
              eventLogQueue.push({ type: 'event', id: `boss-${boss.id}-${now}`, name: `${boss.name} escaped`, icon: '💨', description: `${hits}/${need} hits in ${BOSS.words - (round?.wordsLeft ?? 0)} words: no badge this time.`, scoreChange: 0, cumulativeScore: runningScore });
              modalQueue.push({ type: 'info', title: `💨 ${boss.name} got away`, content: `${hits}/${need} hits. No badge this time, and nothing lost.` });
          }
      }
      const bossIntro = startBossRound(newState, totalWords, eventLogQueue, runningScore);
      if (bossIntro) modalQueue.push(bossIntro);

      // Gotta Catch 'Em All: collect all five vowels across your words, once per run.
      if (newState.activeCharms.some(c => c.id === 'gottaCatchEmAll')) {
          newState.pokedexVowels = catchVowels(newState.pokedexVowels ?? '', word);
          if (newState.pokedexVowels.length === 5) {
              const pokedexBonus = CHARM_BONUS.gottaCatchEmAll;
              runningScore += pokedexBonus;
              scoreResult.bonuses.push({ name: "Gotta Catch 'Em All!", description: `+${pokedexBonus} pts` });
              newState.multiverseTimeBonus = (newState.multiverseTimeBonus || 0) + TIME_BONUS.gottaCatchEmAll;
              newState.pokedexComplete = true;
              newState.activeCharms = newState.activeCharms.filter(c => c.id !== 'gottaCatchEmAll');
              newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'gottaCatchEmAll');
              modalQueue.push({ type: 'info', title: "📕 Gotta Catch 'Em All!", content: `You caught all five vowels! +${pokedexBonus} points and +${TIME_BONUS.gottaCatchEmAll} sec on your next hand. Your Pokédex is complete, so the charm frees up its slot.` });
          }
      }

      // --- DUCK HUNT COMBO and DR MARIO CURE ---
      if (newState.activeCharms.some(c => c.id === 'duckHuntCombo')) {
          const currentWordLetters = new Set(word.toUpperCase().split(''));
          if (newState.duckHuntComboState.streakCount === 0) {
              newState.duckHuntComboState = { streakLetters: currentWordLetters, streakCount: 1 };
          } else {
              const intersection = new Set([...newState.duckHuntComboState.streakLetters!].filter(x => currentWordLetters.has(x)));
              if (intersection.size > 0) {
                  newState.duckHuntComboState.streakLetters = intersection;
                  newState.duckHuntComboState.streakCount++;
              } else {
                  newState.duckHuntComboState = { streakLetters: currentWordLetters, streakCount: 1 };
              }
          }

          if (newState.duckHuntComboState.streakCount >= 3) {
              const duckHuntBonus = CHARM_BONUS.ditto;
              runningScore += duckHuntBonus;
              scoreResult.bonuses.push({ name: 'Ditto!', description: `+${duckHuntBonus} pts` });
              charmCards.push({ id: 'duckHuntCombo', base: duckHuntBonus, title: '🟣 Ditto!', intro: 'You used the same letter in 3 straight words!' });
              newState.duckHuntComboState = { streakLetters: null, streakCount: 0 };
          }
      }
      if (newState.activeCharms.some(c => c.id === 'drMariosCure')) {
          const hasMultiplierTile = submittedTiles.some(t => (t.multiplier && t.multiplier > 1) || t.isSuper);
          if (hasMultiplierTile) {
              newState.drMarioCureStreak = 0;
          } else {
              newState.drMarioCureStreak++;
          }

          if (newState.drMarioCureStreak >= 3) {
              const drMarioBonus = 100;
              runningScore += drMarioBonus;
              scoreResult.bonuses.push({ name: 'Dr. Mario’s Cure', description: `+${drMarioBonus} pts` });
              modalQueue.push({ type: 'info', title: '💊 Dr. Mario’s Cure!', content: '3 clean words in a row! +100 bonus points.' });
              newState.drMarioCureStreak = 0;
          }
      }

      // Charm upgrades (v7.33): an upgraded charm's point bonuses on this word pay extra. A wiped
      // or capped word stays as it is (0 means 0).
      const upgradeBonus = wordLocked ? 0 : charmUpgradePoints(scoreResult.bonuses, upgradedCharmNames);
      if (upgradeBonus > 0) {
          runningScore += upgradeBonus;
          scoreResult.bonuses.push({ name: '⭐ Charm upgrades', description: `+${upgradeBonus} pts (${CHARM_UPGRADE.percent}% more from upgraded charms)` });
      }

      // Long-word boost (v7.34): charm points on a 5+ letter word pay more, so long words win on score too.
      const lengthBonus = wordLocked ? 0 : charmLengthPoints(scoreResult.bonuses, lengthBoostCharmNames, word.length);
      if (lengthBonus > 0) {
          runningScore += lengthBonus;
          scoreResult.bonuses.push({ name: '📏 Long word', description: `+${lengthBonus} pts (charm points +${charmLengthBoostFor(word.length)}% for ${word.length} letters)` });
      }

      // Multipliers cover charm points (v7.35): a PowerPlay or tile multiplier on this word also
      // multiplies the charm points it earned (ITEM_MULTIPLIER_LINES in services/rules.ts).
      const multiplierBonus = wordLocked ? 0 : charmMultiplierPoints(scoreResult.bonuses, lengthBoostCharmNames);
      if (multiplierBonus > 0) {
          runningScore += multiplierBonus;
          scoreResult.bonuses.push({ name: '✖️ Multiplier on charms', description: `+${multiplierBonus} pts (x${itemMultiplierIn(scoreResult.bonuses)} covers charm points too)` });
      }

      // v8.0.3: charm cards show what the charm really paid on this word, boosts included.
      for (const card of charmCards) {
          const charm = newState.activeCharms.find(c => c.id === card.id);
          const pay = charmCardPay(card.base, {
              upgraded: (newState.charmUpgrades ?? []).includes(card.id), lengthBoost: !NO_LENGTH_BOOST_CHARM_IDS.has(card.id),
              length: word.length, multiplier: itemMultiplierIn(scoreResult.bonuses), locked: wordLocked,
          });
          const rows = pay.lines.length ? `\n- ${charm?.icon ?? '🍀'} ${charm?.name ?? 'Charm'}: +${card.base.toLocaleString()}\n${pay.lines.map(l => `- ${l.icon} ${l.label}: +${l.points.toLocaleString()}`).join('\n')}` : '';
          modalQueue.push({ type: 'info', title: card.title, content: `${card.intro} +${pay.total.toLocaleString()} points.${rows}`, data: { reward: { points: pay.total } } });
      }

      // Charm sets (v7.41): every set held in full pays on each valid word (0 means 0 still holds).
      if (!wordLocked) {
          for (const { set, held, points, complete } of payingSets(newState.activeCharms.map(c => c.id))) {
              runningScore += points;
              scoreResult.bonuses.push({ name: `🧩 ${set.name} set`, description: `+${points} pts (${complete ? `all ${set.members.length}` : `${held} of ${set.members.length}`} charms held)` });
          }
      }

      // 🎬 Genre Levels (v7.96.0): every genre this word fits pays +perStar for each ★ it has; then the
      // word counts toward each genre's next ★. 0 means 0 still holds for the points.
      {
          const earlier = earlierKeys(newState.log);
          if (!wordLocked) {
              for (const { genre, stars, points } of genrePay(newState, word, earlier)) {
                  runningScore += points;
                  scoreResult.bonuses.push({ name: `${genre.icon} ${genre.name} ★${stars}`, description: `+${points} pts (${genre.rule})` });
              }
          }
          const counted = countGenrePlays(newState, word, earlier);
          newState.genreStars = counted.genreStars;
          newState.genrePlays = counted.genrePlays;
          if (counted.up.length) {
              const text = counted.up.map(g => `${g.icon} ${g.name.toUpperCase()} ★${counted.genreStars[g.id]}`).join(' · ');
              newState.log = [...newState.log, ...counted.up.map(g => ({ type: 'event', id: `genre-${g.id}-${Date.now()}`, name: 'Genre level-up', icon: g.icon,
                  description: `${g.name} reached ★${counted.genreStars[g.id]} by playing it: words with ${g.rule} now earn +${counted.genreStars[g.id] * (GENRE_VALUES.perStar[g.id] ?? 0)}.`,
                  scoreChange: 0, cumulativeScore: newState.score } as EventLogEntry))];
              // v7.96.5 (the owner's ask: a genre leveling up by play was easy to miss): a card that waits for OK,
              // saying what the player did, what the genre pays now and how to reach the next star.
              void text;
              for (const g of counted.up) {
                  const st = counted.genreStars[g.id];
                  const per = GENRE_VALUES.perStar[g.id] ?? 0;
                  const need = playsPerStar(g.id);
                  modalQueue.push({ type: 'genre-up', title: `${g.name} ★${st}`, data: { icon: g.icon,
                      headline: `${g.name.toUpperCase()} IS NOW ★${st}!`,
                      text: `You played ${need} words with ${g.rule}. From now on, every word like that earns +${st * per} points.`,
                      next: st >= GENRE_VALUES.maxStars ? `That's the top: ★${GENRE_VALUES.maxStars}. Keep playing them for +${st * per} a word.`
                          : `Play ${need} more to reach ★${st + 1} (+${(st + 1) * per} a word), or grab its poster in the 📼 Video Store. 🎒 Gear shows every genre.` } });
              }
              markIntro('genres');
          }
      }

      // 💿 Collector's Tiles (v7.96.0): Holo pays points, Rewind pays seconds (Chrome is a x2 word tile).
      // v7.99.1 (the owner's ask): Gear shows what each kind earned this run, kept in collectorEarned. Chrome's share
      // is the word's score with its x2 minus the same word scored as a plain tile; Static counts the words it spelled.
      {
          const earned = { ...(newState.collectorEarned ?? {}) };
          const add = (kind: 'chrome' | 'holo' | 'static' | 'rewind', points: number, seconds: number) => {
              const was = earned[kind] ?? { points: 0, seconds: 0, words: 0 };
              earned[kind] = { points: was.points + points, seconds: was.seconds + seconds, words: was.words + 1 };
          };
          if (submittedTiles.some(t => t.collector === 'chrome')) {
              const plain = submittedTiles.map(t => (t.collector === 'chrome' ? { ...t, multiplier: undefined } : t));
              const share = wordLocked ? 0 : Math.max(0, gameUtils.calculateScore(word, submittedTiles, newState).totalScore - gameUtils.calculateScore(word, plain, newState).totalScore);
              add('chrome', share, 0);
          }
          if (submittedTiles.some(t => t.collector === 'static')) add('static', 0, 0);
          const holo = submittedTiles.filter(t => t.collector === 'holo').length;
          if (holo > 0 && !wordLocked) {
              const pts = holo * COLLECTOR.holoPoints;
              runningScore += pts;
              scoreResult.bonuses.push({ name: '✨ Holo tile', description: `+${pts} pts` });
          }
          if (holo > 0) add('holo', wordLocked ? 0 : holo * COLLECTOR.holoPoints, 0);
          const rewind = submittedTiles.filter(t => t.collector === 'rewind').length;
          if (rewind > 0) {
              const secs = rewind * COLLECTOR.rewindSeconds;
              newState.pendingTimeBonus = (newState.pendingTimeBonus ?? 0) + secs;
              scoreResult.bonuses.push({ name: '⏪ Rewind tile', description: `+${secs} sec on your clock` });
              add('rewind', 0, secs);
          }
          if (Object.keys(earned).length) newState.collectorEarned = earned;
      }

      // Skill Shot (v7.42): the level's first word. Using the lit tile pays, more for each level in a row.
      if (totalWords % GAMEPLAY.levels.wordsPerLevel === 0 && levelFor(totalWords) >= SKILL_SHOT.fromLevel && newState.skillShot?.level === levelFor(totalWords)) {
          const shot = newState.skillShot;
          const hit = !wordLocked && submittedTiles.some(t => t.id === shot.tileId);
          const streak = hit ? shot.streak + 1 : 0;
          if (hit) {
              const points = skillShotPoints(streak);
              runningScore += points;
              scoreResult.bonuses.push({ name: '🎯 Skill Shot', description: `+${points} pts (lit tile in the level's first word${streak > 1 ? `, ${streak} levels in a row` : ''})` });
              showMessage(`🎯 SKILL SHOT! +${points}${streak > 1 ? ` · ${streak} IN A ROW` : ''}`, 3000);
              soundService.playMilestone();
          } else if (shot.tileId) {
              // Say why nothing paid, so the rule teaches itself.
              showMessage(wordLocked ? '🎯 Skill Shot: no bonus on a wiped word' : `🎯 Skill Shot missed: the lit tile wasn't in your word${shot.streak > 0 ? ' (streak reset)' : ''}`, 3000);
          }
          newState.skillShot = { ...shot, streak, tileId: '' };
      }

      // 🎲 Board Game Night (v8.5.0): the tile on the gold square pays for each point it shows (a prize).
      // The ★ square's x2 is already in the word's multipliers (calculateScore).
      if (newState.activePowerPlays.boardGameNight && newState.roundType === 'normal' && !wordLocked) {
          const gold = boardGoldSquare(submittedTiles, levelFor(totalWords));
          if (gold && gold.points > 0) {
              runningScore += gold.points;
              scoreResult.bonuses.push({ name: `🎲 Gold square (${gold.letter})`, description: `+${gold.points} pts (${gold.letter} is worth ${gold.value})` });
          }
      }

      // 📺 Yo! MTV Raps (v8.7.0): a word that rhymes with the one before it (same last letters) pays a prize.
      if (newState.activePowerPlays.yoMtvRaps && newState.roundType === 'normal' && !wordLocked) {
          const prev = lastValidWord(gameState.log);
          if (rhymesWith(word, prev)) {
              const pts = prizeFor(POWER_PLAY_VALUES.rapPoints, levelFor(totalWords));
              runningScore += pts;
              scoreResult.bonuses.push({ name: '📺 Yo! MTV Raps', description: `+${pts} pts (${word.toUpperCase()} rhymes with ${prev})` });
              showMessage(`📺 ${word.toUpperCase()} RHYMES WITH ${prev}! +${pts}`, 2500);
          }
      }
      // 🔡 Countdown (v8.7.0): the first valid word after building your hand pays a prize per letter.
      if (newState.activePowerPlays.countdownLetters && newState.roundType === 'normal' && !wordLocked) {
          const pts = prizeFor(POWER_PLAY_VALUES.countdownPerLetter * word.length, levelFor(totalWords));
          runningScore += pts;
          scoreResult.bonuses.push({ name: '🔡 Countdown', description: `+${pts} pts (${word.length} letters)` });
      }

      // Gem Tiles (v7.42): a long word puts a gem (a word-multiplier tile) in the next hand.
      const gem = gemMultiplierFor(word.length, newState.activeCharms.some(c => c.id === 'shineBright'));
      if (gem > 0) newState.pendingGem = Math.max(newState.pendingGem ?? 0, gem);


      // Blue Steel (v7.57.0): the word after ZOO's fourth play scores x5 on everything it earned
      // above (tiles, charms, bonus lines, the Danger Zone). 0 means 0 still holds; the separate
      // rewards below (Greatest Hits, milestones) aren't multiplied. Counted down with the word.
      if (newState.activePowerPlays.blueSteel && !wordLocked && runningScore > oldScore) {
          const extra = Math.round((runningScore - oldScore) * (BLUE_STEEL.multiplier - 1));
          runningScore += extra;
          scoreResult.bonuses.push({ name: '💙 Blue Steel', description: `+${extra.toLocaleString()} pts (x${BLUE_STEEL.multiplier} whole word)` });
          eventLogQueue.push({ type: 'event', id: `bluesteel-pay-${Date.now()}`, name: 'Blue Steel', icon: '💙', description: `${word.toUpperCase()} scored x${BLUE_STEEL.multiplier}.`, scoreChange: extra, cumulativeScore: runningScore });
          showMessage(`💙 BLUE STEEL! x${BLUE_STEEL.multiplier}: +${extra.toLocaleString()}`, 3000);
      }

      // 🥊 Glass Joe (v7.70.0, fragile): every word x2 on everything it earned above. 0 means 0 holds.
      if (newState.activeCharms.some(c => c.id === 'glassJoe') && !wordLocked && runningScore > oldScore) {
          const extra = Math.round((runningScore - oldScore) * (FRAGILE.glassJoeMultiplier - 1));
          runningScore += extra;
          scoreResult.bonuses.push({ name: '🥊 Glass Joe', description: `+${extra.toLocaleString()} pts (x${FRAGILE.glassJoeMultiplier} whole word)` });
      }

      // --- 6. Aggregate Score and Check Aggregate Bonuses ---
      const turnScorePreMilestone = runningScore - oldScore;
      // v7.94.0: the count-up shows only the lines inside this word's total (secrets and milestones pay on their own cards).
      const tallyLineCount = scoreResult.bonuses.length;

      // 🐷 Hamm's Piggy Bank (v7.73.0, fragile): interest on the savings, then a share of this word's
      // full score (after every multiplier) goes in. The word keeps its points; the bank is extra.
      if (newState.activeCharms.some(c => c.id === 'hammPiggyBank')) {
          newState.piggyBank = piggyAfterWord(newState.piggyBank ?? 0, Math.max(0, turnScorePreMilestone));
      }

      // Quack Attack (v7.54.0): QUA's fourth play this run. The x4 starts with the next word (armed
      // after this word's countdowns, below), and the Quack Pack badge is earned for good.
      let quackStarts = false;
      if (word.toUpperCase() === QUACK_ATTACK.word && !newState.quackDone && (playCounts(newState.log).get(QUACK_ATTACK.word) ?? 0) + 1 >= QUACK_ATTACK.plays) {
          quackStarts = true;
          newState.quackDone = true;
          const badgeNew = !hasFlair('quackPack');
          eventLogQueue.push({ type: 'event', id: `quack-${Date.now()}`, name: 'Quack Attack!', icon: '🦆', description: `QUA played ${QUACK_ATTACK.plays} times: the next ${QUACK_ATTACK.words} words score x${QUACK_ATTACK.multiplier}.${badgeNew ? ' Earned the 🦆 Quack Pack flair.' : ''}`, scoreChange: 0, cumulativeScore: runningScore });
          modalQueue.push({ type: 'quack', title: 'Quack Attack!', data: { badgeNew } });
      }

      // Blue Steel (v7.57.0): ZOO's fourth play this run. The x5 lands on the next valid word (armed
      // after this word's countdowns, below), and the badge is earned for good.
      let blueSteelStarts = false;
      if (word.toUpperCase() === BLUE_STEEL.word && !newState.blueSteelDone && (playCounts(newState.log).get(BLUE_STEEL.word) ?? 0) + 1 >= BLUE_STEEL.plays) {
          blueSteelStarts = true;
          newState.blueSteelDone = true;
          const badgeNew = !hasFlair('blueSteel');
          eventLogQueue.push({ type: 'event', id: `bluesteel-${Date.now()}`, name: 'Blue Steel!', icon: '💙', description: `ZOO played ${BLUE_STEEL.plays} times: your next word scores x${BLUE_STEEL.multiplier}, everything included.${badgeNew ? ' Earned the 💙 Ridiculously Good-Looking flair.' : ''}`, scoreChange: 0, cumulativeScore: runningScore });
          modalQueue.push({ type: 'blue-steel', title: 'Blue Steel!', data: { badgeNew } });
      }

      // Greatest Hits (v7.52.0): an N-letter word played N times this run goes GOLD, PLATINUM...
      // A separate reward, like the word bonuses below: not multiplied or level-boosted.
      {
          const upper = word.toUpperCase();
          const plays = (playCounts(newState.log).get(upper) ?? 0) + 1; // this word isn't in the log yet
          const claimed = newState.hitsClaimed ?? [];
          const hit = greatestHitFor(upper, plays, claimed);
          if (hit) {
              runningScore += hit.points;
              newState.hitsClaimed = [...claimed, hit.letters];
              const next = nextHit(newState.hitsClaimed);
              scoreResult.bonuses.push({ name: `${hit.icon} Greatest Hit: ${upper} went ${hit.title}`, description: `+${hit.points} pts` });
              eventLogQueue.push({ type: 'event', id: `hit-${hit.letters}-${Date.now()}`, name: `Greatest Hit: ${hit.title}`, icon: hit.icon, description: `${upper} played ${plays} times this run.`, scoreChange: hit.points, cumulativeScore: runningScore });
              modalQueue.push({ type: 'greatest-hit', title: 'Greatest Hit!', data: { word: upper, plays, letters: hit.letters, next: next?.letters ?? null } });
          }
      }

      // Word Bonuses
      const newWordBonus = WORD_BONUSES.find(wb => 
          totalWordsSubmitted === wb.wordCount && 
          !newState.unlockedWordBonusIds.includes(wb.id)
      );
      if (newWordBonus) {
          runningScore += newWordBonus.reward.points;
          newState.unlockedWordBonusIds = [...newState.unlockedWordBonusIds, newWordBonus.id];
          scoreResult.bonuses.push({ name: newWordBonus.title, description: `+${newWordBonus.reward.points} pts` });
          modalQueue.push({ type: 'word-bonus', title: newWordBonus.title, content: newWordBonus.description, data: newWordBonus });
          eventLogQueue.push({ type: 'event', id: `wb-${newWordBonus.id}`, name: newWordBonus.title, icon: '🏆', description: newWordBonus.description, scoreChange: newWordBonus.reward.points, cumulativeScore: runningScore });
      }

      // Milestone Bonuses (iteratively to handle cascades)
      let newMilestonesFound = true;
      const sortedMilestones = [...MILESTONES_LIST].sort((a, b) => a.scoreThreshold - b.scoreThreshold);
      while (newMilestonesFound) {
          newMilestonesFound = false;
          for (const milestone of sortedMilestones) {
              if (runningScore >= milestone.scoreThreshold && !newState.unlockedMilestoneIds.includes(milestone.id)) {
                  soundService.playMilestone();
                  newState.gameConfig = { ...newState.gameConfig, ...milestone.configChange };
                  if (milestone.reward.points) {
                      runningScore += milestone.reward.points;
                      scoreResult.bonuses.push({ name: milestone.name, description: `+${milestone.reward.points} pts` });
                      eventLogQueue.push({ type: 'event', id: `ms-${milestone.id}`, name: milestone.name, icon: milestone.icon, description: milestone.flavorText, scoreChange: milestone.reward.points, cumulativeScore: runningScore });
                  }
                  newState.unlockedMilestoneIds.push(milestone.id);
                  modalQueue.push({ type: 'milestone', title: milestone.name, data: milestone, content: milestone.flavorText });
                  newMilestonesFound = true; // A milestone was found, re-iterate from the start
                  break; 
              }
          }
      }

      // Power words: slow motion counts down one word at a time; SPICE's x3 was this word's.
      if ((newState.slowWords ?? 0) > 0) newState.slowWords = newState.slowWords! - 1;
      newState.spiceNext = false;
      const thisWordLevel = levelFor(totalWords);
      // SWORD and CAKE open an offer on this word; the offer pop-ups say so.
      let powerWordOffer: 'sword' | 'cake' | null = null;
      // A power word's effect (on the next round). Returns the pop-up that explains it.
      // v8.25.0: `viaShazam` fires a random power word for 🌩️ SHAZAM!: no find, no level turn used, no stat.
      const firePowerWord = (egg: typeof EASTER_EGGS[number], again: boolean, viaShazam = false): ModalContent => {
          const effect = egg.reward.effect!;
          const icon = egg.name.split(' ')[0];
          if (!viaShazam) newState.powerWordLevels = { ...(newState.powerWordLevels ?? {}), [egg.id]: thisWordLevel };
          // A repeat has no reveal card, so its pop-up says what the word does and waits for Continue.
          const head = viaShazam ? '🌩️ SHAZAM!' : again ? `⚡ POWER WORD · ${word.toUpperCase()} AGAIN!` : '';
          const againLine = viaShazam ? '🌩️ SHAZAM! set off a random power word for you.' : `🔁 ${powerWordInfo(effect).again}`;
          const info = powerWordInfo(effect);
          const track = (seconds = 0, strike = false) => viaShazam ? undefined : sendStat({ type: 'power_word', power: effect, repeat: again, seconds, strike }, newState.powerHint?.id === egg.id && newState.powerHint.level === thisWordLevel ? { hinted: true } : undefined);
          // v8.19.1 (the owner: a second card after the reveal only repeated it): on a first find the result
          // goes on the reveal card itself (`powerResult`), and only when it says something the card doesn't
          // (`news`: a fallback, the exact seconds, a count). A repeat still gets its own card, since it has no reveal.
          const note = (title: string, content: string, change = 0, news = false): ModalContent => {
              scoreResult.bonuses.push({ name: `${icon} ${title}`, description: content });
              eventLogQueue.push({ type: 'event', id: `pw-${egg.id}-${now}`, name: title, icon, description: content, scoreChange: change, cumulativeScore: runningScore });
              return again
                  ? { type: 'info', title: head, content: `${icon} ${title} ${content}\n\n${againLine}` }
                  : { type: 'info', title: `${icon} ${title}`, content, data: { powerResult: news ? content : null } };
          };
          if (effect === 'slot') {
              const pay = slotPayout(Math.random());
              track(pay.seconds);
              // v8.10.0: paid in full like PowerPlay time, so you always get what the reels show.
              newState.ppTimeBonus = (newState.ppTimeBonus || 0) + pay.seconds;
              scoreResult.bonuses.push({ name: '🎰 Slot machine', description: `+${pay.seconds} sec on your next hand` });
              eventLogQueue.push({ type: 'event', id: `pw-${egg.id}-${now}`, name: 'Slot machine', icon: '🎰', description: `Pulled the lever: +${pay.seconds} sec on your next hand.`, scoreChange: 0, cumulativeScore: runningScore });
              return { type: 'slot-machine', title: head || '🎰 PULL THE LEVER!', data: { seconds: pay.seconds, reels: pay.reels, jackpot: pay.seconds === Math.max(...POWER_WORD_EFFECTS.slot.map(p => p.seconds)) } };
          }
          if (effect === 'freeze') {
              newState.freezeLeft = POWER_WORD_EFFECTS.freezeSeconds;
              track(POWER_WORD_EFFECTS.freezeSeconds);
              return note('Frozen!', `The clock won't move for the first ${POWER_WORD_EFFECTS.freezeSeconds} seconds of your next round.`);
          }
          if (effect === 'slow') {
              newState.slowWords = POWER_WORD_EFFECTS.slowWords;
              track();
              return note('Slow motion!', `The clock runs at half speed for your next ${POWER_WORD_EFFECTS.slowWords} words.`);
          }
          if (effect === 'heal') {
              track(0, newState.strikes > 0);
              if (newState.strikes > 0) {
                  newState.strikes -= 1;
                  return note('Healed!', 'Heroes never die: one strike removed.');
              }
              const pts = POWER_WORD_EFFECTS.healFallbackPoints;
              runningScore += pts;
              return note('Full health!', `No strikes to heal, so +${pts} points instead.`, pts, true);
          }
          if (effect === 'shield') {
              track(0, !!newState.activePowerPlays.strikeShield);
              if (newState.activePowerPlays.strikeShield) return note('Ring Shield', 'You already have a shield. It still blocks your next strike.', 0, true);
              const shield = POWER_PLAYS_LIST.find(p => p.id === 'strikeShield');
              newState.activePowerPlays = { ...newState.activePowerPlays, strikeShield: true };
              // v7.65.0: the buff says Ring Shield (it showed the Hylian Shield PowerPlay's name, so
              // players who played RINGS thought nothing happened). Same shield underneath.
              if (shield) newState.activeBuffs = [...newState.activeBuffs.filter(b => b.id !== 'strikeShield'), { ...shield, name: 'Ring Shield', icon: '💍', description: 'From RINGS: blocks your next strike. Gotta go fast!' }];
              return note('Ring Shield!', 'Your next strike is blocked.');
          }
          if (effect === 'rewind') {
              if (thisWordLevel <= 1) {
                  const seconds = POWER_WORD_EFFECTS.rewindLevelOneSeconds;
                  newState.powerWordTimeBonus = (newState.powerWordTimeBonus || 0) + seconds;
                  track(seconds);
                  return note('Rewind!', `The clock is already at its slowest, so +${seconds} sec on your next hand instead.`, 0, true);
              }
              newState.rewindLevel = thisWordLevel;
              track();
              return note('Rewind!', `The clock runs at x${clockSpeedFor(thisWordLevel - 1)} instead of x${clockSpeedFor(thisWordLevel)} for the rest of this level.`, 0, true);
          }
          if (effect === 'sword') {
              // Fill the meter; the PowerPlay offer check below opens the offer.
              newState.powerPlayProgress = { ...newState.powerPlayProgress, letters: meterLettersFor(thisWordLevel, newState), turnsSinceLastOffer: Math.max(4, newState.powerPlayProgress.turnsSinceLastOffer ?? 0) };
              track();
              powerWordOffer = 'sword';
              return note('Take this!', 'Your PowerPlay meter is full: pick a PowerPlay.');
          }
          if (effect === 'spice') {
              newState.spiceNext = true;
              track();
              return note('Spice it up!', `Your next word scores x${POWER_WORD_EFFECTS.spiceMultiplier}.`);
          }
          if (effect === 'cake') {
              // The charm offer check below opens the offer on this word.
              newState.wordMilestoneProgress = { ...newState.wordMilestoneProgress, count: newState.wordMilestoneProgress.nextUnlock - 1 };
              track();
              powerWordOffer = 'cake';
              return note('The cake is real!', 'Pick a charm.');
          }
          // v8.9.0: five more power words. Each pays POWER_WORD_EFFECTS.fallbackPoints when it has nothing to give.
          const fallback = (title: string, why: string): ModalContent => {
              const pts = POWER_WORD_EFFECTS.fallbackPoints;
              runningScore += pts;
              return note(title, `${why} +${pts} points instead.`, pts, true);
          };
          if (effect === 'anvil') {
              const upgradable = newState.activeCharms.filter(c => UPGRADABLE_CHARM_IDS.has(c.id) && !(newState.charmUpgrades ?? []).includes(c.id));
              track(0, upgradable.length > 0);
              if (!upgradable.length) return fallback('Enchanted!', newState.activeCharms.length ? 'None of your charms can take an upgrade right now, so' : 'You have no charms to upgrade, so');
              note('Enchanted!', 'Pick a charm to upgrade.');
              return { type: 'anvil', title: head || '⚒️ ENCHANTED!', content: `Minecraft's anvil is ready: one of your charms comes back stronger.${again ? `\n\n${againLine}` : ''}` };
          }
          if (effect === 'deck') {
              const cap = POWER_WORD_EFFECTS.deckMaxShuffles;
              track(0, newState.shuffleCount < cap);
              if (newState.shuffleCount >= cap) return fallback('Heart of the Cards!', `You already have ${newState.shuffleCount} shuffles, the most it gives, so`);
              const got = Math.min(cap, newState.shuffleCount + POWER_WORD_EFFECTS.deckShuffles) - newState.shuffleCount;
              newState.shuffleCount += got;
              return note('Heart of the Cards!', `+${got} free ${got === 1 ? 'shuffle' : 'shuffles'}: you have ${newState.shuffleCount} now.`, 0, true);
          }
          if (effect === 'golden') {
              track(0, !willTriggerGoldenRound);
              if (willTriggerGoldenRound) return fallback('GoldenEye!', 'Your streak is already starting a Golden Round, so');
              // The Golden Round trigger below sees a full streak; the streak this word made comes back after the round.
              newState.goldenPowerWord = newState.consecutiveValidWords + 1;
              newState.consecutiveValidWords = newState.goldenRoundThreshold - 1;
              return note('GoldenEye!', 'Your next hand is a Golden Round. Your Golden streak picks up where it was afterward.');
          }
          if (effect === 'shiny') {
              const gem = POWER_WORD_EFFECTS.shinyGem;
              track(0, (newState.pendingGem ?? 0) < gem);
              if ((newState.pendingGem ?? 0) >= gem) return fallback('Shiny!', `A x${newState.pendingGem} gem is already on its way, so`);
              newState.pendingGem = gem;
              return note('Shiny!', `Your next hand gets a x${gem} gem tile. Use it in a word to triple that word's score.`);
          }
          if (effect === 'joker') {
              newState.pendingWild = true;
              track();
              return note('Wild card!', "Your next hand gets a wild ? tile: tap it to make it any letter. It's worth 0 points and only lasts that hand.");
          }
          // twin (v8.10.0): x3 the word time of your longest word so far, up to 20 sec, paid in full; plus a Word Combo step.
          const played = newState.log.filter((e): e is WordLogEntry => e.type === 'word' && e.status === 'valid').map(e => e.word);
          const twin = twinSeconds([...played, word], thisWordLevel);
          newState.ppTimeBonus = (newState.ppTimeBonus ?? 0) + twin.seconds;
          newState.powerSurgeProgress = Math.min(4, newState.powerSurgeProgress + 1);
          track(twin.seconds);
          return note('Cloned!', `+${twin.seconds} seconds on your next hand: ${POWER_WORD_EFFECTS.twinMultiplier}x what your longest word, ${twin.word.toUpperCase()}, earns (${twin.base} sec), up to ${POWER_WORD_EFFECTS.twinMaxSeconds}. Plus one step on your Word Combo.`, 0, true);
      };

      // Easter eggs: word bonuses and score-number bonuses add their points on top of the turn.
      for (const egg of EASTER_EGGS) {
          const found = newState.foundEasterEggs.some(fe => fe.id === egg.id);
          // Power words can fire again, once per level; every other secret is once per run.
          const again = found && !!egg.reward.effect && powerWordReady(newState.powerWordLevels, egg.id, thisWordLevel);
          if (found && !again) continue;
          if (again) {
              if (egg.trigger(word, runningScore, newState)) {
                  recordFound(egg.id);
                  modalQueue.push(firePowerWord(egg, true));
              }
              continue;
          }
          if (egg.trigger(word, runningScore, newState)) {
              // Remember the exact score that matched, to show the player why the bonus fired.
              const triggerScore = runningScore;
              const explanation = egg.scorePattern ? explainScoreBonus(triggerScore, egg.scorePattern) : '';
              newState.foundEasterEggs = [...newState.foundEasterEggs, egg];
              let eggScoreChange = 0;
              if (egg.reward.points) {
                  const treasure = newState.activeCharms.some(c => c.id === 'nationalTreasure');
                  const eggPoints = egg.reward.points * (treasure ? CHARM_BONUS.nationalTreasureMultiplier : 1);
                  runningScore += eggPoints;
                  eggScoreChange = eggPoints;
                  scoreResult.bonuses.push({ name: egg.name, description: `+${eggPoints} pts${treasure ? ' (National Treasure)' : ''}` });
              }
              if (egg.reward.shuffle) newState.shuffleCount += egg.reward.shuffle;
              // Saved to the device's Bonus Collection straight away, so it survives an abandoned run.
              const firstFind = recordFound(egg.id);
              if (egg.reward.miniGame) {
                  // Arcade words (v7.38.0): a quick side game instead of points (Play or Skip).
                  modalQueue.push({ type: 'minigame', title: egg.name, data: { id: egg.reward.miniGame, eggId: egg.id, word: egg.word, firstFind } });
              } else {
                  modalQueue.push({ type: 'easter-egg', title: egg.name, content: egg.reward.message, data: { ...egg, triggerScore, firstFind, collection: collectionProgress() } });
              }
              trackMission({ type: 'secret', id: egg.id, firstFind, media: getBonusMedia(egg.id).media, isScore: !!egg.scorePattern });
              const eggIcon = egg.name.split(' ')[0];
              eventLogQueue.push({ type: 'event', id: `egg-${egg.id}`, name: egg.name, icon: eggIcon, description: explanation ? `${explanation} ${egg.reward.message}` : egg.reward.message, scoreChange: eggScoreChange, cumulativeScore: runningScore });
              if (egg.reward.effect) {
                  // v8.19.1: a plain result rides on the reveal card (just queued) instead of a second card.
                  const pw = firePowerWord(egg, false);
                  const reveal = modalQueue[modalQueue.length - 1];
                  if (pw.type === 'info' && reveal?.type === 'easter-egg') reveal.data = { ...reveal.data, powerResult: pw.data?.powerResult ?? null };
                  else modalQueue.push(pw);
              }
          }
      }

      // 🌩️ SHAZAM! (v8.25.0): this word also sets off a random power word's effect.
      if (newState.activePowerPlays.shazam) {
          const { shazam: _spent, ...rest } = newState.activePowerPlays;
          newState.activePowerPlays = rest;
          newState.activeBuffs = newState.activeBuffs.filter(b => b.id !== 'shazam');
          const powers = EASTER_EGGS.filter(e => e.reward.effect);
          const egg = powers[Math.floor(Math.random() * powers.length)];
          if (egg) modalQueue.push(firePowerWord(egg, true, true));
      }

      // Bean Counter Check
      if (newState.activeCharms.some(c => c.id === 'beanCounter')) {
          const oldMultiple = Math.floor(oldScore / 500);
          const newMultiple = Math.floor(runningScore / 500);
          if (newMultiple > oldMultiple) {
              const beanCounterBonus = (newMultiple - oldMultiple) * CHARM_BONUS.beanCounter;
              runningScore += beanCounterBonus;
              scoreResult.bonuses.push({ name: "Bean Counter", description: `+${beanCounterBonus} pts`});
              eventLogQueue.push({ type: 'event', id: `charm-beanCounter-${Date.now()}`, name: 'Bean Counter', icon: '🫘', description: `Total score hit a multiple of 500!`, scoreChange: beanCounterBonus, cumulativeScore: runningScore });
              showMessage(`🫘 Bean Counter! +${beanCounterBonus} points.`, 3000);
          }
      }

      // The Final Frontier pays in the reducer wrapper (payFinalFrontier, v8.0.1), so every 1,000 counts,
      // however the points came: a word, a Golden word, a gate, a gamble or any other payout.

      // --- 7. FINAL SCORE UPDATE ---
      newState.score = Math.round(runningScore);

      // Score gates (v7.39.0): the first word at or past a gate opens its event, once per run.
      openGates(newState, modalQueue, eventLogQueue, now);

      // 🤠 The Magnificent Seven (v8.11.0): the first 7+ letter word played on level 7 calls the Seven in, once a run.
      const s7 = magnificentSevenModal(newState, word, totalWords, eventLogQueue, now);
      if (s7) modalQueue.push(s7);

      // --- Handle Coin Award ---
      const turnScore = newState.score - oldScore;
      
      // --- 8. OTHER STATE UPDATES ---
      
      newState.pianoManEncoreActive = newState.activeCharms.some(c => c.id === 'pianoManEncore') && scoreBeforeEncore >= CHARM_BONUS.pianoManAbove;

      // L Train Shuffle pays in the reducer wrapper (payLTrain, v8.0.2), so Golden words count too.
      
      if (newState.activeCharms.some(c => c.id === 'strikeBank')) {
          newState.flawlessScore += turnScore;
          const currentUses = newState.charmUses['strikeBank'] || 0;
  
          // Check for the first upgrade
          if (currentUses === 0 && newState.flawlessScore >= CHARM_BONUS.insertCoinFirst) {
              newState.charmUses = { ...newState.charmUses, 'strikeBank': 1 };
              newState.flawlessScore -= CHARM_BONUS.insertCoinFirst; // Carry over any excess points.
              // v7.108.4: an unlock is logged too (it was only a 4-second message, easy to miss).
              eventLogQueue.push({ type: 'event', id: `charm-insertCoin-${now}`, name: 'Insert Coin', icon: '🪙', description: `${CHARM_BONUS.insertCoinFirst.toLocaleString()} points without a strike: you now have 4 strikes. ${CHARM_BONUS.insertCoinSecond.toLocaleString()} more for a 5th.`, scoreChange: 0, cumulativeScore: runningScore });
              showMessage(`🪙 Insert Coin: a 4th strike! ${CHARM_BONUS.insertCoinSecond.toLocaleString()} more points without a strike for a 5th.`, 4000);
              soundService.playMilestone();
          // Check for the second upgrade, ONLY if the first is already unlocked
          } else if (currentUses === 1 && newState.flawlessScore >= CHARM_BONUS.insertCoinSecond) {
              newState.charmUses = { ...newState.charmUses, 'strikeBank': 2 };
              eventLogQueue.push({ type: 'event', id: `charm-insertCoin2-${now}`, name: 'Insert Coin', icon: '🪙', description: `${CHARM_BONUS.insertCoinSecond.toLocaleString()} more points without a strike: you now have 5 strikes, the most it gives.`, scoreChange: 0, cumulativeScore: runningScore });
              
              // Find the buff and update its description to reflect it's maxed out.
              const buffIndex = newState.activeBuffs.findIndex(b => b.id === 'strikeBank');
              if (buffIndex !== -1) {
                  const updatedBuff = { ...newState.activeBuffs[buffIndex], description: 'Fully upgraded. Maximum of 5 strikes reached.' };
                  newState.activeBuffs[buffIndex] = updatedBuff;
              }
  
              // Do NOT remove the charm. This keeps it from being offered again.
  
              showMessage("🪙 Insert Coin: a 5th strike! That's the most it gives.", 4000);
              soundService.playMilestone();
          }
      }

      if (turnScore >= CHARM_BONUS.powerStarResidualTrigger && newState.activeCharms.some(c => c.id === 'powerStarResidual')) {
        newState.powerStarResidualActive = true;
        // Optionally update the buff description
        const buffIndex = newState.activeBuffs.findIndex(b => b.id === 'powerStarResidual');
        if (buffIndex !== -1) {
            const updatedBuff = { ...newState.activeBuffs[buffIndex], description: 'ACTIVE: All future words get +5 points.' };
            newState.activeBuffs[buffIndex] = updatedBuff;
        }
      }
      
      // Charm time this word earned, and what the level shrink leaves of it next round (v7.40.2).
      const charmSecs = (newState.multiverseTimeBonus || 0) + (newState.glitchActive ? TIME_BONUS.glitchInTheCode : 0);
      if (charmSecs > 0) {
          const nextLevel = levelFor(totalWordsSubmitted);
          const at = charmTimeAt(charmSecs, nextLevel);
          const halves = time > GAMEPLAY.timeBank.overflowAbove;
          if (at.cut || halves) {
              scoreResult.bonuses.push({
                  name: '🍀 Charm time',
                  description: `+${charmSecs}s → +${at.paid}s (level ${nextLevel}: ${at.percent}%)${halves ? `, half again above ${GAMEPLAY.timeBank.overflowAbove}s` : ''}`,
              });
          }
      }
      // v7.85.0 (the owner's call): the stage shows BASE while spelling; here the score that really landed
      // pops big, with what the boosts added on top of the base.
      // v7.94.0: the lines behind it, so the count-up can show each boost arriving.
      setLanded({ word, total: Math.round(turnScorePreMilestone), base: Math.round(finalWordScore), key: Date.now(),
          tiles: submittedTiles.reduce((s, t) => s + (t.tempPoints ?? t.points ?? 0), 0),
          lines: scoreResult.bonuses.slice(0, tallyLineCount).map(b => ({ name: String(b.name), d: String(b.description ?? '') })) });

      const wordLogEntry: WordLogEntry = {
        type: 'word',
        word,
        score: Math.round(turnScore),
        baseScore: rawBaseScore,
        bonuses: scoreResult.bonuses,
        definition: validationDef,
        status: 'valid',
        cumulativeScore: newState.score
      };
      newState.log = [...newState.log, wordLogEntry, ...eventLogQueue];
      // v7.87.0 (the owner's call): fragile charms wear out after FRAGILE.lifeWords valid words. This runs
      // before the charm offer below, so a slot that frees up can be filled by the next offer.
      if (snaps.length) {
          const snapped = snapFragile(newState, snaps);
          newState = snapped.gameState;
          if (snapped.card) modalQueue.unshift(snapped.card);
      }
      {
          const worn = wearFragile(newState);
          newState = worn.gameState;
          if (worn.card) modalQueue.unshift(worn.card);
          else if (worn.warning) showMessage(worn.warning, 2200);
      }
      newState.longestWord = word.length > newState.longestWord.length ? word : newState.longestWord;
      if (!newState.highestScoringWord || turnScore > newState.highestScoringWord.score) {
        newState.highestScoringWord = { ...wordLogEntry, score: turnScore };
      }
      newState.wordsThisRound++;
      newState.lastSubmissionTime = now;

      // --- PowerPlay & Charm Offer Logic ---
      
      // Cooldowns
      const newPowerPlayCooldowns = { ...newState.powerPlayCooldowns };
      for (const id in newPowerPlayCooldowns) {
          newPowerPlayCooldowns[id]--;
          if (newPowerPlayCooldowns[id] <= 0) delete newPowerPlayCooldowns[id];
      }
      newState.powerPlayCooldowns = newPowerPlayCooldowns;
      
      const newCharmCooldowns = { ...newState.charmCooldowns };
      for (const id in newCharmCooldowns) {
          newCharmCooldowns[id]--;
          if (newCharmCooldowns[id] <= 0) delete newCharmCooldowns[id];
      }
      newState.charmCooldowns = newCharmCooldowns;
      
      // The offer checks below update these in place: copy them first, so the previous turn
      // (kept for undo) and other runs never see the changes.
      newState.wordMilestoneProgress = { ...newState.wordMilestoneProgress };
      newState.offerHistory = [...newState.offerHistory];
      newState.itemStats = { ...newState.itemStats };
      newState.sessionOfferCounts = { ...newState.sessionOfferCounts };

      // PowerPlay Offer Check
      let newProgress = { ...newState.powerPlayProgress };
      newProgress.turnsSinceLastOffer++;

      // The PowerPlay meter fills from letters played (config/gameplay.ts).
      const meter = advancePowerPlayMeter(newProgress.letters ?? 0, word.length, levelFor(totalWordsSubmitted), newState);
      newProgress.letters = meter.letters;

      const triggeredByMeter = meter.full;
      const triggeredByWordCount = totalWordsSubmitted > 0 && totalWordsSubmitted % GAMEPLAY.powerPlayEveryWords === 0;

      if (triggeredByMeter || triggeredByWordCount) {
          const canOffer = newState.powerPlayOffer.length === 0 &&
                           newProgress.turnsSinceLastOffer >= 4;

          if (canOffer) {
              const powerPlaysToOfferFrom = POWER_PLAYS_LIST.filter(pp => 
                  !newState.activeBuffs.some(ab => ab.id === pp.id) &&
                  !newState.availablePowerPlays.some(held => held.id === pp.id) &&
                  !(newState.oncePerRunTaken ?? []).includes(pp.id) &&
                  // Daily Double needs a score to bet (the bet is never more than the score).
                  !(pp.id === 'dailyDouble' && newState.score < POWER_PLAY_VALUES.dailyDoubleBet) &&
                  !newState.powerPlayCooldowns[pp.id]
              );
              const { offeredItems: offeredPowerPlays, offerDetails, mysteryId } = dealMysteryTape(limitTimeCards(
                  // 📜 Choose Your Own Adventure (v8.25.0): 4 cards instead of 3 (limitTimeCards still keeps one time card).
                  gameUtils.getOffer(powerPlaysToOfferFrom, newState.activeCharms.some(c => c.id === 'chooseYourOwnAdventure') ? CHARM_BONUS.adventureCards : 3, newState) as { offeredItems: PowerPlay[]; offerDetails: { id: string; score: number }[] },
                  powerPlaysToOfferFrom,
                  (pool, n) => gameUtils.getOffer(pool, n, newState, 'time-swap') as { offeredItems: PowerPlay[]; offerDetails: { id: string; score: number }[] }),
                  powerPlaysToOfferFrom, newState);
              newState.mysteryTapeId = offeredPowerPlays.length > 0 ? mysteryId : null;

              if (offeredPowerPlays.length > 0) {
                  newState.powerPlayOffer = offeredPowerPlays;
                  
                  // Update state for weighting logic
                  newState.offerHistory.push(offerDetails);
                  newState.totalOffersMade++;
                  offerDetails.forEach(offer => {
                      const id = offer.id;
                      const stats = { ...(newState.itemStats[id] || { offered: 0, lastOfferedTurn: -1 }) };
                      stats.offered++;
                      stats.lastOfferedTurn = totalWords + 1; // current turn
                      newState.itemStats[id] = stats;
                      newState.sessionOfferCounts[id] = (newState.sessionOfferCounts[id] || 0) + 1;
                  });
                  
                  // An offer empties the meter, whichever rule triggered it.
                  newProgress.letters = 0;
                  
                  // Reset the offer cooldown timer
                  newProgress.turnsSinceLastOffer = 0;

                  soundService.playModalOpen();
                  const offerReason = powerWordOffer === 'sword'
                    ? `⚔️ It's dangerous to go alone! Take this: pick a PowerPlay.`
                    : triggeredByMeter
                    ? `You played ${meterLettersFor(levelFor(totalWordsSubmitted), newState)} letters and filled the PowerPlay meter!`
                    : `Milestone! You've submitted ${totalWordsSubmitted} words and earned a power-up!`;
                  modalQueue.push({ type: 'powerplay-selection', title: 'PowerPlay Earned!', content: offerReason, data: offeredPowerPlays });
              }
          }
      }
      newState.powerPlayProgress = newProgress;

      // Word Charm Offer Check
      newState.wordMilestoneProgress.count++;
      if (newState.wordMilestoneProgress.count >= newState.wordMilestoneProgress.nextUnlock) {
          const charmsToOfferFrom = CHARMS_LIST.filter(c => 
              !newState.activeCharms.some(ac => ac.id === c.id) &&
              !(c.id === 'goldenSnitch' && snitchTargetFor(newState.snitchCatches ?? 0) === null) &&
              !(c.id === 'gottaCatchEmAll' && newState.pokedexComplete) &&
              // Phoenix Down shows up in one offer a run, and never on the scored Daily Run.
              !(c.id === PHOENIX_DOWN.id && (newState.phoenixOffered || (newState.daily && !newState.daily.practice))) &&
              // Mr. Glass takes a strike slot away: never offer it when that would end the run.
              !(c.id === 'mrGlass' && newState.strikes >= maxStrikesFor({ ...newState, activeCharms: [...newState.activeCharms, c] })) &&
              // v7.62.0: charms that do nothing yet aren't offered until they can work.
              !(c.id === 'keymaster' && (newState.score < CHARM_BONUS.keymasterFromScore || (newState.gatesPassed ?? []).length >= GATE_LIST.length)) &&
              !newState.charmCooldowns[c.id] &&
              // v7.70.0: a shattered fragile charm is gone for the run.
              !(newState.shatteredCharms ?? []).includes(c.id)
          );
          const charmOffer = gameUtils.getOffer(charmsToOfferFrom, 3, newState) as { offeredItems: Charm[]; offerDetails: { id: string; score: number }[] };
          // Charm sets (v7.41): with part of a set held, the last card is sometimes a missing piece.
          const { offeredItems: offeredCharms, offerDetails } = pullSetPiece(charmOffer, charmsToOfferFrom, newState);

          if(offeredCharms.length > 0) {
            if (offeredCharms.some(c => c.id === PHOENIX_DOWN.id)) newState.phoenixOffered = true;
            // Update state for weighting logic
            newState.offerHistory.push(offerDetails);
            newState.totalOffersMade++;
            offerDetails.forEach(offer => {
                const id = offer.id;
                const stats = { ...(newState.itemStats[id] || { offered: 0, lastOfferedTurn: -1 }) };
                stats.offered++;
                stats.lastOfferedTurn = totalWords + 1; // current turn
                newState.itemStats[id] = stats;
                newState.sessionOfferCounts[id] = (newState.sessionOfferCounts[id] || 0) + 1;
            });

            soundService.playModalOpen();
            modalQueue.push({ type: 'charm-selection', title: 'Charm Earned!', content: powerWordOffer === 'cake' ? '🎂 The cake was real this time: pick a charm.' : newState.neuralyzerOffer ? '🕶️ *flash* The Neuralyzer lined this one up: pick a charm.' : `You played ${newState.wordMilestoneProgress.nextUnlock} more words.`, data: offeredCharms });
            newState.neuralyzerOffer = false;
          }
          newState.wordMilestoneProgress.count = 0;
          newState.wordMilestoneProgress.nextUnlock += 2;
      }

      const recycledTiles: Tile[] = [];
      

      let tempNewHand: (Tile | null)[];
      let newBag: string[];
      
      // v8.9.0: JOKER's wild tile only lasts the hand it landed in.
      const handNoWild = (hand ?? []).map(t => (t?.wild ? null : t));
      const cleanHand = handNoWild.filter(t => t === null || !t.isDuplicate);
      while (cleanHand.length < RACK_SIZE) {
          cleanHand.push(null);
      }
      if (cleanHand.length > RACK_SIZE) {
          cleanHand.splice(RACK_SIZE);
      }

      if (isSuperHand) {
          const deal = gameUtils.dealNewHand(tileBag, [], willTriggerGoldenRound);
          let finalDealHand = applyMutation(deal.hand, willTriggerGoldenRound);


          const paddedDeal = Array(RACK_SIZE).fill(null);
          finalDealHand.forEach((tile, i) => paddedDeal[i] = tile);
          tempNewHand = paddedDeal;
          newBag = deal.tileBag;
      } else {
          const handTilesRemainingCount = handNoWild.filter(t => t !== null).length;
          // Top the hand back up to the standard hand size (config/gameplay.ts).
          const replenishCount = refillCount(handTilesRemainingCount, handSizeFor(gameState));
          
          const drawResult = gameUtils.drawTiles(replenishCount, tileBag, willTriggerGoldenRound);
          let finalDrawnTiles = applyMutation(drawResult.newTiles, willTriggerGoldenRound);

          
          let tempHand = [...cleanHand];
          
          recycledTiles.forEach(tile => {
              const emptySlot = tempHand.indexOf(null);
              if (emptySlot !== -1) tempHand[emptySlot] = tile;
          });
          
          finalDrawnTiles.forEach(tile => {
              const emptySlot = tempHand.findIndex(slot => slot === null);
              if(emptySlot !== -1) tempHand[emptySlot] = tile;
          });

          tempNewHand = tempHand;
          newBag = drawResult.remainingBag;
      }

      const { newHand: preChuckHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(tempNewHand, newBag, willTriggerGoldenRound);
      if (balancingMessage) {
        showMessage(balancingMessage, 1500);
      }

      let finalHand = preChuckHand;
      // Why? Because Chuck Norris. scores x2 on Y words in calculateScore since v7.58.0 (it used to turn a random tile 2x here).
      trackMission({ type: 'word', word, score: wordLogEntry.score, comboFilled, goldenStarted: newState.consecutiveValidWords + 1 >= newState.goldenRoundThreshold });

      // --- 9. GOLDEN ROUND TRIGGER LOGIC ---
      newState.consecutiveValidWords++;
      if (newState.consecutiveValidWords >= newState.goldenRoundThreshold) {
          soundService.playMilestone();
          
          newState.roundType = 'golden';
          newState = creditTime(newState, 'goldenRounds', 1);
          const handTiles = finalHand.filter((t): t is Tile => t !== null);
          if (handTiles.length > 0) {
              // v7.60.0: from the tile stream, so the Daily Challenge deals everyone the same Golden Tile.
              const randomTile = handTiles[Math.floor(gameUtils.tileRoll() * handTiles.length)];
              newState.goldenTileId = randomTile.id;
          }
          
          modalQueue.push({
              type: 'info',
              title: '🌟 GOLDEN ROUND! 🌟',
              data: { golden: true },
              content: `${newState.goldenPowerWord != null ? '🌟 GOLDEN unlocked' : 'Your streak unlocked'} a Golden Round: one word, scored big.\n\n- ${GAMEPLAY.goldenRoundSeconds}-second clock (your time bank waits)\n- No strikes\n- Your word scores in full (charms too), then x${GAMEPLAY.goldenRound.multiplier}\n- Use the glowing ★ Golden Tile and it's x${GAMEPLAY.goldenRound.tileMultiplier}!`
          });
          
          // A Golden Round started by the GOLDEN power word keeps its streak in goldenPowerWord (restored after the round).
          newState.consecutiveValidWords = 0;
          
          // Dispatch and return early for Golden Round trigger
          dispatch({ type: 'HANDLE_SUBMIT_SUCCESS', payload: { gameState: newState, hand: sanitizeHand(finalHand), tileBag: finalBag, modalQueue } });
          dispatch({ type: 'SET_IS_LOADING', payload: false });
          return;
      }
      
      const consumedPPs = { ...newState.activePowerPlays };
      let consumedBuffs = [...newState.activeBuffs];

      if (consumedPPs.duckHunt?.ready) {
          delete consumedPPs.duckHunt;
          consumedBuffs = consumedBuffs.filter(b => b.id !== 'duckHunt');
      }

      if (wordLockActive) { delete consumedPPs.wordLock; consumedBuffs = consumedBuffs.filter(b => b.id !== 'wordLock'); }
      // Cassie's Clue (v7.89.0) waits for a word with C, A and T, instead of being lost on the next word.
      if ((consumedPPs as any).cassiesClue && ['C', 'A', 'T'].every(l => word.toUpperCase().includes(l))) {
          delete (consumedPPs as any).cassiesClue;
          consumedBuffs = consumedBuffs.filter(b => b.id !== 'cassiesClue');
      }
      // More Than Meets the Eye is spent by the word that uses its combo tile.
      if ((consumedPPs as any).moreThanMeets && submittedTiles.some(t => t.id === (consumedPPs as any).moreThanMeets.tileId)) {
          delete (consumedPPs as any).moreThanMeets;
          consumedBuffs = consumedBuffs.filter(b => b.id !== 'moreThanMeets');
      }
      ['goToEleven', 'biglyScore', 'multiverseOfSadness', 'nuclearOption', 'redWedding', 'wakandaForever', 'heisenberg', 'skywalkerBloodline', 'leafOnTheWind', 'doubleOrNothing', 'cowabunga', 'holdOntoYourButts', 'tetrisTouch', 'blueShellSurprise', 'pinkyAndTheBrain', 'letsGetDangerous', 'slimShadyShuffle', 'spaceInvader', 'upsideDown', 'jackass', 'birdBox'].forEach(id => { 
          if ((consumedPPs as any)[id]) { 
              delete (consumedPPs as any)[id]; 
              consumedBuffs = consumedBuffs.filter(b => b.id !== id); 
          }
      });

      // Gift From Thanos (v7.36.7) is spent only by a word of thanosGiftLetters+ letters.
      if ((consumedPPs as any).thanosGift && word.length >= POWER_PLAY_VALUES.thanosGiftLetters) {
          delete (consumedPPs as any).thanosGift;
          consumedBuffs = consumedBuffs.filter(b => b.id !== 'thanosGift');
      }
      // Old Schrute Bucks (a 1-point cap, before v7.36.7) from a saved run: just clear it.
      if ((consumedPPs as any).schruteBucks === true) {
          delete (consumedPPs as any).schruteBucks;
          consumedBuffs = consumedBuffs.filter(b => b.id !== 'schruteBucks');
      }
      if (consumedPPs.wordionaireCap) { delete consumedPPs.wordionaireCap; consumedBuffs = consumedBuffs.filter(b => b.instanceId !== 'wordionaire_cash'); }
      if (consumedPPs.wordionaireDouble) { delete consumedPPs.wordionaireDouble; consumedBuffs = consumedBuffs.filter(b => b.instanceId !== 'wordionaire_double'); }

      if (consumedPPs.sonicSpeed) { if (consumedPPs.sonicSpeed.count > 1) { consumedPPs.sonicSpeed = { ...consumedPPs.sonicSpeed, count: consumedPPs.sonicSpeed.count - 1 }; } else { delete consumedPPs.sonicSpeed; consumedBuffs = consumedBuffs.filter(b => b.id !== 'sonicSpeed'); }}
      
      WORD_COUNTDOWN_POWER_PLAYS.forEach(id => {
          const entry = (consumedPPs as any)[id];
          if (!entry) return;
          if (entry.words > 1) {
              (consumedPPs as any)[id] = { ...entry, words: entry.words - 1 };
              return;
          }
          delete (consumedPPs as any)[id];
          consumedBuffs = consumedBuffs.filter(b => b.id !== id);
          if (id === 'boardGameNight') showMessage('🎲 Board Game Night is over. Good game!', 3000);
          if (id === 'letterUpgrade' && entry.letter) {
              const { [entry.letter]: _gone, ...rest } = newState.letterMultipliers;
              newState.letterMultipliers = rest;
          }
          if (id === 'polish' && entry.letter) {
              const { [entry.letter]: _gone, ...rest } = newState.wordMultipliersByLetter;
              newState.wordMultipliersByLetter = rest;
          }
      });

      newState.activePowerPlays = consumedPPs;
      if (quackStarts) {
          newState.activePowerPlays = { ...newState.activePowerPlays, quackAttack: { words: QUACK_ATTACK.words } };
          consumedBuffs = [...consumedBuffs.filter(b => b.id !== 'quackAttack'), { id: 'quackAttack', name: 'Quack Attack', icon: '🦆', description: `Your next ${QUACK_ATTACK.words} words score x${QUACK_ATTACK.multiplier}, charm points too.`, flavorText: 'Ducks fly together!', subtheme: 'score', effectType: 'next_word', durationTag: 'LIMITED', activate: () => ({}) } as any];
      }
      if (blueSteelStarts) {
          newState.activePowerPlays = { ...newState.activePowerPlays, blueSteel: { words: 1 } };
          consumedBuffs = [...consumedBuffs.filter(b => b.id !== 'blueSteel'), { id: 'blueSteel', name: 'Blue Steel', icon: '💙', description: `Your next word scores x${BLUE_STEEL.multiplier} on its whole score: tiles, charms and every bonus.`, flavorText: 'Really, really ridiculously good-looking.', subtheme: 'score', effectType: 'next_word', durationTag: 'ONE_TIME', activate: () => ({}) } as any];
      }
      newState.activeBuffs = consumedBuffs;


      dispatch({ type: 'HANDLE_SUBMIT_SUCCESS', payload: { gameState: newState, hand: sanitizeHand(finalHand), tileBag: finalBag, modalQueue }});
      dispatch({ type: 'SET_IS_LOADING', payload: false });
      if (modalQueue.length === 0) {
          handleStartNextRound();
      }
  }, [gameState, hand, tileBag, applyMutation, showMessage, handleStartNextRound, onScoreUpdate, isChallengeLock, totalWords, powerWord, trackMission, time]);
  
   const handleSubmit = async () => {
    const word = (buildRow ?? []).filter(i => i).map(item => item!.tile.letter).join('');
    
    if (isChallengeLock) {
        soundService.playValidWord(word.length);

        let newState = { ...gameState, challengeActive: false, consecutiveSuccesses: 0 };
        
        // When a challenge is lost, the streak is always reset, regardless of success
        newState.consecutiveValidWords = 0;
        
        const message = `There was a word: ${word.toUpperCase()}, played for 0 points.`;
        showMessage(message, 3000);

        if (state.challengeWordData) {
            const challengedWordLogEntry: WordLogEntry = {
                type: 'word',
                word: state.challengeWordData.word,
                score: 0,
                baseScore: 0,
                status: 'valid',
                definition: `(From STUCK?) ${state.challengeWordData.definition || ''}`.trim(),
                cumulativeScore: newState.score,
                bonuses: [{ name: 'Stuck? (0 points)', description: '0 pts'}]
            };
            newState.log = [...newState.log, challengedWordLogEntry];
        }
        
        const submittedTiles = (buildRow ?? []).filter(i => i).map(item => item!.tile);
        const handTilesRemainingCount = (hand ?? []).filter(t => t !== null).length;
        const replenishCount = refillCount(handTilesRemainingCount, handSizeFor(gameState));
        
        const drawResult = gameUtils.drawTiles(replenishCount, tileBag, newState.roundType === 'golden');
        let finalDrawnTiles = applyMutation(drawResult.newTiles, newState.roundType === 'golden');
        
        let tempHand = [...(hand ?? [])];
        finalDrawnTiles.forEach(tile => {
            const emptySlot = tempHand.findIndex(slot => slot === null);
            if(emptySlot !== -1) tempHand[emptySlot] = tile;
        });

        const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(tempHand, drawResult.remainingBag, newState.roundType === 'golden');
        if (balancingMessage) {
            showMessage(balancingMessage, 1500);
        }
    
        dispatch({
            type: 'HANDLE_SUBMIT_SUCCESS', payload: {
                gameState: newState, 
                hand: sanitizeHand(finalHand),
                tileBag: finalBag,
                modalQueue: []
            }
        });
        handleStartNextRound();
        dispatch({ type: 'SET_CHALLENGE_WORD_DATA', payload: null });
        return;
    }

    if((word?.length ?? 0) < (gameState?.gameConfig?.minWordLength ?? 3) || isLoading || isPaused) return;

    dispatch({ type: 'SET_IS_LOADING', payload: true });
    dispatch({ type: 'SET_LOADING_MESSAGE', payload: `Validating "${word.toUpperCase()}"...` });

    const submittedTiles = (buildRow ?? []).filter(i => i).map(item => item!.tile);
    const wordLockActive = gameState?.activePowerPlays?.['wordLock'] && submittedTiles.length <= 5;
    
    let validationResult;

    if (wordLockActive) {
        validationResult = { isValid: true, definition: 'A rule-breaking word!' };
    } else {
        validationResult = await dictionaryService.lookupWord(word);
    }
    
    // v7.80.0: a short buzz on submit, a double pulse on a word that isn't one (phones that support it).
    soundService.haptic(validationResult.isValid ? 20 : [30, 40, 30]);
    // v8.16.0: the word lifts off the stage with sparks (a bigger burst for 6+ letters or a word that fills
    // the PowerPlay meter), or shakes and drops away when it isn't a word.
    wordFx(validationResult.isValid ? 'valid' : 'invalid', {
        big: word.length >= 6 || (gameState.roundType === 'normal' && (gameState.powerPlayProgress?.letters ?? 0) + word.length >= meterLettersFor(levelFor(totalWords ?? 0), gameState)),
    });
    if (validationResult.isValid) {
        soundService.playValidWord(word.length);
        
        if (gameState.roundType === 'golden') {
            await completeSubmission(word, submittedTiles, 0, 0, [], validationResult.definition ?? '', false);
            return;
        }

        if (gameState.activePowerPlays.doubleOrNothing) {
            const scoreResult = gameUtils.calculateScore(word, submittedTiles, gameState);
            const isDouble = Math.random() < POWER_PLAY_VALUES.doubleOrNothingWinChance;
            let message = '';

            if (isDouble) {
                scoreResult.totalScore *= 2;
                scoreResult.bonuses.push({ name: 'Double or Nothing (Win)', description: 'x2 Score (Coin Flip)'});
                message = `The coin flip was HEADS! Your score for "${word.toUpperCase()}" is doubled!`;
                soundService.playMilestone();
            } else {
                scoreResult.totalScore = 0;
                scoreResult.bonuses = [{ name: 'Double or Nothing (Loss)', description: 'Score set to 0 (Coin Flip)' }];
                message = `The coin flip was TAILS! Your score for "${word.toUpperCase()}" is zero.`;
                soundService.playInvalidWord();
            }
            
            // The coin flip is a gamble on the final score; a lost flip stays at 0.
            const flip = outcome(ppById('doubleOrNothing'), isDouble ? 'HEADS: DOUBLED!' : 'TAILS: ZERO', message, isDouble ? 'win' : 'lose');
            await completeSubmission(word, submittedTiles, scoreResult.totalScore, scoreResult.baseScore, scoreResult.bonuses, validationResult.definition ?? '', wordLockActive, flip, isDouble ? { scoreBeforeMultiplier: scoreResult.scoreBeforeMultiplier! * 2, wordMultiplier: scoreResult.wordMultiplier } : { capped: true });
            return;
        }
        
        const scoreResult = gameUtils.calculateScore(word, submittedTiles, gameState);

        await completeSubmission(word, submittedTiles, scoreResult.totalScore, scoreResult.baseScore, scoreResult.bonuses, validationResult.definition ?? '', wordLockActive, undefined, scoreResult);

    } else {
        if (gameState.roundType === 'golden') {
            endGoldenRound('Not a valid word. Golden Round over.');
            dispatch({ type: 'SET_IS_LOADING', payload: false });
            return;
        }
        
        if (gameState.perfectChainProgress > 0) {
            // No toast needed, the UI will just disappear.
        }

        if (gameState.powerSurgeProgress === 3 || gameState.powerSurgeProgress === 4) {
            soundService.playComboDrop();
            showMessage("Combo Lost! Don't worry, even Jack couldn’t fix this one.", 3000);
        } else if (gameState.powerSurgeProgress > 0) {
            soundService.playComboDrop();
            showMessage('😵 Combo Dropped!', 3000);
        } else {
            soundService.playInvalidWord();
            const snitchActive = gameState.activeCharms.some(c => c.id === 'goldenSnitch');
            if (snitchActive) {
                showMessage('Invalid Word! Golden Snitch count reset.', 2000);
            } else {
                showMessage('Invalid Word! Strike! Timer reset & +1 Tile', 2000);
            }
        }

      const invalidWordLogEntry: WordLogEntry = { type: 'word', word, score: 0, status: 'invalid', cumulativeScore: gameState.score };
      dispatch({ type: 'UPDATE_GAME_STATE', payload: { log: [...gameState.log, invalidWordLogEntry] } });
      
      dispatch({ type: 'HANDLE_SUBMIT_FAIL' });
      dispatch({ type: 'ADD_STRIKE', payload: { source: 'invalid_word' } });
      dispatch({ type: 'SET_IS_LOADING', payload: false });
    }
  };

  const handleClear = () => {
    if (isChallengeLock) return;
    soundService.playClear();
    dispatch({ type: 'HANDLE_CLEAR' });
  };

  const handleChallenge = async () => {
    if (isLoading || isPaused || (buildRow ?? []).some(t => t !== null) || isChallengeLock || gameState?.roundType === 'golden') return;
    if (!isStrikeChallenge && (state.gameState?.challengeCount ?? 0) <= 0) return;
    if (isStrikeChallenge && strikesRemaining <= 0) return;
    // v7.81.0: the first tap explains STUCK? instead of spending it, so nobody loses one by surprise.
    if (!storage.getString(playerKey(STORAGE_KEYS.stuckTip))) {
        storage.setString(playerKey(STORAGE_KEYS.stuckTip), '1');
        soundService.playModalOpen();
        dispatch({ type: 'SET_MODAL_CONTENT', payload: {
            type: 'info',
            title: '🤔 Stuck?',
            content: isStrikeChallenge
                ? `Tap STUCK? when you think your tiles can't make any word.\n\nThe game checks. If there's no word, you get free new tiles and +${GAMEPLAY.timeBank.stuckWinSeconds} seconds. If there is one, it shows you the word and you take a strike.\n\nTap STUCK? again to check.`
                : `Tap STUCK? when you think your tiles can't make any word.\n\nThe game checks. If there's no word, you get free new tiles, +${GAMEPLAY.timeBank.stuckWinSeconds} seconds, and you keep your STUCK?. If there is one, it goes in your word row and you play it for 0 points (that uses one).\n\nTap STUCK? again to check.`,
        } });
        return;
    }

    soundService.playChallenge();

    dispatch({ type: 'SET_LOADING_MESSAGE', payload: "Consulting the word oracles...\n\n\"You've got to ask yourself one question: 'Do I feel lucky?' Well, do you, punk?\"" });
    dispatch({ type: 'SET_IS_LOADING', payload: true });

    const availableTiles = (state.hand ?? []).filter((t): t is Tile => t !== null);
    let foundWord: string | null = null;
    let challengeLost = false;

    // 1. Search the full word list for any playable word
    const playable = await dictionaryService.findPlayableWord(availableTiles.map(t => t.letter), { minLength: 3 });
    if (playable) {
        foundWord = playable.toUpperCase();
        challengeLost = true;
    }
    
    if (challengeLost && foundWord) {
        if ((state.gameState?.powerSurgeProgress ?? 0) === 3 || (state.gameState?.powerSurgeProgress ?? 0) === 4) {
            soundService.playComboDrop();
            showMessage("Combo Lost! Don't worry, even Jack couldn’t fix this one.", 3000);
        } else if ((state.gameState?.powerSurgeProgress ?? 0) > 0) {
            soundService.playComboDrop();
            showMessage('😵 Combo Dropped!', 3000);
        }

        const foundWordUpper = foundWord.toUpperCase();
        if (isStrikeChallenge) {
            const wordDef = await dictionaryService.getDefinition(foundWordUpper) ?? 'A valid word discovered by the game.';
            missedWordsService.addMissedWord(foundWordUpper, wordDef);

            const strikeChallengeLostLogEntry: WordLogEntry = {
                type: 'word',
                word: foundWordUpper,
                status: 'valid',
                score: 0,
                baseScore: 0,
                cumulativeScore: state.gameState.score,
                definition: wordDef,
                bonuses: [{ name: 'Stuck? (a strike)', description: 'There was a word after all, so it cost a strike.' }],
            };

            dispatch({ type: 'ADD_STRIKE', payload: { source: 'challenge' } });
            dispatch({ type: 'UPDATE_GAME_STATE', payload: { log: [...state.gameState.log, strikeChallengeLostLogEntry], consecutiveSuccesses: 0, consecutiveValidWords: 0 } });
            
            dispatch({ type: 'SET_MODAL_CONTENT', payload: { 
                type: 'info', 
                title: '❌ There was a word', 
                content: `Your tiles could make ${foundWordUpper}, so that's a strike.`
            }});

        } else {
            // Regular challenge lost: force user to play the word.
            const handNow = state.hand ?? [];
            // Combo tiles (QU, ING...) cover several letters, so match tiles to the word properly.
            const tileIndexes = assignTilesToWord(foundWordUpper, handNow.map(t => t?.letter));
            const tilesToMove = (tileIndexes ?? []).map(i => ({ tile: handNow[i]!, originalIndex: i }));

            if (tileIndexes) {
                const wordDefForLog = await dictionaryService.getDefinition(foundWordUpper) ?? "A valid word found by challenge.";
                missedWordsService.addMissedWord(foundWordUpper, wordDefForLog);
                dispatch({ type: 'SET_CHALLENGE_WORD_DATA', payload: { word: foundWordUpper, score: 0, definition: wordDefForLog, status: 'valid' } });
                soundService.playInvalidWord();
                showMessage(`There was a word: ${foundWordUpper}! Play it for 0 points.`, 3000);
                dispatch({ type: 'UPDATE_GAME_STATE', payload: { challengeCount: (state.gameState?.challengeCount ?? 0) - 1, consecutiveValidWords: 0 } });
                dispatch({ type: 'CHALLENGE_FAILED', payload: { tilesToMove } });
            } else {
                challengeLost = false; // Fallback to win condition
            }
        }
    }

    if (!challengeLost) {
      // CHALLENGE WON
      soundService.playMilestone();
      let messageText;
      if (isStrikeChallenge) {
        messageText = `You called it! No word in your tiles: +${GAMEPLAY.timeBank.stuckWinSeconds} sec and free new tiles.`;
      } else {
        messageText = `You called it! No word in your tiles: +${GAMEPLAY.timeBank.stuckWinSeconds} sec, free new tiles, and you keep your STUCK?`;
      }
      showMessage(messageText, 3000);
      handleShuffle(true, true); // Free shuffle on win, and from challenge
    }

    if (state.gameState?.activeCharms.some(c => c.id === 'doubleDare')) {
      dispatch({ type: 'CHARM_PAYOUT', payload: { id: 'doubleDare', points: CHARM_BONUS.doubleDare, description: `STUCK? used: +${CHARM_BONUS.doubleDare} points.` } });
    }
    dispatch({ type: 'SET_IS_LOADING', payload: false });
  };
    const potentialScore = useMemo(() => {
        const word = wordFromBuildRow;
        if ((word?.length ?? 0) < (gameState?.gameConfig?.minWordLength ?? 3) || (buildRow ?? []).every(i => i === null)) {
            return 0;
        }
        const tiles = (buildRow ?? []).filter((i): i is { tile: Tile, originalIndex: number } => i !== null).map(item => item.tile);
        const scoreResult = gameUtils.calculateScore(word, tiles, gameState);
        return scoreResult.totalScore;
    }, [buildRow, wordFromBuildRow, gameState]);

    const challengeButtonText = useMemo(() => isStrikeChallenge
        ? `GAMBLE STRIKE (${strikesRemaining})`
        : `CHALLENGE (${gameState?.challengeCount ?? 0})`, [isStrikeChallenge, strikesRemaining, gameState?.challengeCount]);

    /** A gamble card's decision is in: apply it (and a Minesweeper strike) and show the outcome. */
    /** An arcade mini-game finished (or was skipped). Skipping closes the card with nothing paid. */
    const handleResolveMiniGame = (r: { points: number; headline: string; detail: string; seconds?: number } | null) => {
        const data = state.modalContent?.data as { id?: MiniGameId; gate?: number } | undefined;
        const info = data?.id ? MINI_GAMES[data.id] : undefined;
        if (data?.gate) sendStat({ type: 'gate', gate: data.gate, result: r ? 'played' : 'skip', points: Math.max(0, Math.round(r?.points ?? 0)) });
        if (!r || !info) { handleCloseModal(); return; }
        dispatch({ type: 'APPLY_MINIGAME', payload: { name: info.name, icon: info.icon, points: r.points, headline: r.headline, detail: r.detail, flat: !!data?.gate, seconds: r.seconds } });
    };

    const handleResolveGamble = (r: GambleResult) => {
        const powerPlay = ppById(state.modalContent?.data?.id);
        // v7.109.1: a card that closes without a result pays nothing instead of crashing on r.points.
        if (!powerPlay || !r) { dispatch({ type: 'CLOSE_MODAL' }); return; }
        dispatch({ type: 'APPLY_GAMBLE', payload: { powerPlay, points: r.points, seconds: r.seconds, shuffles: r.shuffles, headline: r.headline, detail: r.detail, tone: r.tone } });
        if (r.strike) dispatch({ type: 'ADD_STRIKE' });
        // v8.4.0: a card that showed its own result (Gump Luck) skips the "You got" card.
        if (r.shown) dispatch({ type: 'CLOSE_MODAL' });
        // The Price Is Right: the bid waits for the next word.
        if (r.arm) dispatch({ type: 'UPDATE_GAME_STATE', payload: {
            activePowerPlays: { ...gameState.activePowerPlays, [powerPlay.id]: r.arm.value },
            activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== powerPlay.id), { ...powerPlay, description: r.arm.description }],
        } });
        // Draft Day: the picked pack joins the hand.
        if (r.draft) dispatch({ type: 'DRAFT_TILES', payload: { letters: r.draft } });
        // v8.7.0: Countdown's called hand, Pawn Stars' sold tiles.
        if (r.hand) dispatch({ type: 'REPLACE_HAND', payload: { letters: r.hand } });
        if (r.sell) dispatch({ type: 'SELL_TILES', payload: { ids: r.sell } });
        // Scrooge's Money Bin (v7.55.0): caught coins are Credits, paid outside the run.
        if (r.credits) onLexCoinChange(r.credits, `🎩 Money Bin: +${r.credits}`);
        // WILDCARD: the free tile joins the hand.
        if (r.tile) dispatch({ type: 'ADD_FREE_TILE', payload: { letter: r.tile } });
        // Lucky Charms: the charm from the box goes on (bumping the picked one when slots are full).
        if (r.charm) {
            const charm = CHARMS_LIST.find(c => c.id === r.charm!.id);
            if (charm) dispatch({ type: 'CHOOSE_CHARM', payload: { charm, hand: hand ?? [], allOffered: [charm], replaceId: r.charm.replaceId } });
        }
    };

    const handleSaveClick = () => {
        soundService.playUIClick();
        dispatch({ type: 'SHOW_SAVE_MODAL' });
    };
    
    const handleConfirmSave = () => {
        if (!ownsSave()) { leaving.current = true; setLostSave(true); dispatch({ type: 'PAUSE_GAME' }); return; }
        const screenState: GameScreenState = {
            gameState, time, hand, buildRow, tileBag, message: '',
            isPaused: false, isLoading: false, loadingMessage: null, modalContent: null, modalQueue: [],
            tilesToSwap: [], tileToTransform: null, challengeWordData: null, tileForSelection: null, lastTurnState: null, highlightedTileIds: { first: null, rest: [] }, longWordBonusNotified: false,
        };
        onSaveGame(withDailyStream(screenState));
    };

    const showBuffInfo = (buff: Charm | PowerPlay) => {
        soundService.playModalOpen();
        dispatch({
            type: 'SET_MODAL_CONTENT',
            payload: {
                type: 'buff-info',
                title: `ℹ️ ${buff.name}`,
                data: buff,
            }
        });
    };
    
    /** Finds the longest playable word in the hand, highlights its tiles in order, and returns it ('' if none). */
    const revealBestWord = async (searching: string, found: (word: string) => string, none: string): Promise<string> => {
        dispatch({ type: 'SET_IS_LOADING', payload: true });
        dispatch({ type: 'SET_LOADING_MESSAGE', payload: searching });

        const availableTiles = (hand ?? []).filter((t): t is Tile => t !== null);
        const longestWord = await dictionaryService.findPlayableWord(availableTiles.map(t => t.letter), { minLength: 3, longest: true });
        const bestWord = longestWord ? longestWord.toUpperCase() : '';

        if (bestWord) {
            showMessage(found(bestWord), 4000);
            const tileIds = (assignTilesToWord(bestWord, availableTiles.map(t => t.letter)) ?? []).map(i => availableTiles[i].id);
            dispatch({ type: 'SET_HIGHLIGHTED_TILES', payload: { first: tileIds[0] ?? null, rest: tileIds.slice(1) } });
        } else {
            showMessage(none, 3000);
        }
        dispatch({ type: 'SET_IS_LOADING', payload: false });
        return bestWord;
    };

    // Wordionaire's Phone-a-Friend: the reducer has already spent the PowerPlay and closed the picker.
    const handlePhoneAFriend = async () => {
        const bestWord = await revealBestWord('Phoning a friend...', w => `📞 Your friend says: ${w}!`, '📞 Your friend is stumped. No words found!');
        const entry: EventLogEntry = {
            type: 'event', id: `pp-wordionaire-phone-${Date.now()}`, name: 'Wordionaire: Phone-a-Friend',
            description: bestWord ? `Your friend suggested: ${bestWord}` : 'Your friend was stumped.', icon: '📞',
            scoreChange: 0, cumulativeScore: gameState.score,
        };
        dispatch({ type: 'UPDATE_GAME_STATE', payload: { log: [...gameState.log, entry] } });
    };

    const handleCarmenSandiegoActivation = async () => {
        const bestWord = await revealBestWord('Searching the globe for clues...', w => `A clue was found: ${w}!`, 'The trail went cold. No words found!');

        const newLogEntry: EventLogEntry = {
            type: 'event', id: `pp-carmenSandiego-${Date.now()}`, name: 'Where in the World is Carmen Sandiego?',
            description: bestWord ? `Revealed the word: ${bestWord}` : 'No possible word was found.', icon: '🗺️',
            scoreChange: 0, cumulativeScore: gameState.score
        };

        dispatch({
            type: 'UPDATE_GAME_STATE',
            payload: {
                log: [...gameState.log, newLogEntry],
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== 'carmenSandiego'),
                powerPlayUses: { ...gameState.powerPlayUses, carmenSandiego: (gameState.powerPlayUses.carmenSandiego || 0) + 1 }
            }
        });
    };

    // v7.84.1: Multiplicity's "Use it now": fire the copy as soon as it's in the pocket.
    const copyThenUse = useRef<string | null>(null);
    useEffect(() => {
        const id = copyThenUse.current;
        if (!id || isPaused) return;
        const copy = (gameState?.availablePowerPlays ?? []).find(p => p.id === id);
        if (!copy || (gameState?.availablePowerPlays ?? []).some(p => p.id === 'multiplicity')) return;
        copyThenUse.current = null;
        handleActivatePowerPlay(copy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gameState?.availablePowerPlays, isPaused]);

    const handleActivatePowerPlay = (powerPlay: PowerPlay, confirmed: boolean | 'use' = false) => {
        const cantActClear = powerPlay.id === 'actClear' && (time <= POWER_PLAY_VALUES.actClearKeepSeconds || gameState.roundType === 'golden');
        // Multiplicity first opens a read-first card (v7.36.5); its mission counts when the copy is confirmed.
        const justLooking = powerPlay.id === 'multiplicity' && !confirmed;
        if (!(powerPlay.id === 'buyAVowel' && gameState.score < POWER_PLAY_VALUES.buyAVowelCost) && !cantActClear && !justLooking) {
            trackMission({ type: 'powerplay', id: powerPlay.id, subtheme: powerPlay.subtheme });
        }
        if (powerPlay.id === 'withGreatPower') {
            soundService.playPowerUp();
            if (strikesRemaining > 1) {
                const scoreChange = prizeFor(500, runLevel(gameState));
                const newScore = gameState.score + scoreChange;
                const newStrikes = gameState.strikes + 1;
                const newLogEntry: EventLogEntry = {
                    type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                    description: `Sacrificed a strike for +${scoreChange} points.`, icon: '🕷️',
                    scoreChange: scoreChange, cumulativeScore: newScore
                };
                dispatch({
                    type: 'UPDATE_GAME_STATE',
                    payload: {
                        score: newScore,
                        strikes: newStrikes,
                        log: [...gameState.log, newLogEntry],
                        availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                        powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 }
                    }
                });
                showMessage("With Great Power comes a great point bonus!", 2500);
            } else {
                showMessage("Cannot use With Great Power with only 1 strike left.", 3000);
            }
            return;
        }
        if (powerPlay.id === 'carmenSandiego') {
            soundService.playPowerUp();
            handleCarmenSandiegoActivation();
            return;
        }

        if (powerPlay.id === 'luckyCharms') {
            const pool = CHARMS_LIST.filter(c =>
                c.effectType !== 'selection' && !gameState.activeCharms.some(a => a.id === c.id) &&
                c.id !== PHOENIX_DOWN.id && // only ever from a charm offer
                !(gameState.shatteredCharms ?? []).includes(c.id) &&
                !(c.id === 'goldenSnitch' && snitchTargetFor(gameState.snitchCatches ?? 0) === null) &&
                !(c.id === 'gottaCatchEmAll' && gameState.pokedexComplete) &&
                !(c.id === 'mrGlass' && gameState.strikes >= maxStrikesFor({ ...gameState, activeCharms: [...gameState.activeCharms, c] })));
            const charm = pool[Math.floor(Math.random() * pool.length)];
            if (!charm) { showMessage('🍀 No charms left to give!', 2500); return; }
            // Picked now and carried in the pop-up's data (saved with the run), so the box can't be re-shaken.
            // v8.19.1 (the owner): with full slots the card lets the player pick which charm goes, or keep
            // theirs; it used to bump a random one out.
            soundService.playPowerUp();
            dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'gamble', title: powerPlay.name, data: { id: powerPlay.id, icon: powerPlay.icon, charmId: charm.id } } });
            return;
        }
        // --- v7.25 gambles ---
        if (GAMBLE_CARD_IDS.includes(powerPlay.id)) {
            soundService.playPowerUp();
            // v8.7.0: Countdown and Pawn Stars work on the whole hand, so the word row goes back first.
            if (powerPlay.id === 'countdownLetters' || powerPlay.id === 'pawnStars' || powerPlay.id === 'minuteToWinIt') dispatch({ type: 'RETURN_BUILD_ROW' });
            // WILDCARD's card says up front whether a shield would take its strike.
            const shielded = powerPlay.id === 'wildcard' && !!(gameState.activePowerPlays.strikeShield || gameState.activePowerPlays.plotArmor);
            // Wario's bags (v7.55.0) grey out any that would cost more seconds than the clock has.
            const clock = powerPlay.id === 'warioWarp' ? { clock: Math.floor(time) } : {};
            dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'gamble', title: powerPlay.name, data: { id: powerPlay.id, icon: powerPlay.icon, ...(shielded ? { shielded } : {}), ...clock } } });
            return;
        }
        // --- v8.25.0 drop: four pocket PowerPlays that act right away ---
        if (powerPlay.id === 'demolitionMan') {
            if (gameState.roundType === 'golden') { showMessage('🥶 Not during a Golden Round. Demolition Man stays in your pocket.', 3000); return; }
            if (Math.floor(time) - POWER_PLAY_VALUES.demolitionKeep < 1) { showMessage(`🥶 Not enough on the clock to freeze. It always leaves you ${POWER_PLAY_VALUES.demolitionKeep} seconds.`, 3000); return; }
            soundService.playPowerUp();
            dispatch({ type: 'DEMOLITION_FREEZE', payload: { powerPlay } });
            return;
        }
        if (['toolTime', 'nineToFive', 'jackSparrowsCompass', 'breakfastClub'].includes(powerPlay.id)) {
            const level = runLevel(gameState);
            const spend = (extra: Partial<GameState>, description: string, scoreChange = 0) => dispatch({ type: 'UPDATE_GAME_STATE', payload: {
                ...extra,
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 },
                log: [...gameState.log, { type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name, icon: powerPlay.icon,
                    description, scoreChange, cumulativeScore: extra.score ?? gameState.score } as EventLogEntry],
            } });
            const payPrize = (listed: number, why: string) => {
                const pts = prizeFor(listed, level);
                spend({ score: gameState.score + pts }, `${why} +${pts} points.`, pts);
                showMessage(`${powerPlay.icon} ${why} +${pts} points.`, 3200);
            };
            if (powerPlay.id === 'toolTime') {
                const upgradable = gameState.activeCharms.filter(c => UPGRADABLE_CHARM_IDS.has(c.id) && !(gameState.charmUpgrades ?? []).includes(c.id));
                soundService.playPowerUp();
                if (!upgradable.length) return payPrize(POWER_PLAY_VALUES.toolTimeFallback, gameState.activeCharms.length ? 'None of your charms can take an upgrade, so' : 'No charms to upgrade, so');
                spend({}, 'Opened a free charm upgrade.');
                dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'anvil', title: '🛠️ TOOL TIME!', content: 'More power! Pick one of your charms to upgrade for free.' } });
                return;
            }
            if (powerPlay.id === 'nineToFive') {
                const done = levelProgressFor(totalWords).done;
                if (done <= 0) { showMessage('🕔 Play a word on this level first. 9 to 5 stays in your pocket.', 3000); return; }
                soundService.playPowerUp();
                return payPrize(nineToFivePay(done), `Clocked out after ${done} ${done === 1 ? 'word' : 'words'} this level:`);
            }
            if (powerPlay.id === 'jackSparrowsCompass') {
                const pool = [...(hand ?? []), ...(buildRow ?? []).map(i => i?.tile)].filter((t): t is Tile => !!t && !t.wild && t.letter !== '?');
                const letters = pool.map(t => t.letter.toUpperCase());
                const found = new Set(gameState.foundEasterEggs.map(e => e.id));
                const secrets = EASTER_EGGS.filter(e => e.word && !e.reward.effect && !found.has(e.id) && assignTilesToWord(e.word.toUpperCase(), letters));
                soundService.playPowerUp();
                if (!secrets.length) return payPrize(POWER_PLAY_VALUES.compassFallback, 'The compass spins: no secret word in your tiles, so');
                const egg = secrets[Math.floor(Math.random() * secrets.length)];
                spend({ compass: { word: egg.word!.toUpperCase() } }, `Pointed to a ${egg.word!.length}-letter secret word in your tiles.`);
                showMessage(`🧭 The compass points to a ${egg.word!.length}-letter secret: its tiles are lit.`, 3500);
                return;
            }
            // 🧑‍🤝‍🧑 The Breakfast Club: a charm offer of set pieces (pieces that grow a started set first).
            const available = CHARMS_LIST.filter(c => c.effectType !== 'selection' && c.id !== PHOENIX_DOWN.id
                && !gameState.activeCharms.some(a => a.id === c.id) && !(gameState.shatteredCharms ?? []).includes(c.id));
            const offered = breakfastClubOffer(gameState.activeCharms.map(c => c.id), available);
            if (!offered.length) { showMessage('🧑‍🤝‍🧑 No set pieces left to offer. The Breakfast Club stays in your pocket.', 3000); return; }
            soundService.playPowerUp();
            spend({}, 'Opened a charm offer of set pieces.');
            dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'charm-selection', title: '🧑‍🤝‍🧑 The Breakfast Club', content: 'Pick a set piece. The ones that grow a set you hold come first.', data: offered } });
            return;
        }
        if (powerPlay.id === 'neuralyzer') {
            dispatch({ type: 'NEURALYZE', payload: { powerPlay } });
            return;
        }
        // --- v7.28 ---
        if (powerPlay.id === 'jackass') {
            if (gameState.strikes + 1 >= maxStrikes) { showMessage('🛒 One more strike would end your run. Jackass stays in your pocket.', 3000); return; }
            soundService.playPowerUp();
            dispatch({ type: 'JACKASS', payload: { powerPlay } });
            return;
        }
        if (powerPlay.id === 'multiplicity') {
            const last = gameState.lastPowerPlayUsed ? ppById(gameState.lastPowerPlayUsed) : undefined;
            if (!last) { showMessage('👯 Nothing to copy yet. Use a PowerPlay first, then Multiplicity copies it.', 3000); return; }
            // v7.36.5: show the copy target in full first, so the player can read it before deciding.
            if (!confirmed) {
                soundService.playUIClick();
                dispatch({ type: 'SET_MODAL_CONTENT', payload: { type: 'powerplay-activation', title: 'Multiplicity', data: powerPlay } });
                return;
            }
            handleCloseModal();
            soundService.playPowerUp();
            // v7.84.1 (the owner: too many taps): "Use it now" copies and fires the copy in one go. The copy
            // lands in the pocket first, then fires once the pocket has updated (useCopyNow below), so it acts
            // on the new pocket rather than the one still holding Multiplicity.
            if (confirmed === 'use') copyThenUse.current = last.id;
            dispatch({ type: 'UPDATE_GAME_STATE', payload: {
                availablePowerPlays: gameState.availablePowerPlays.map(p => (p.id === 'multiplicity' ? { ...last } : p)),
                powerPlayUses: { ...gameState.powerPlayUses, multiplicity: (gameState.powerPlayUses.multiplicity || 0) + 1 },
                lastPowerPlayResult: confirmed === 'use' ? null : { message: `👯 Copied ${last.icon} ${last.name}. It's in your pocket.`, scoreChange: 0 },
            } });
            return;
        }

        if (powerPlay.id === 'happyPlace') {
            soundService.playPowerUp();
            const newLogEntry: EventLogEntry = {
                type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                description: `Time bank refilled to ${bankMax(gameState)} seconds.`, icon: '⛳',
                scoreChange: 0, cumulativeScore: gameState.score
            };
            dispatch({ type: 'SET_TIME', payload: Math.max(time, bankMax(gameState)) });
            dispatch({
                type: 'UPDATE_GAME_STATE',
                payload: {
                    log: [...gameState.log, newLogEntry],
                    availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
                    powerPlayUses: { ...gameState.powerPlayUses, [powerPlay.id]: (gameState.powerPlayUses[powerPlay.id] || 0) + 1 }
                }
            });
            showMessage(`⛳ Happy Place! Clock refilled to ${bankMax(gameState)} seconds.`, 2500);
            return;
        }

        if (powerPlay.id === 'warioWarp') {
            soundService.playPowerUp();
            const scoreChange = prizeFor(POWER_PLAY_VALUES.warioWarpPoints, runLevel(gameState));
            const newScore = gameState.score + scoreChange;
    
            const newLogEntry: EventLogEntry = {
                type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                description: `Gained ${scoreChange} points now; ${POWER_PLAY_VALUES.warioWarpSeconds} seconds come off the clock when the next hand is dealt.`, icon: '🛸',
                scoreChange: scoreChange, cumulativeScore: newScore
            };
    
            dispatch({ type: 'UPDATE_GAME_STATE', payload: {
                score: newScore,
                warioTimeDebt: POWER_PLAY_VALUES.warioWarpSeconds,
                // A reminder in the buffs tray until the bill is paid (v7.52.1).
                activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== 'warioWarp'), { ...powerPlay, description: `Wario's bill: you lose ${POWER_PLAY_VALUES.warioWarpSeconds} seconds off your clock when your next hand is dealt.` }],
                log: [...gameState.log, newLogEntry],
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
            }});
            showMessage(`💰 Wario Warp! +${scoreChange} points now. You'll lose ${POWER_PLAY_VALUES.warioWarpSeconds} seconds off your clock when your next hand is dealt.`, 3500);
            return;
        }
        
        if (powerPlay.id === 'schruteBucks') {
            // v7.36.7: a beet farm over the next words (it used to be a smaller Gift From Thanos).
            soundService.playPowerUp();
            const V = POWER_PLAY_VALUES;
            const buff = { ...powerPlay, description: `Beet farm: every B, E or T in your next ${V.schruteBucksWords} words pays ${V.schruteBucksPerLetter} points, with each word.` };
            dispatch({ type: 'UPDATE_GAME_STATE', payload: {
                activePowerPlays: { ...gameState.activePowerPlays, schruteBucks: { words: V.schruteBucksWords, pot: 0 } },
                activeBuffs: [...gameState.activeBuffs.filter(b => b.id !== powerPlay.id), buff],
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
            }});
            showMessage(`💵 Beet farm open! Every B, E or T in your next ${V.schruteBucksWords} words pays ${V.schruteBucksPerLetter}.`, 3200);
            return;
        }

        if (powerPlay.id === 'iceIceMaybe') {
            soundService.playPowerUp();
            // Tiles in the word-building row count too (RANDOM_TILE_POWER_PLAYS).
            const rack = withBuildRowReturned({ hand: hand ?? [], buildRow: buildRow ?? [] }).hand;
            const handTilesWithIndices = rack.map((tile, index) => ({ tile, index })).filter((item): item is { tile: Tile, index: number } => item.tile !== null);
            if (handTilesWithIndices.length === 0) {
                showMessage("Hand is empty, cannot activate!", 2000);
                return;
            }
            const randomItem = handTilesWithIndices[Math.floor(Math.random() * handTilesWithIndices.length)];
            dispatch({ type: 'RETURN_BUILD_ROW' });
            const newHand = [...rack];
            const newTile = { ...randomItem.tile, isSuper: true };
            newHand[randomItem.index] = newTile;
    
            const newLogEntry: EventLogEntry = {
                type: 'event', id: `pp-${powerPlay.id}-${Date.now()}`, name: powerPlay.name,
                description: `'${newTile.letter}' became a 4x Super Tile for this turn.`, icon: '❄️',
                scoreChange: 0, cumulativeScore: gameState.score
            };
            
            dispatch({ type: 'SET_HAND_AND_BAG', payload: { hand: newHand, tileBag } });
            dispatch({ type: 'UPDATE_GAME_STATE', payload: { 
                log: [...gameState.log, newLogEntry],
                availablePowerPlays: gameState.availablePowerPlays.filter(p => p.id !== powerPlay.id),
            }});
            dispatch({ type: 'SET_MODAL_CONTENT', payload: outcome(powerPlay, `'${newTile.letter}' IS A 4X SUPER TILE`, `Your '${newTile.letter}' tile is worth 4x its points this turn. Use it in your word!`, 'win') });
            return;
        }

        if (powerPlay.id === 'rescueDrop' && (hand ?? []).filter(t => t).length === 0 && !(buildRow ?? []).some(Boolean)) {
            showMessage("Hand is empty, cannot activate Rescue Rangers.", 2000);
            return;
        }
        
        if (powerPlay.id === 'sliders') {
            if (lastTurnState) {
                soundService.playPowerUp();
                dispatch({ type: 'RESTORE_LAST_TURN' });
                showMessage("Sliders activated! Reverting to the previous turn.", 3000);
            } else {
                showMessage("No previous turn to slide back to!", 2000);
            }
            return;
        }

        soundService.playPowerUp();
        dispatch({ type: 'ACTIVATE_POWER_PLAY', payload: powerPlay });
    };

    const handleActivateCharm = (charm: Charm) => {
        if (charm.effectType === 'selection') {
            soundService.playModalOpen();
            dispatch({
                type: 'SET_MODAL_CONTENT',
                payload: {
                    type: 'charm-activation',
                    title: `Activate: ${charm.name}`,
                    data: charm
                }
            });
        } else {
            // This case is unlikely given the current charms, but is a fallback.
            dispatch({ type: 'ACTIVATE_CHARM', payload: charm });
        }
    };
    
    const handleChoosePowerPlay = (powerPlay: PowerPlay, allOffered: PowerPlay[]) => {
        soundService.playUIClick();
        const held = gameState.availablePowerPlays[0];
        if (held && held.id !== powerPlay.id) trackMission({ type: 'powerplaySwap' });
        // Instant PowerPlays are used the moment they're picked.
        if (INSTANT_POWER_PLAY_IDS.has(powerPlay.id)) trackMission({ type: 'powerplay', id: powerPlay.id, subtheme: powerPlay.subtheme });
        const tapeId = gameState.mysteryTapeId && allOffered.some(p => p.id === gameState.mysteryTapeId) ? gameState.mysteryTapeId : null;
        sendStat({ type: 'pp_offer', offered: allOffered.map(p => p.id).join(','), picked: powerPlay.id, level: levelFor(totalWords) }, tapeId ? { mystery: tapeId } : undefined);
        dispatch({ type: 'CHOOSE_POWER_PLAY', payload: { powerPlay, allOffered } });
        // Mystery Tape: the reveal card takes the offer's place (like CARD_ON_PICK), so closing it
        // starts the next round the way closing the offer would have.
        if (tapeId === powerPlay.id) {
            const tapePoints = prizeFor(MYSTERY_TAPE.points, levelFor(totalWords));
            soundService.playMilestone();
            dispatch({ type: 'SET_MODAL_CONTENT', payload: {
                type: 'outcome', title: 'Mystery Tape',
                content: `+${tapePoints} points for taking it blind, and +${prizeFor(MYSTERY_TAPE.usePoints, levelFor(totalWords))} more when you use it.\n\n${powerPlay.description}\n\nIt's in your pocket: tap the green 📼 ▶ USE button above your tiles.`,
                data: { icon: powerPlay.icon, headline: powerPlay.name.toUpperCase(), tone: 'win' },
            } });
            return;
        }
        // These replace the offer with their own card (the reducer opens it), so the offer isn't closed
        // here: closing it would start the next round, which clears the card (the bid was skipped).
        if (CARD_ON_PICK.has(powerPlay.id)) return;
        handleCloseModal();
    };

    const handleChooseCharm = (charm: Charm, allOffered: Charm[], replaceId?: string) => {
        soundService.playUIClick();
        const alreadyOn = gameState.activeCharms.some(c => c.id === charm.id);
        const equippedCount = Math.min(CHARM_SLOTS, gameState.activeCharms.length + (replaceId || alreadyOn ? 0 : 1));
        trackMission({ type: 'charm', equippedCount, swapped: !!replaceId });
        sendStat({ type: 'charm_offer', offered: allOffered.map(c => statId(c.id)).join(','), picked: statId(charm.id), level: levelFor(totalWords) });
        dispatch({ type: 'CHOOSE_CHARM', payload: { charm, hand: hand ?? [], allOffered, replaceId } });
        handleCloseModal();
    };

    const handleUpgradeCharm = (charmId: string, allOffered: Charm[]) => {
        soundService.playUIClick();
        // `upgraded` is a newer stats field: until the Firebase rules allow it, this counts as a pass.
        sendStat({ type: 'charm_offer', offered: allOffered.map(c => statId(c.id)).join(','), picked: '', level: levelFor(totalWords) }, { upgraded: charmId });
        dispatch({ type: 'UPGRADE_CHARM', payload: { charmId, allOffered } });
        handleCloseModal();
    };

    // ⚒️ ANVIL (v8.9.0): a free upgrade, outside any charm offer (no charm_offer stat, no cooldowns).
    const handleAnvilUpgrade = (charmId: string) => {
        soundService.playUIClick();
        dispatch({ type: 'UPGRADE_CHARM', payload: { charmId, allOffered: [] } });
        handleCloseModal();
    };

    const handlePassCharm = (allOffered: Charm[]) => {
        soundService.playUIClick();
        sendStat({ type: 'charm_offer', offered: allOffered.map(c => statId(c.id)).join(','), picked: '', level: levelFor(totalWords) });
        dispatch({ type: 'PASS_CHARM', payload: { allOffered } });
        handleCloseModal();
    };

    const handleKeepPowerPlay = (allOffered: PowerPlay[]) => {
        soundService.playUIClick();
        const tapeId = gameState.mysteryTapeId && allOffered.some(p => p.id === gameState.mysteryTapeId) ? gameState.mysteryTapeId : null;
        sendStat({ type: 'pp_offer', offered: allOffered.map(p => p.id).join(','), picked: '', level: levelFor(totalWords) }, tapeId ? { mystery: tapeId } : undefined);
        dispatch({ type: 'KEEP_POWER_PLAY', payload: { allOffered } });
        handleCloseModal();
    };

    const handleAddTileToSwap = (tile: Tile, originalIndex: number) => {
        soundService.playTileClick();
        dispatch({ type: 'ADD_TILE_TO_SWAP', payload: { tile, originalIndex } });
    };

    const handleRemoveTileFromSwap = (originalIndex: number) => {
        soundService.playTileClick();
        dispatch({ type: 'REMOVE_TILE_FROM_SWAP', payload: { originalIndex } });
    };
    
    const handleExecuteSwap = () => {
        soundService.playShuffle();
        const powerPlay = modalContent?.data as PowerPlay | undefined;
        if (!powerPlay || (tilesToSwap?.length ?? 0) === 0) {
            dispatch({ type: 'CLOSE_MODAL' });
            return;
        }
        
        let newHand = [...(hand ?? [])];
        const tilesToReturnToBag = (tilesToSwap ?? []).map(item => item.tile.letter);
        let newBag = gameUtils.shuffleArray([...(tileBag ?? []), ...tilesToReturnToBag]);

        const { newTiles, remainingBag } = gameUtils.drawTiles(tilesToSwap.length, newBag, gameState?.roundType === 'golden');
        newBag = remainingBag;

        const indicesToFill = (tilesToSwap ?? []).map(item => item.originalIndex);
        
        indicesToFill.forEach((originalIndex, i) => {
            newHand[originalIndex] = newTiles[i] || null;
        });
        
        const { newHand: finalHand, newBag: finalBag, balancingMessage } = gameUtils.postProcessHand(newHand, newBag, gameState?.roundType === 'golden');
        if (balancingMessage) {
            showMessage(balancingMessage, 1500);
        }

        dispatch({ type: 'SET_HAND_AND_BAG', payload: { hand: sanitizeHand(finalHand), tileBag: finalBag } });
        dispatch({ type: 'EXECUTE_SWAP' });
    };

    // End run (v7.67.5): thrown away for good, nothing saved or recorded.
    const endRunForGood = () => {
        leaving.current = true;
        // Mark the slot ended, so no other open copy of this run writes it back.
        if (ownsSave()) { storage.remove(saveSlot); storage.setString(ownerKey, `ended-${Date.now()}`); }
        gameUtils.setTileStream(null);
        soundService.playUIClick();
        onLeaveRun?.();
    };
    const runSummary = gameState ? `${(gameState.score ?? 0).toLocaleString()} pts, level ${levelFor(totalWords)}` : undefined;
    const viewProps: GameScreenViewProps = {
        gameState,
        time,
        resumeCountdown: state.resumeCountdown ?? 0,
        handleResolveGamble,
        handleResolveMiniGame,
        handleContinueOffer,
        handleLastWords,
        lexCoins,
        powerHint,
        handlePowerHintInfo,
        skillShotTileId,
        holdOpen,
        holdArmed,
        handleHoldTap,
        deepBlueOpen,
        deepBlueUses: gameState?.deepBlueUses ?? DEEP_BLUE.uses,
        deepBlueNudge: deepBlueOpen && totalWords - (gameState?.deepBlueSince ?? totalWords) >= DEEP_BLUE.nudgeAfterWords,
        deepBlueNudgeKey: totalWords,
        clickOpen, clickReady, clickFrozen: (gameState?.freezeLeft ?? 0) > 0, handleClick,
        handleDeepBlue,
        handleScratchDone,
        handleStoreRent, handleStoreRestock, handleStoreTradeIn, handleStoreUndoTrade, handleStoreLeave, handleStaticLetter,
        handleCrocPick,
        handleBonesDone,
        upcomingTiles: [], // Psychic Friends no longer peeks at tiles (v7.54.0)
        // Smell Ya Later!: the rival's score as it climbs, in real seconds.
        raceRival: (() => {
            const r = gameState.activePowerPlays?.smellYaLater as { rival: number; startMs?: number; rate?: number } | undefined;
            return r && r.startMs !== undefined ? r.rival + rivalScore(Math.max(0, (state.quizMs ?? 0) - r.startMs) / 1000, r.rate) : undefined;
        })(),
        quizLeft: (() => {
            const q = gameState.activePowerPlays?.popQuizHotshot as { startMs?: number } | undefined;
            return q && q.startMs !== undefined ? Math.max(0, POWER_PLAY_VALUES.popQuizSeconds - ((state.quizMs ?? 0) - q.startMs) / 1000) : undefined;
        })(),
        timeGain: state.timeGain,
        message,
        hand,
        buildRow,
        isPaused,
        isLoading,
        modalContent,
        tilesToSwap,
        tileToTransform,
        tileForSelection: state.tileForSelection,
        wordFromBuildRow,
        totalWords,
        potentialScore,
        maxStrikes,
        challengeButtonText,
        tileClass,
        landed,
        onTally: setTallying,
        onSpotlight: setSpotlit,
        isMuted,
        isChallengeLock,
        highlightedTileIds: state.highlightedTileIds,
        isStrikeChallenge,
        strikesRemaining,
        handleMuteToggle,
        handleCloseModal,
        handlePhoneAFriend,
        handleShowMilestoneInfo,
        handleShowEventLog,
        handleMoveToBuild,
        handleReturnToHand,
        handleShuffle,
        handleSubmit,
        handleClear,
        handleChallenge,
        handleSaveClick,
        handleConfirmSave,
        handleEndRun: () => setEndingRun(true),
        endRun: endingRun ? { summary: runSummary, onCancel: () => setEndingRun(false), onConfirm: endRunForGood,
            // v8.9.1: on the scored Daily, say whether ending it uses today's try.
            dailyNote: daily && !daily.practice ? (dailyPlayed ? 'used' as const : 'unused' as const) : undefined } : null,
        onLostSave: lostSave ? () => { gameUtils.setTileStream(null); onLeaveRun?.(); } : null,
        showBuffInfo,
        handleActivatePowerPlay,
        handleActivateCharm,
        handleChoosePowerPlay,
        handleChooseCharm,
        handlePassCharm,
        handleUpgradeCharm,
        handleAnvilUpgrade,
        handleKeepPowerPlay,
        handleAddTileToSwap,
        handleRemoveTileFromSwap,
        handleExecuteSwap,
        dispatch,
    };

    return <GameScreenView {...viewProps} />;
};
