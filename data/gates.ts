// The 10,000 Gate's passwords (v7.39.0): everyday 6-letter words, so the scramble is fair. Any real
// word using all six letters also opens the gate. The Daily Run picks the same one for everyone.
export const GATE_PASSWORDS = [
  'ARCADE', 'PLANET', 'ROCKET', 'JUNGLE', 'CASTLE', 'DRAGON', 'WIZARD', 'PIRATE', 'GUITAR', 'SPIRIT',
  'LEGEND', 'MAGNET', 'PUZZLE', 'RECORD', 'SUMMER', 'FOREST', 'ISLAND', 'SILVER', 'BUCKET', 'BRIDGE',
  'CANDLE', 'MARBLE', 'TICKET', 'VELVET', 'TROPHY', 'COWBOY', 'HELMET', 'JACKET', 'ORANGE', 'PEPPER',
  'RABBIT', 'SAILOR', 'TEMPLE', 'TURTLE', 'VIOLIN', 'WALRUS', 'BANANA', 'CIRCUS', 'DOCTOR', 'GALAXY',
  // v7.39.3: 40 more, so passwords come round far less often.
  'BASKET', 'BUTTER', 'CAMERA', 'CARPET', 'CHERRY', 'COFFEE', 'COOKIE', 'CRAYON', 'DESERT', 'DINNER',
  'FALCON', 'FLOWER', 'GARDEN', 'HAMMER', 'HOCKEY', 'JIGSAW', 'KITTEN', 'LADDER', 'LIZARD', 'MONKEY',
  'MUFFIN', 'NAPKIN', 'PARROT', 'PENCIL', 'PILLOW', 'POCKET', 'PUPPET', 'RIBBON', 'SADDLE', 'SALMON',
  'SCHOOL', 'SHADOW', 'SPIDER', 'STREAM', 'TENNIS', 'TOMATO', 'TUNNEL', 'VALLEY', 'YELLOW', 'WINDOW',
  // v8.22.0: 241 more (321 in all), so a player goes far longer before one comes back.
  'ANCHOR', 'ANIMAL', 'AUTUMN', 'BADGER', 'BAKERY', 'BALLOT', 'BAMBOO', 'BANDIT', 'BANNER', 'BARBER',
  'BEACON', 'BEAVER', 'BEETLE', 'BISHOP', 'BLAZER', 'BONNET', 'BOTTLE', 'BOUNCE', 'BRANCH',
  'BRUNCH', 'BUBBLE', 'BUCKLE', 'BUDGET', 'BUNDLE', 'BURGER', 'BUTTON', 'CACTUS', 'CANVAS', 'CANYON',
  'CARROT', 'CASINO', 'CAVERN', 'CELERY', 'CEREAL', 'CHALET', 'CHAPEL', 'CHISEL', 'CHOICE',
  'CHORUS', 'CINDER', 'CINEMA', 'CIRCLE', 'CLOSET', 'CLOVER', 'COBWEB', 'COCOON', 'COLLAR', 'COMEDY',
  'COPPER', 'CORNER', 'COSMOS', 'COTTON', 'COUSIN', 'COYOTE', 'CRADLE', 'CRATER', 'CRUISE', 'CUDDLE',
  'DAGGER', 'DECADE', 'DIVING', 'DOLLAR', 'DONKEY', 'DOUBLE', 'DRAWER', 'EMPIRE', 'ENGINE', 'ESCAPE',
  'FABRIC', 'FAMILY', 'FARMER', 'FATHER', 'FERRET', 'FIDDLE', 'FINGER', 'FLIGHT', 'FLUFFY', 'FOSSIL',
  'FREEZE', 'FRIEND', 'FROSTY', 'FUTURE', 'GADGET', 'GALLON', 'GARAGE', 'GARLIC', 'GENIUS', 'GINGER',
  'GLIDER', 'GOALIE', 'GOBLIN', 'GOLFER', 'GOSSIP', 'GRAVEL', 'GROOVE', 'HAIRDO', 'HANDLE', 'HARBOR',
  'HEARTH', 'HELIUM', 'HERMIT', 'HICCUP', 'HOLLOW', 'HUNGRY', 'IGUANA', 'INSECT', 'JACKAL', 'JERSEY',
  'JESTER', 'JIGGLE', 'JOCKEY', 'JOYFUL', 'JUGGLE', 'KERNEL', 'KETTLE', 'KIDNEY', 'KNIGHT', 'LAGOON',
  'LAUNCH', 'LAWYER', 'LETTER', 'LIQUID', 'LOCKER', 'LOCKET', 'MAGPIE', 'MAMMAL', 'MARKET', 'MASCOT',
  'MASTER', 'MEADOW', 'MEDLEY', 'MELODY', 'MEMORY', 'METEOR', 'MIRROR', 'MITTEN', 'MOTHER', 'MUSEUM',
  'NATURE', 'NECTAR', 'NEEDLE', 'NIBBLE', 'NICKEL', 'NOODLE', 'NUGGET', 'OUTFIT', 'OYSTER', 'PADDLE',
  'PALACE', 'PAPAYA', 'PARADE', 'PARCEL', 'PARENT', 'PASTRY', 'PEANUT', 'PEBBLE', 'PICNIC', 'PIGEON',
  'POETRY', 'POLICE', 'POTATO', 'PRINCE', 'PUDDLE', 'PURPLE', 'QUARTZ', 'RACKET', 'RADISH', 'RAISIN',
  'RASCAL', 'RECIPE', 'REMOTE', 'RESCUE', 'RHYTHM', 'RIDDLE', 'ROCKER', 'RODENT', 'RUBBER', 'SAFARI',
  'SANDAL', 'SCREEN', 'SCROLL', 'SEASON', 'SECRET', 'SHOVEL', 'SHOWER', 'SHRIMP', 'SIGNAL', 'SINGER',
  'SISTER', 'SKETCH', 'SLEEPY', 'SLOGAN', 'SMOOTH', 'SOCCER', 'SOCKET', 'SPONGE', 'SPRING', 'SPROUT',
  'SQUARE', 'SQUASH', 'SQUIRT', 'STABLE', 'STAPLE', 'STATUE', 'STICKY', 'STRIPE', 'STUDIO', 'SUBWAY',
  'SUMMIT', 'SUNSET', 'SUPPER', 'SWITCH', 'SYMBOL', 'TABLET', 'TAILOR', 'TALENT', 'TEAPOT', 'THRILL',
  'THRONE', 'TICKLE', 'TIMBER', 'TOFFEE', 'TOGGLE', 'TONGUE', 'TRAVEL', 'TUXEDO', 'TWELVE', 'UPBEAT',
  'VACUUM', 'VISION', 'VOYAGE', 'WALLET', 'WALNUT', 'WANDER', 'WEALTH', 'WEASEL', 'WINNER', 'WOMBAT',
  'WONDER', 'YOGURT', 'ZIPPER',
] as const;

