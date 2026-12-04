# Word Nerd: a new "play my longest word" charm + clue review

Two parts: (1) the proposed charm, for your review, and (2) the clue audit with suggested rewrites.
Nothing is built yet.

**Your picks (Dec 4):** ♟️ Deep Blue · **3 uses, then it breaks** · in a boss fight, the longest word that
follows the rule · keep the emoji on the power word card. The sections below are updated to match.

---

## Part 1. The charm: ♟️ Deep Blue

### The pitch

A charm that sits in a slot and has a button. Tap it and the game pulls the longest word your hand can
make onto the stage. You still tap SUBMIT, so you can look at it, swap a tile or clear it first.

**Name:** ♟️ **Deep Blue** (IBM's chess computer that beat Kasparov in 1997). It's a machine that finds the
best move for you, which is exactly what this does. Neither the name nor the ♟️ icon is used anywhere yet.

Other names, if you'd prefer one:

| Name | Reference | Note |
|---|---|---|
| ♟️ **Deep Blue** (recommended) | IBM vs. Kasparov | Clear: "a computer finds your best move" |
| 🦉 Hermione's Homework | Harry Potter (Ron copies hers) | Funniest for kids, but Hermione is already in a PowerPlay flavor and a secret clue |
| 📟 Johnny 5: "Need Input!" | Short Circuit | Fun, but 🤖 is taken, and "need input" reads less like "plays a word" |
| 🧞 Phone a Friend | Who Wants to Be a Millionaire | Clear, but 🧞 is taken by a boss and it's more of a hint than a play |

**Proposed text (house style, two short sentences):**

> **♟️ Deep Blue**
> Tap ♟️ PLAY IT and the longest word in your hand jumps onto the stage. You still tap SUBMIT. 3 uses, then it breaks.
>
> *Fine print:* It never picks a secret or power word, and it leaves your wild "?" tiles alone. If your tiles
> can't make a word, it says so and the use isn't spent.
>
> *Flavor:* "Checkmate, Garry." (Deep Blue beat the world chess champion in 1997.)

### Why a charm with a button, and how often

You asked for a charm the player holds until they choose to use it. Charms already do this: Hamm has his
smash bar and Hold That Thought has its HOLD button. The real question is how often it can fire:

| Option | How it works | Feel | Risk |
|---|---|---|---|
| A. Once per level | Recharges at each level-up (about every 18 words) | A get-out-of-a-jam button every level; always worth the slot | Mild. About 1 word in 18 gets the help |
| **B. 3 charges, then it breaks (your pick)** | Like the fragile charms: 💔 after 3 uses | Big moments only | Players hoard the charges and never use them (Mystery Tape PowerPlays were never used 31% of the time) |
| C. Any time, costs 5 sec a use | Same price as lighting a power word | Flexible | Late game, 5 sec is a lot, and early on it's spammable. Fiddly to balance |
| D. A one-use pocket PowerPlay instead | ▶ USE once, then gone | Simple | Not what you asked for (a held charm), and a one-shot "+1 letter" is a weak pick |

### Exact rules (Option B, your pick)

1. **The button.** While it's held, a ♟️ chip sits in the tracker strip above the stage (the same row as
   Hamm's bar and the Sesame Street letter): "♟️ DEEP BLUE · PLAY IT · 3 LEFT". Gear shows "3 USES LEFT" and
   explains it on tap. Offer cards say "3 USES".
   - **Against hoarding** (the risk with charges): after 10 words in a row with no use, the chip gives one gentle
     bounce, like the pocket dock's "DON'T FORGET ME!" nudge.
2. **What it picks.** Every everyday word your tiles can spell (`dictionaryService.playableWords`, the same
   list behind "YOUR TILES CAN MAKE 7 LETTERS"):
   - longest first;
   - on a tie, the one that scores the most right now (the same BASE number the stage shows, so x2 tiles,
     gems and the Skill Shot tile count);
   - never a secret bonus word, a power word or a `no-suggest` word (it can't farm secrets, and it never
     offers a word we've chosen not to suggest);
   - never uses a wild "?" tile (Static, the Joker's wild tile); those stay yours to spend.
3. **How it plays.** It sends any tiles already on the stage back to the hand, then flies the word's tiles up
   one by one (the normal place sound, about 60 ms apart) using the game's own speller (`assignTilesToWord`),
   so combo tiles like ING work. SUBMIT glows. You can still tap a tile to send it back, or CLEAR.
4. **When it's spent.** A use is spent when the tiles land on the stage, not on submit. (Otherwise
   you could tap it, read the word, clear it and tap again.) If the tiles can't make a 3+ letter word, it says
   "♟️ No word in these tiles. Try STUCK?" and the use is **not** spent. Uses aren't limited per level: all 3 can
   go in a row.
   - **After the 3rd use** it breaks like a worn-out fragile charm: a "♟️ DEEP BLUE SHUT DOWN" card (RESULT tone,
     "Game over for the machine."). It's logged, the slot frees up at once, and it's never offered again that run
     (`shatteredCharms`).
   - An invalid word or a strike does **not** break it (it isn't fragile), and it can't be traded in at the Video
     Store after a use. In that hand a STUCK? call is right,
   for +10 sec.
5. **Clock.** It doesn't pause the clock. It's instant anyway.
6. **Boss fights.** It picks the longest word that **follows the boss rule** when one exists, otherwise the
   longest word, and the chip says "♟️ NO WORD FITS THE BOSS: LONGEST INSTEAD". This makes it feel smart and
   costs nothing new; the rule checks already exist (`missReason`).
7. **Golden Round, Board Game Night, Final Jeopardy.** Works in a Golden Round (it's just a word). With Board
   Game Night it plays the longest word (it doesn't chase the gold square). **Not** in Last Words / Final
   Jeopardy (the run is over, and that card has no stage) or inside gamble and arcade cards.
8. **Bird Box (blind tiles).** Allowed. It's the one way to play a smart word blind, which is a fun combo.
9. **Daily Challenge.** Allowed; everyone can be offered it the same way.
10. **Not upgradable** (it pays no points of its own) and not in a charm set. It isn't fragile, but it does wear
    out after 3 uses. Uses left are saved with the run (`gameState.deepBlueUses`).
11. **Stats.** A `charm_use` extra (`deepBlue: { level, length, boss }`) so we can see how often it's used
    and how long the words are. Needs a rules line in `docs/LEADERBOARD.md`.

### The numbers

From 4,000 random 8-tile hands against the everyday word list (no-suggest words removed):

| Longest word in the hand | Share of hands |
|---|---|
| 3 letters | 3.5% |
| 4 | 16.9% |
| 5 | 33.9% |
| 6 | 32.1% |
| 7 | 11.8% |
| 8 | 1.0% |
| none (only 2-letter or no words) | 0.9% |

- **Average longest word: 5.3 letters.** A casual player's words are about 51% 3-letter (from the Shorts
  genre stats), so a typical word is 3-4 letters.
- **One use, compared with a casual 4-letter word:** a 5-letter word is the x1.5 length bonus instead of
  x1.25 and +5 sec instead of +3; a 6-letter word is x2 and +7 sec. Late-game charm points also get the
  long-word boost (+25% on 5 letters, +50% on 6, +100% on 7).
- **Gem Tiles:** 45% of hands have a 6+ letter word, so about half the uses also give the next hand a x3-x5
  gem tile. This is the hidden bonus.
- **Over its 3 uses:** about +6-12 sec, three bigger words and about 1.4 gem tiles, then the slot is free again. It's a helpful slot, roughly a Rubik's Cube
  (+60 on 5+ letters every word) for a casual player, and close to nothing for a strong player, who already
  finds their longest word. That's the right shape: it helps the players who need it.

It's best saved for a bad hand: a level-3+ hand where you only see 3-letter words (which earn no time from level
3) usually still holds a 5-letter word. If it feels too weak, the levers are 4-5 uses, or "+25 a letter on the
word it plays".

### What gets built (when you say go)

- `data/charms.ts`: the charm (id `deepBlue`), description, fine print and flavor from config.
- `config/gameplay.ts`: `DEEP_BLUE` (uses 3, minimum length 3, nudge after 10 words).
- `services/autoWord.ts`: a pure picker (words, hand, boss rule, excluded words, wild tiles → the word and
  its tiles), with tests for ties, combo tiles, wild tiles, secrets and power words excluded, and the boss rule.
- `GameScreen.tsx`: an `AUTO_WORD` action (send the stage back, place the tiles, take a use, break on the 3rd), saved
  with the run so a quit can't reset the use.
- `PowerPlayTrackers.tsx` and Gear: the chip and row; How to Play gets a line.
- Version 8.21.0 (a feature), browser-checked at 390x844 and 360x640.

---

## Part 2. Clue review

**What players see before they find a word:**
- The Collection shows only the clue (`hint`).
- For power words, the "⚡ POWER WORD IN THIS HAND!" card also shows the icon, the prize, "N LETTERS ·
  STARTS WITH X" and the power word's **effect text** (`powerWordInfo().does`).
- The arcade game intros only open after the word is found, so their rules can name the game.

I checked all 127 word clues automatically for the word or its stem, and read all 15 power word clues
and all 24 arcade word clues by hand for rules (1) and (2).

### The big find: the power word card prints the answer

The heads-up card appears while the word is still **unplayed in your hand**, and 8 of the 15 effect texts
contain the word itself, right next to "N LETTERS · STARTS WITH X":

| Word | What the card says now | Proposed |
|---|---|---|
| REWIND | "**Rewind** the tape: your clock goes back to last level's slower speed..." | "Be kind to your clock: it goes back to last level's slower speed until the next level..." |
| CAKE | "The **cake** is real this time: you pick a new charm right now." | "GLaDOS kept her promise this time: you pick a new charm right now." |
| ANVIL | "Minecraft's **anvil**: pick one of your charms to upgrade for free..." | "Minecraft's enchanting trick: pick one of your charms to upgrade for free..." |
| GOLDEN | "Licence to spell: your next hand is a **Golden** Round, and your **Golden** streak keeps counting..." (prize: "**GOLDEN** ROUND") | "Licence to spell: your next hand is a ★ round that scores double, and your ★ streak keeps counting..." (prize: "★ ROUND NEXT") |
| SHINY | "**Shiny**! Your next hand gets a x3 gem tile..." | "Mal would approve: your next hand gets a x3 gem tile..." |
| RINGS | "Like Sonic's **rings**: your next strike doesn't count..." | "Sonic's golden loot: your next strike doesn't count, so one mistake is free." |
| SPICE | "**Spice** up your life: your next word scores triple (x3)." | "Girl power: your next word scores triple (x3)." |
| SLOT | "Danny Ocean's **slot** machine: spin for bonus time..." | "Danny Ocean's one-armed bandit: pull it for bonus time..." |

Plus one hint leak on the same card: the **icon** (🎂 + "4 LETTERS · STARTS WITH C" is CAKE; 💍 + 5 / R is
RINGS). **You chose to keep the icon:** it's a designed hint, like the first letter.

The fix: rewrite those 8 effect lines (they're also shown after the find, on the reveal card and in the
catalog, so one set of text works everywhere), plus a test that fails if any power word's clue, effect text
or prize ever contains its word again.

### Power word clues (`hint`)

| Word | Clue now | Problem | Proposed |
|---|---|---|---|
| SWORD | "It's dangerous to go alone. Take this… pointy **word**." | "pointy word" is the answer minus the S (letter math) | "The old man in the cave hands Link one so he won't go alone. Knights wear it on the hip." |
| GOLDEN | "Pierce Brosnan's first Bond and the N64 shooter everyone played. It's also what Wonka's tickets were." | The main clue is a title that's the answer + EYE (the "title that ends in the word" pattern) | "Charlie found Wonka's last ticket in a candy bar, and it was this color. Silence is this, they say." |
| CAKE | "GLaDOS promised it. Spoiler: it was a lie." | OK (no word), but it's the only clue with no everyday meaning | "GLaDOS promised one after the tests. Spoiler: lie. Birthdays need one, with candles." |
| REWIND, ANVIL, DECK, SHINY, JOKER, RINGS, SPICE, SLOT, SNOW, HEAL, SLOW, TWIN | Fine: no word, a clear reference, and an everyday second meaning | Keep |

### Arcade game clues (`hint`)

None contain their word. Several have lost the reference (they're plain dictionary clues), and one is a
title fill-in:

| Word | Clue now | Problem | Proposed |
|---|---|---|---|
| NEST | "...and it's empty when the kids move out." | Fill-in of the show title **Empty Nest** | "The Golden Girls spin-off about a Miami doctor whose kids moved out. Robins build one in spring." |
| DART | "Pointy, feathered, thrown at a corkboard in every pub. Aim for the middle." | No pop culture | "Ted Lasso throws three at the pub to win the bet. Barbecue sauce. Feathered and pointy." |
| GOAL | "What the soccer announcer screams for ten straight seconds." | Generic | "Andrés Cantor screams it for ten straight seconds. It's also what you set on New Year's Day." |
| DICE | "Little cubes with pips. Shake them in a cup and hope for doubles." | Reference (Yahtzee) missing | "Yahtzee needs five of them in a cup. Fuzzy ones hang from every '80s rearview mirror." |
| BOWL | "Where the cereal goes, and what you do to ten pins on league night." | Reference (The Big Lebowski) missing | "The Dude does it on league night with Walter and Donny. Your cereal goes in one." |
| TEE | "The little peg every golf hole starts on. Fore!" | Reference missing | "Happy Gilmore takes a running start at the little peg his ball sits on. Fore!" |
| NET | "Swish! The string skirt on a hoop, or a fisherman's catch-all." | Reference missing | "NBA Jam's 'he's on fire!' shots swish through it. Fishermen cast one too." |
| LANE | "Stay in yours on the highway, or roll a ball down one at the alley." | Reference missing (left loose in v7.97.1) | "Kingpin's Roy Munson rolls down one at the alley. On the highway, stay in yours." |
| RING | "What a phone does, and what you toss onto a bottle at the fair." | Reference missing (left loose in v7.97.1) | "Frodo carries the One to Mount Doom. At the fair, you toss one onto a bottle." |
| NOTE | "Written on a staff, or stuck on the fridge." | Reference missing (left loose in v7.97.1) | "Every colored gem scrolling down Guitar Hero's fretboard is one. Post-its hold one too." |
| NAIL | "Hit it on the head and you're exactly right. You've got ten on your fingers." | Reference missing | "Bob the Builder hammers them all day. Hit one on the head and you're exactly right." |
| TIRE | "Gets worn out going around in circles; a race car needs four fresh ones." | Reference missing | "Guido swaps all four of Lightning McQueen's in a blink. It's also what a long day makes you do." |
| RIDE | "Uber sells you one; a roller coaster gives you one." | Weak reference | "Every coaster you build in RollerCoaster Tycoon is one, and guests puke on the big ones. Uber sells them too." |
| DIAL | "Spin it on an old phone, a car radio or a vault door." | Reference missing | "Every heist-movie safecracker presses an ear to the vault and spins it. Old phones had one too." |
| WIRE | "Snip the right one and everyone lives. It's also how money gets sent fast." | Reference missing | "MacGyver always knows which one to snip. It's also how money gets sent fast." |
| MOLE, GAME, CLAW, SEAL, DEAL, LURE, LEAP, MATH, SPIN | Fine | | Keep |

### Other clues (outside the power and arcade words)

The automatic check over all 127 word clues found one more:

| Word | Clue now | Problem | Proposed |
|---|---|---|---|
| FAST | "The Scarlet Speedster's whole deal. Also what you do before break**fast**." | "breakfast" contains the word, and the joke is the word itself | "The Scarlet Speedster's whole deal. Also what you do on Yom Kippur or before a blood test." |

(RED's "UB40 poured it twice" was a false match on "poured"; it's fine.) I didn't hand-check the other 88
regular clues for pop-culture flavor. They passed the v7.97.1 audit, and I can do that pass too.

**Winner's Circle** (the 20,000 gate) uses dictionary definitions on purpose: 502 clues, and a test already
checks none contains its answer. They aren't pop culture, and rewriting 502 isn't practical. I suggest
leaving them as they are.

### Shipping the clue fixes

One patch (8.20.2): the 8 card texts, 3 power word clues, 15 arcade clues and FAST. Then a new test,
`clueLeak.test.ts`, which fails if any word clue, power word effect text or prize contains its word or stem.
I'll add the rule to the add-game-content skill so new content is checked too.
