// v8.18.0 (the owner's ask: the free drawn icons were meant to replace emoji in the game's big pictures). The art
// window of a card shows a game-icons.net drawing (CC BY 3.0, credited in How to Play) where one really fits, and
// keeps the emoji where none does (the owner's call: a loose match loses the joke). Text emoji stay as they are.
// Every name here must be in tools/icons/build-icons.mjs (a test checks).
import type { GameIconName } from './gameIcons';
import type { MiniGameId } from '../types';

/** Arcade games, score gates and the level 7 event, by id. */
export const MINI_GAME_ICONS: Record<MiniGameId, GameIconName> = {
  pong: 'ping-pong-bat', mole: 'mole', claw: 'robot-grab', darts: 'dart', goal: 'soccer-kick', dice: 'rolling-dices',
  bowl: 'bowling-strike', golf: 'golf-flag', password: 'padlock', winners: 'great-pyramid', bonusStage: 'falling-star',
  hoops: 'basketball-basket', ringToss: 'carousel', riff: 'guitar', striker: 'hammer-drop', pitStop: 'race-car',
  coaster: 'mine-wagon', seal: 'juggling-seal', monte: 'card-queen-hearts', lure: 'fishing', dial: 'combination-lock',
  wire: 'unlit-bomb', nest: 'nest-eggs', leap: 'frog', math: 'abacus', wheel: 'tarot-10-wheel-of-fortune',
  ladder: 'ladder', bigOne: 'cut-diamond', village: 'revolver',
};

/** Secrets shown without a tape, cartridge or disc (the "arcade" ones), by id. Missing ids keep their emoji. */
export const SECRET_ICONS: Partial<Record<string, GameIconName>> = {
  theGoat: 'goat', theAnswer: 'brain', announcersFavorite: 'old-microphone', bonusNotFound: 'cancel', poop: 'turd',
  kermitWisdom: 'frog', nerd: 'prank-glasses', flashsFrenzy: 'lightning-trio', lionKingsLegacy: 'lion',
  starshipEnterprise: 'spaceship', popIdolAudition: 'microphone', hogwartsHousePoints: 'wizard-face', flexAppeal: 'biceps',
  winning: 'trophy-cup', highScoreTex: 'joystick', vineYeet: 'acrobatic', laserTag: 'ray-gun', whacAMole: 'mole',
  pinballTilt: 'pinball-flipper', clawMachine: 'robot-grab', dartboard: 'dart', penaltyShootout: 'soccer-kick',
  yahtzee: 'rolling-dices', bowlingAlley: 'bowling-strike', kingpinLane: 'bowling-strike', miniGolf: 'golf-flag',
  freeThrows: 'basketball-basket', stepRightUp: 'carousel', repeatTheRiff: 'guitar', nailedIt: 'hammer-drop',
  kaChow: 'race-car', coasterTycoon: 'mine-wagon', kissFromANose: 'juggling-seal', dealWithIt: 'sunglasses',
  hookedOnAFeeling: 'fishing', theItalianJob: 'combination-lock', macGyverIt: 'unlit-bomb', emptyNest: 'nest-eggs',
  quantumLeap: 'frog', mathletes: 'abacus', spinAndSolve: 'tarot-10-wheel-of-fortune',
};

/** Bosses on their intro card, by name. Missing names keep their emoji. */
export const BOSS_ICONS: Partial<Record<string, GameIconName>> = {
  'Mojo Jojo': 'brain', 'Cobra Commander': 'snake', 'Dr. Wily': 'robot-golem', 'The Noid': 'pizza-slice',
  Ursula: 'octopus', 'Mother Brain': 'brain-tentacle', Skeletor: 'death-skull', Jafar: 'magic-lamp',
  'The Noid & Ursula': 'drama-masks', 'Big Boss': 'ribbon-medal', 'Oogie Boogie': 'pumpkin-lantern',
  Gargamel: 'wizard-face', 'King Hippo': 'boxing-glove', 'Doctor Doom': 'iron-mask', Hades: 'flame', 'Cruella de Vil': 'paw',
  Sephiroth: 'katana', Magneto: 'magnet', 'Ivan Drago': 'weight-lifting-up', 'The Predator': 'alien-skull', Gru: 'banana',
  'Emperor Zurg': 'robot-golem', 'Lord Farquaad': 'castle', 'Two-Face': 'two-coins', 'King Dedede': 'hammer-drop',
};

/**
 * Generic emoji in an event card's art window (notices, results, the run-over card). Item emoji (charms, PowerPlays)
 * aren't here: they keep their own icon until that batch.
 */
export const EMOJI_ICONS: Record<string, GameIconName> = {
  '⏰': 'alarm-clock', '⏱️': 'stopwatch', '⌛': 'hourglass', '⏳': 'hourglass', '☠️': 'skull-crossed-bones', '💀': 'death-skull',
  '💥': 'explosion-rays', '❄️': 'snowflake-1', '🏆': 'trophy-cup', '🪙': 'coins', '💰': 'cash', '✨': 'sparkles',
  '💎': 'cut-diamond', '🔥': 'flame', '🍀': 'clover', '⚡': 'lightning-trio', '🚪': 'dungeon-gate', '👑': 'crown',
  '🎰': 'slot-machine', '🎟️': 'ticket', '💡': 'light-bulb', '🔒': 'padlock', '🔐': 'padlock', '🗝️': 'key', '🔑': 'key',
  '🛡️': 'shield', '🎁': 'present', '🔔': 'ringing-bell', '🐊': 'croc-jaws', '👻': 'ghost', '🐷': 'piggy-bank',
  '🎲': 'rolling-dices', '🃏': 'card-joker', '🦆': 'duck', '🏅': 'ribbon-medal', '🎖️': 'ribbon-medal', '⚔️': 'crossed-swords',
  '💔': 'broken-heart', '📼': 'audio-cassette', '💿': 'compact-disc', '📀': 'compact-disc', '🎬': 'film-projector',
  '📖': 'open-book', '📅': 'calendar', '☀️': 'sun', '🌟': 'falling-star', '🎯': 'dart', '🎸': 'guitar', '💾': 'save',
};

const strip = (s: string) => s.replace(/️/g, '');
const EMOJI_LOOKUP: Record<string, GameIconName> = Object.fromEntries(Object.entries(EMOJI_ICONS).map(([k, v]) => [strip(k), v]));
/** The drawn icon for a generic emoji, if there is one (ignores the variation selector). */
export const iconForEmoji = (emoji?: string): GameIconName | undefined => (emoji ? EMOJI_LOOKUP[strip(emoji.trim())] : undefined);