/**
 * A password for this run (v7.39.3). The scored Daily Run gets the day's shared password (same for
 * everyone). Every other run, daily practice included, gets one this player hasn't seen recently:
 * it skips the ones in `recent`, so the whole list comes round before any repeats. (Before, it was
 * a plain random pick, and every daily replay reused the day's password.)
 */
export const gatePassword = (opts: { dailyKey?: string; recent?: readonly string[] } = {}, rand: () => number = Math.random): string => {
  if (opts.dailyKey) {
    let h = 0;
    for (const ch of opts.dailyKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return GATE_PASSWORDS[h % GATE_PASSWORDS.length];
  }
  const recent = new Set(opts.recent ?? []);
  const fresh = GATE_PASSWORDS.filter(w => !recent.has(w));
  const pool = fresh.length ? fresh : GATE_PASSWORDS;
  return pool[Math.floor(rand() * pool.length) % pool.length];
};

/** How many recent passwords a player is spared (the list cycles before one repeats). */
export const RECENT_PASSWORDS = GATE_PASSWORDS.length - 1;

/**
 * Other real words each password's letters can spell (v7.44.3). Any of them opens the gate, so the
 * scramble must never land on one: a run once dealt the tiles already spelling the answer. A test
 * rebuilds this list from the dictionary, so adding a password or a word keeps it honest.
 */
export const GATE_ANAGRAMS: Record<string, readonly string[]> = {
  PLANET: ['PLATEN'], CASTLE: ['CLEATS', 'ECLATS', 'LACETS', 'SCLATE'], PIRATE: ['PRATIE', 'PTERIA'], LEGEND: ['LENGED'],
  PUZZLE: ['PUZZEL'], RECORD: ['CORDER'], FOREST: ['FETORS', 'FORTES', 'FOSTER', 'SOFTER'],
  SILVER: ['ERVILS', 'LIVERS', 'LIVRES', 'RIVELS', 'SLIVER'], BRIDGE: ['BEGIRD'], CANDLE: ['LANCED'],
  MARBLE: ['AMBLER', 'BLAMER', 'LAMBER', 'RAMBLE'], ORANGE: ['ONAGER'], TEMPLE: ['PELMET'], CARPET: ['PREACT'],
  DESERT: ['DETERS', 'RESTED'], DINNER: ['ENDRIN'], FALCON: ['FLACON'], FLOWER: ['FOWLER', 'REFLOW', 'WOLFER'],
  GARDEN: ['DANGER', 'GANDER', 'GRANDE', 'RANGED'], HOCKEY: ['CHOKEY'], LADDER: ['LARDED', 'RADDLE'], PARROT: ['RAPTOR'],
  RIBBON: ['ROBBIN'], SADDLE: ['ADDLES', 'DALEDS'], SALMON: ['MONALS'], SCHOOL: ['CHOLOS'],
  SPIDER: ['PRIDES', 'PRISED', 'REDIPS', 'RISPED', 'SPIRED'],
  STREAM: ['ARMETS', 'MASTER', 'MATERS', 'MATRES', 'RAMETS', 'TAMERS', 'TREMAS'], TENNIS: ['SENNIT', 'SINNET'],
  // v8.22.0
  ANCHOR: ['ARCHON', 'RANCHO'], ANIMAL: ['ALMAIN', 'LAMINA', 'MANILA'], BADGER: ['BARGED', 'GARBED'],
CARROT: ['TROCAR'], CASINO: ['CONIAS'], CAVERN: ['CARVEN', 'CRAVEN'],
  CEREAL: ['ALERCE', 'RELACE'], CHALET: ['THECAL'], CHAPEL: ['PLEACH'],
  CHISEL: ['CHESIL', 'CHIELS', 'CHILES', 'ELCHIS', 'LICHES'], CHOICE: ['ECHOIC'], CINDER: ['CRINED', 'NERDIC'],
  CINEMA: ['ANEMIC', 'ICEMAN'], CIRCLE: ['CLERIC'], CLOSET: ['CLOTES', 'TELCOS'], CLOVER: ['VELCRO'],
  COYOTE: ['OOCYTE'], CRADLE: ['CREDAL', 'RECLAD'], CRATER: ['ARRECT', 'CARTER', 'TRACER'],
  CRUISE: ['CRUSIE', 'CURIES'], DAGGER: ['RAGGED'], DRAWER: ['REDRAW', 'REWARD', 'WARDER', 'WARRED'],
  EMPIRE: ['EPIMER', 'PERMIE', 'PREMIE'], ESCAPE: ['PEACES'], FARMER: ['FRAMER'], FATHER: ['HAFTER', 'TREFAH'],
  FINGER: ['FRINGE'], FRIEND: ['FINDER', 'REDFIN', 'REFIND'], GADGET: ['TAGGED'], GALLON: ['GOLLAN'],
  GLIDER: ['GILDER', 'GIRDLE', 'LIDGER', 'REGILD', 'RIDGEL'], GOBLIN: ['GLOBIN', 'LOBING'], GROOVE: ['OVERGO'],
  HELIUM: ['HUMLIE'], HERMIT: ['MITHER'], INSECT: ['INCEST', 'NICEST', 'SCIENT'], KIDNEY: ['DINKEY'],
  LAUNCH: ['NUCHAL'], LETTER: ['LETTRE'], LOCKER: ['RELOCK'], MASCOT: ['SCAMTO'],
  MASTER: ['ARMETS', 'MATERS', 'MATRES', 'RAMETS', 'STREAM', 'TAMERS', 'TREMAS'], MEDLEY: ['YELMED'],
  MELODY: ['MOYLED'], METEOR: ['EMOTER', 'REMOTE'], MITTEN: ['TITMEN'], NATURE: ['AUNTER'],
  NECTAR: ['CANTER', 'CARNET', 'CENTRA', 'CREANT', 'RECANT', 'TANREC', 'TRANCE'], NICKEL: ['NICKLE'],
  OYSTER: ['ROSETY', 'STOREY', 'TOYERS', 'TYROES'], PARCEL: ['CARPEL', 'CRAPLE', 'PLACER'],
  PARENT: ['ARPENT', 'ENRAPT', 'ENTRAP', 'PANTER', 'TREPAN'], PIGEON: ['EPIGON'], PRINCE: ['PINCER'],
  PURPLE: ['PULPER', 'REPULP'], RACKET: ['RETACK', 'TACKER'], RADISH: ['SHAIRD'],
  RASCAL: ['CRAALS', 'LASCAR', 'SACRAL', 'SCALAR'], RECIPE: ['PIECER', 'PIERCE'], REMOTE: ['EMOTER', 'METEOR'],
  RESCUE: ['CEREUS', 'CERUSE', 'CESURE', 'RECUSE', 'SECURE'], RIDDLE: ['DIRLED', 'DREIDL'],
  ROCKER: ['CORKER', 'RECORK'], SANDAL: ['ALANDS'], SCREEN: ['CENSER', 'CERNES', 'SCERNE', 'SECERN'],
  SEASON: ['NAOSES'], SECRET: ['CERTES', 'ERECTS', 'RESECT', 'SCREET', 'TERCES'], SHOVEL: ['HOVELS'],
  SHOWER: ['HOWRES', 'RESHOW', 'WHORES'], SIGNAL: ['ALGINS', 'ALIGNS', 'LASING', 'LIANGS', 'LIGANS', 'LINGAS'],
  SINGER: ['GREINS', 'NIGERS', 'REIGNS', 'RENIGS', 'RESIGN', 'SERING', 'SIGNER'],
  SISTER: ['REISTS', 'RESIST', 'RESITS', 'STIRES'], SLOGAN: ['ANGLOS', 'LOGANS', 'LONGAS'], SMOOTH: ['SHTOOM'],
  SOCCER: ['ESCROC', 'RECCOS'], SPONGE: ['PENGOS'], SPROUT: ['STROUP', 'STUPOR'], SQUIRT: ['QUIRTS'],
  STABLE: ['ABLEST', 'ABLETS', 'BASTLE', 'BLAEST', 'BLEATS', 'TABLES'],
  STAPLE: ['PALEST', 'PALETS', 'PASTEL', 'PELTAS', 'PETALS', 'PLASTE', 'PLATES', 'PLEATS', 'SEPTAL', 'TEPALS'],
  STATUE: ['ASTUTE'], STRIPE: ['ESPRIT', 'PIERST', 'PIERTS', 'PRIEST', 'RIPEST', 'SITREP', 'SPRITE', 'TRIPES'],
  SUMMIT: ['MUTISM'], SUNSET: ['UNSETS'], SUPPER: ['UPPERS'], TABLET: ['BATLET', 'BATTEL', 'BATTLE'],
  TAILOR: ['RIALTO'], TALENT: ['LATENT', 'LATTEN'], TEAPOT: ['APTOTE'], THRONE: ['HORNET', 'NOTHER'],
  TIMBER: ['BETRIM', 'TIMBRE'], TOGGLE: ['GOGLET'], TRAVEL: ['VARLET'], WANDER: ['DAWNER', 'WARDEN', 'WARNED'],
  WONDER: ['DOWNER'], YOGURT: ['GROUTY'],
};

/** How much a scramble gives away about a target word: letters still in place, and 3-letter runs kept. */
export const giveaway = (arrangement: string, target: string): number => {
  let score = 0;
  for (let i = 0; i < target.length; i++) if (arrangement[i] === target[i]) score += 2;
  for (let i = 0; i + 3 <= target.length; i++) if (arrangement.includes(target.slice(i, i + 3))) score += 3;
  return score;
};

/**
 * Scrambled letters for a password. Never the password or any other word that opens the gate, and
 * as far from them as the letters allow: of many shuffles, the one that leaves the fewest letters
 * in place and the fewest 3-letter runs of an answer is used (BANANA can't avoid every one).
 */
export const scramble = (word: string, rand: () => number = Math.random): string[] => {
  const answers = [word, ...(GATE_ANAGRAMS[word] ?? [])];
  let best: string[] | null = null, bestScore = Infinity;
  for (let tries = 0; tries < 200 && bestScore > 0; tries++) {
    const letters = word.split('');
    for (let i = letters.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]]; }
    const arrangement = letters.join('');
    if (answers.includes(arrangement)) continue;
    // The password itself counts most; the other answers count too.
    const score = answers.reduce((sum, a, i) => sum + giveaway(arrangement, a) * (i === 0 ? 5 : 1), 0);
    if (score < bestScore) { best = letters; bestScore = score; }
  }
  // 200 shuffles of six letters can't all be answers, but never hand back the word itself.
  return best ?? [...word.slice(1), word[0]];
};

/**
 * The 70,000 gate's hidden words (v7.49): everyday 8-letter words from the common list (none a
 * secret word or on the no-suggest list; a test checks). The Big One deals one of these, scrambled,
 * plus a couple of extra tiles.
 */
export const BIG_ONE_WORDS = [
  'BIRTHDAY', 'CHAMPION', 'DINOSAUR', 'ELEPHANT', 'FOOTBALL', 'HOMEWORK', 'KEYBOARD', 'MOUNTAIN', 'NOTEBOOK', 'PAINTING',
  'SANDWICH', 'TREASURE', 'VACATION', 'UMBRELLA', 'AIRPLANE', 'MAGICIAN', 'MONSTERS', 'PRINCESS', 'SUNSHINE', 'PANCAKES',
  'BASEBALL', 'BACKPACK', 'BATHROOM', 'COMPUTER', 'DAUGHTER', 'EXERCISE', 'FAVORITE', 'FIREWORK', 'FLAMINGO', 'GOLDFISH',
  'HOSPITAL', 'INTERNET', 'KANGAROO', 'LEMONADE', 'MARATHON', 'MIDNIGHT', 'NECKLACE', 'PASSPORT', 'PEACEFUL', 'QUESTION',
  'RAINBOWS', 'REINDEER', 'SEASHELL', 'SHOULDER', 'SKELETON', 'SNOWBALL', 'SPARKLER', 'SQUIRREL', 'STARFISH', 'STRENGTH',
  'SUITCASE', 'SUNLIGHT', 'TOMORROW', 'TRIANGLE', 'VAMPIRES', 'WILDLIFE', 'ZUCCHINI', 'ALPHABET', 'ARMCHAIR', 'BLUEBIRD',
  'BOOKCASE', 'CARNIVAL', 'CUPBOARD', 'DUMBBELL', 'FIRESIDE', 'HANDBOOK', 'HEIRLOOM', 'HORRIBLE', 'KITCHENS', 'LOLLIPOP',
  'MERMAIDS', 'MUSHROOM', 'OVERCOAT', 'POSTCARD', 'PUMPKINS', 'RAINDROP', 'SCISSORS', 'SNOWFALL', 'TEASPOON', 'THOUSAND',
  'TORTOISE', 'TRAVELER', 'UNICORNS', 'UNIFORMS', 'WEEKENDS', 'WHISTLES', 'WINDMILL',
] as const;

/** Word Ladder fallbacks (v7.49): if a dealt hand can't reach a rung, one of these is dealt in. */
export const LADDER_FALLBACK: Record<number, readonly string[]> = {
  3: ['CAT', 'SUN', 'TOE'], 4: ['RAIN', 'TONE', 'LATE'], 5: ['PLANT', 'STONE', 'TRAIN'],
  6: ['GARDEN', 'CANDLE', 'ROCKET', 'PLANET'], 7: ['KITCHEN', 'TEACHER', 'MORNING', 'DIAMOND'],
  8: ['ELEPHANT', 'MOUNTAIN', 'SANDWICH', 'TREASURE'],
};
