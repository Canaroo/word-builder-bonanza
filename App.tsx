
import TableBackdrop from './components/TableBackdrop';
import React, { useState, useCallback, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import StartScreen from './services/screens/StartScreen';
import ErrorBoundary from './components/ErrorBoundary';

// The start screen loads first; the rest are fetched on demand.
const loadGameScreen = () => import('./services/screens/GameScreen');
const GameScreen = lazy(() => loadGameScreen().then(m => ({ default: m.GameScreen })));
const GameOverScreen = lazy(() => import('./services/screens/GameOverScreen'));
const HowToPlayScreen = lazy(() => import('./services/screens/HowToPlayScreen'));
const QuickTour = lazy(() => import('./components/QuickTour'));
const VibezScreen = lazy(() => import('./services/screens/VibezScreen'));
const CollectionScreen = lazy(() => import('./services/screens/CollectionScreen'));
const BadgeCaseScreen = lazy(() => import('./services/screens/BadgeCaseScreen'));
const ProfileScreen = lazy(() => import('./services/screens/ProfileScreen'));

// Bonus Vault: every bonus with a validity check and reveal previews. Unlinked; open /?bonuses.
const BonusCatalog = lazy(() => import('./components/BonusCatalog'));
const urlParams = new URLSearchParams(location.search);
const showBonusCatalog = urlParams.has('bonuses') || urlParams.has('gallery');
// Stats: anonymous usage totals (bosses, missions, runs). Unlinked; open /?stats.
const StatsPage = lazy(() => import('./components/StatsPage'));
const showStats = urlParams.has('stats');
// The hidden pages are desktop tools: they get the full window instead of the phone-sized game frame.
const showToolPage = showStats || showBonusCatalog;

const ScreenFallback = () => (
  <div className="flex-grow flex items-center justify-center">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-400"></div>
  </div>
);
import { GameState, FinalGameState, Pack, PowerWordData } from './types';
import {leaderboardService} from './services/leaderboardService';
import { recordRunForHeadStart } from './services/headStart';
import { recordBossResult } from './services/grudges';
import { postBones, worthLeaving } from './services/bones';
import { sendStat, runEndExtras } from './services/stats';
import { qualifiesForTop50 } from './services/autoPost';
import { levelFor } from './services/rules';
import { switchToPlayer, currentPlayer } from './services/players';
import type { TabId } from './components/BottomTabs';
import type { StartOpen } from './services/screens/StartScreen';
import { todaysRun, markScoredRunStarted, recordScoredRun, dailyCredits, type DailyRun } from './services/daily';
import type { DailyResult } from './services/screens/GameOverScreen';
import { recordCareerRun } from './services/career';
import { settleRun, type BlingWin } from './services/flair';
import { ensureFlairMigrated } from './services/lockerData';
import { cachedWinsFor } from './services/dailyChamps';
import { soundService } from './services/soundService';
import { musicService } from './services/musicService';
import { buyTrack, selectTrack } from './services/music';
import { trackById } from './data/music';
import { powerWordService } from './services/powerWordService';
import { logService } from './services/logService';
import { PACKS_LIST } from './data/packs';
import { SECRET_BONUSES } from './data/secretBonuses';
import { storage, STORAGE_KEYS } from './services/storage';
import { showToast } from './services/toast';
import { recordRunScore, getPersonalBest } from './services/personalBest';
import { getCollection, recordFound } from './services/collection';
import { pickNextHint, RunRecap } from './services/runRecap';
import { recordRunFinished, buyCosmetic, equipCosmetic, buyFreeze, publicFlair, type StreakUpdate } from './services/progression';
import { cosmeticById, type CosmeticKind } from './data/cosmetics';
import { applyUpdate, isUpdateReady, onUpdateReady, takeUpdatedNote } from './services/appUpdate';
import { markTourSeen, markTourFinished } from './services/tour';

export enum Screen {
  Start,
  Game,
  GameOver,
  HowToPlay,
  Vibez,
  Collection,
  BadgeCase,
  Profile,
  Tour,
}

const App: React.FC = () => {
  const [screen, setScreen] = useState<Screen>(Screen.Start);
  // App updates (v7.63.0, services/appUpdate.ts): a downloaded new version switches in on the start
  // screen only (never mid-run), then a toast confirms it.
  const [updateReady, setUpdateReady] = useState(isUpdateReady);
  const [updatedFrom] = useState(takeUpdatedNote);
  const [showUpdated, setShowUpdated] = useState(() => !!updatedFrom && updatedFrom !== __APP_VERSION__);
  useEffect(() => onUpdateReady(() => setUpdateReady(true)), []);
  useEffect(() => { if (updateReady && screen === Screen.Start) applyUpdate(__APP_VERSION__); }, [updateReady, screen]);
  useEffect(() => {
    if (!showUpdated) return;
    const t = setTimeout(() => setShowUpdated(false), 4000);
    return () => clearTimeout(t);
  }, [showUpdated]);
  const [lastRunRecap, setLastRunRecap] = useState<RunRecap | null>(null);
  // When the current run (or resumed run) started, to tell which secrets it found first.
  const runStartedAt = useRef(Date.now());
  const [playerName, setPlayerName] = useState<string>(() => storage.getString(STORAGE_KEYS.playerName) || '');
  const [lastGameResult, setLastGameResult] = useState<FinalGameState | null>(null);
  const [lastRunIsNewBest, setLastRunIsNewBest] = useState(false);
  const [autoPost, setAutoPost] = useState<{ status: 'checking' | 'posted' | 'none'; rank?: number }>({ status: 'none' });
  // Streak change from the run that just ended (shown on the game-over screen).
  const [lastStreakUpdate, setLastStreakUpdate] = useState<StreakUpdate | null>(null);
  // Bumped whenever badges, titles or freezes change, so screens re-read the profile.
  const [profileVersion, setProfileVersion] = useState(0);
  const [isResuming, setIsResuming] = useState(false);
  // The Daily Run being played (or just finished), and how the finished one went.
  const [dailyRun, setDailyRun] = useState<DailyRun | null>(null);
  const [lastDaily, setLastDaily] = useState<DailyResult | null>(null);
  const [lastReveal, setLastReveal] = useState<{ flair: string[]; bling: BlingWin[] } | null>(null);
  const [isTimeLow, setIsTimeLow] = useState(false);
  const [isGoldenRound, setIsGoldenRound] = useState(false);
  const [isBossRound, setIsBossRound] = useState(false);
  const [autoShowLeaderboard, setAutoShowLeaderboard] = useState(false);
  
  // New state for packs and currency
  const [lexCoins, setLexCoins] = useState<number>(() => parseInt(storage.getString(STORAGE_KEYS.lexCoins) || '0', 10) || 0);
  const [unlockedPackIds, setUnlockedPackIds] = useState<string[]>(() => {
    const saved = storage.getJSON<unknown>(STORAGE_KEYS.unlockedPacks, null);
    // Free themes (cost 0, not streak rewards) are always owned; v7.101.1 added the free Arcade theme next to Game Night.
    const free = PACKS_LIST.filter(p => p.cost === 0 && !p.streakDay).map(p => p.id);
    if (Array.isArray(saved)) {
      return [...new Set([...free, ...(saved as string[])])];
    }
    return free;
  });
  const [selectedPackId, setSelectedPackId] = useState<string>(() => storage.getString(STORAGE_KEYS.selectedPack) || 'default');
  
  // New state for ranking modals
  const [rankingModalData, setRankingModalData] = useState<{ rank: number; name: string; score: number } | null>(null);

  // New state for Power Word
  const [powerWordData, setPowerWordData] = useState<PowerWordData | null>(null);
  const [canSpin, setCanSpin] = useState<boolean>(true);


  useEffect(() => {
    // Fetch the game screen in the background so New Game starts instantly.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    idle(() => { loadGameScreen(); });
  }, []);

  useEffect(() => {
    // Check the Power Word on load, and again whenever the app comes back to the foreground or a
    // minute passes, so the 8 AM reset shows up even if the app was left open overnight.
    const refresh = () => {
      const canUserSpin = powerWordService.canSpin();
      // Once the reset has passed, hide yesterday's word.
      setPowerWordData(canUserSpin ? null : powerWordService.getPowerWordData());
      setCanSpin(canUserSpin);
    };
    refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    storage.setString(STORAGE_KEYS.lexCoins, String(lexCoins));
  }, [lexCoins]);

  useEffect(() => {
    storage.setJSON(STORAGE_KEYS.unlockedPacks, unlockedPackIds);
  }, [unlockedPackIds]);

  useEffect(() => {
    storage.setString(STORAGE_KEYS.selectedPack, selectedPackId);
  }, [selectedPackId]);

  const selectedPack = useMemo(() => {
    return PACKS_LIST.find(p => p.id === selectedPackId) || PACKS_LIST[0];
  }, [selectedPackId]);


  useEffect(() => {
    if (screen !== Screen.Game) {
      setIsTimeLow(false);
      setIsGoldenRound(false);
      setIsBossRound(false);
    }
  }, [screen]);

  useEffect(() => {
    if (playerName.trim()) {
        storage.setString(STORAGE_KEYS.playerName, playerName.trim());
    }
  }, [playerName]);

  // Chrome shows its "To exit full screen, drag from the top" banner every time a page asks for
  // full screen, and pages can't turn it off. So only ask when the game isn't already full screen,
  // and never when it's installed to the home screen (that version opens full screen by itself).
  const enterFullscreen = () => {
    const doc = document as any;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
    const installed = window.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as any).standalone;
    if (installed) return;
    const elem = document.documentElement as any;
    if (elem.requestFullscreen) {
      elem.requestFullscreen().catch((err: Error) => {
        console.log(`Fullscreen request failed: ${err.message}`);
      });
    } else if (elem.mozRequestFullScreen) { // Firefox
      elem.mozRequestFullScreen();
    } else if (elem.webkitRequestFullscreen) { // Chrome, Safari, Opera
      elem.webkitRequestFullscreen();
    } else if (elem.msRequestFullscreen) { // IE/Edge
      elem.msRequestFullscreen();
    }
  };
  
  const handleScoreUpdate = useCallback((oldScore: number, newScore: number) => {
    const oldMilestone = Math.floor(oldScore / 5000);
    const newMilestone = Math.floor(newScore / 5000);
    if (newMilestone > oldMilestone) {
        const coinsEarned = newMilestone - oldMilestone;
        setLexCoins(c => c + coinsEarned);
        showToast(`🪙 +${coinsEarned} ${coinsEarned === 1 ? 'Credit' : 'Credits'}!`);
        soundService.playMilestone();
    }
  }, []);

  const handleLexCoinChange = useCallback((amount: number, label?: string) => {
    setLexCoins(c => c + amount);
     if (amount > 0) {
        showToast(label ?? `🪙 +${amount} ${amount === 1 ? 'Credit' : 'Credits'}!`, label ? 3200 : 2000);
        soundService.playMilestone();
    }
  }, []);

  // Shop: badges, titles and streak freezes. The service checks ownership and price.
  const handleBuyCosmetic = useCallback((id: string) => {
    const cost = buyCosmetic(id, lexCoins);
    if (!cost) return;
    setLexCoins(c => c - cost);
    setProfileVersion(v => v + 1);
    showToast(`${cosmeticById(id)?.icon ?? '🏷️'} ${cosmeticById(id)?.name} unlocked and equipped!`);
    soundService.playMilestone();
  }, [lexCoins]);

  const handleEquipCosmetic = useCallback((kind: CosmeticKind, id: string | null) => {
    equipCosmetic(kind, id);
    setProfileVersion(v => v + 1);
    soundService.playUIClick();
  }, []);

  const handleBuyFreeze = useCallback(() => {
    const cost = buyFreeze(lexCoins);
    if (!cost) return;
    setLexCoins(c => c - cost);
    setProfileVersion(v => v + 1);
    showToast('🧊 Streak Freeze ready. A missed day won\'t break your streak.');
    soundService.playMilestone();
  }, [lexCoins]);

  const handleUnlockPack = useCallback((packId: string, cost: number) => {
    if (lexCoins >= cost && !unlockedPackIds.includes(packId)) {
      setLexCoins(c => c - cost);
      setUnlockedPackIds(ids => [...ids, packId]);
      showToast('Pack Unlocked!');
      soundService.playMilestone();
    }
  }, [lexCoins, unlockedPackIds]);

  const handleSelectPack = useCallback((packId: string) => {
    if (unlockedPackIds.includes(packId)) {
      setSelectedPackId(packId);
    }
  }, [unlockedPackIds]);

  const handlePlay = useCallback((name: string) => {
    runStartedAt.current = Date.now();
    switchToPlayer(name);
    setProfileVersion(v => v + 1);
    storage.remove(STORAGE_KEYS.savedGame);
    setIsResuming(false);
    setDailyRun(null);
    setPlayerName(name);
    setScreen(Screen.Game);
    setRankingModalData(null); // Clear any leftover ranking data
    enterFullscreen();
  }, []);

  /** Today's Daily Run: resumes an unfinished one, else starts it (practice if today's try is used). */
  const handlePlayDaily = useCallback((name: string) => {
    runStartedAt.current = Date.now();
    switchToPlayer(name);
    setProfileVersion(v => v + 1);
    const run = todaysRun();
    const saved = storage.getJSON<any>(STORAGE_KEYS.savedDailyGame, null);
    const savedDaily = saved?.gameScreenState?.gameState?.daily;
    const resume = savedDaily?.key === run.key && saved?.playerName === name;
    if (!resume) {
      storage.remove(STORAGE_KEYS.savedDailyGame);
      // v8.9.1: starting doesn't use today's try; the run's first word does (GameScreen, markScoredRunPlayed).
      if (!run.practice) markScoredRunStarted(run.key);
    }
    setDailyRun(resume ? { key: savedDaily.key, number: savedDaily.number, seed: savedDaily.seed, practice: savedDaily.practice } : run);
    setIsResuming(resume);
    setPlayerName(name);
    setScreen(Screen.Game);
    setRankingModalData(null);
    enterFullscreen();
  }, []);

  const handleResumeGame = useCallback((name: string) => {
    runStartedAt.current = Date.now();
    switchToPlayer(name);
    setProfileVersion(v => v + 1);
    setIsResuming(true);
    setDailyRun(null);
    setPlayerName(name);
    setScreen(Screen.Game);
    setRankingModalData(null); // Clear any leftover ranking data
    enterFullscreen();
  }, []);

  const handleSaveGame = useCallback((gameScreenState: any) => {
    const saveData = {
        playerName: playerName,
        savedAt: Date.now(), // v8.10.0: the start screen offers the newer of a saved regular run and a saved Daily first
        gameScreenState: gameScreenState,
    };
    storage.setJSON(gameScreenState?.gameState?.daily ? STORAGE_KEYS.savedDailyGame : STORAGE_KEYS.savedGame, saveData);
    setScreen(Screen.Start);
    musicService.pause();
  }, [playerName]);

  /** Leaves a run without saving it: End run (v7.67.5), or a copy that another window took the save from. */
  const handleLeaveRun = useCallback(() => {
    setScreen(Screen.Start);
    musicService.pause();
  }, []);


  const handleGameOver = useCallback((gameState: GameState) => {
    const daily = gameState.daily ?? null;
    // Clear the save only if it holds this run (v7.67.5): an old copy of the game in another window
    // must not wipe a newer run's save when its own run ends.
    const slot = daily ? STORAGE_KEYS.savedDailyGame : STORAGE_KEYS.savedGame;
    const savedRun = storage.getJSON<any>(slot, null)?.gameScreenState?.gameState;
    if (!savedRun || savedRun.runSeed === gameState.runSeed) storage.remove(slot);
    const validWords = gameState.log.filter(e => e.type === 'word' && e.status === 'valid').length;
    sendStat({ type: 'run_end', score: gameState.score, words: validWords, level: levelFor(validWords), bosses: gameState.bossesBeaten ?? 0, charms: (gameState.activeCharms ?? []).map(c => c.id).join(','), ...(daily ? { daily: true } : {}) }, {
      cause: gameState.endReason === 'strikes' ? 'strikes' : 'clock',
      secs: Math.round((gameState.playMs ?? 0) / 1000),
      tWords: gameState.timeLedger?.words ?? 0, tItems: gameState.timeLedger?.powerUps ?? 0, tShuffles: gameState.timeLedger?.shuffles ?? 0,
      upgrades: (gameState.charmUpgrades ?? []).length,
      ...runEndExtras(gameState as any),
    });
    // v7.110.0: flair this run proved (plus anything waiting) and the Boss Bling it won, for the locker reveal.
    // Settled before anything posts, so the posted locker includes it.
    ensureFlairMigrated();
    setLastReveal({ flair: settleRun(gameState, cachedWinsFor(currentPlayer().name)), bling: gameState.blingWon ?? [] });
    // A scored Daily Run posts to the day's board, then pays Credits (more for a top-10 finish).
    if (daily) {
      const run: DailyRun = { key: daily.key, number: daily.number, seed: daily.seed, practice: daily.practice };
      const result: DailyResult = { run, score: gameState.score, level: levelFor(validWords), bosses: gameState.bossesBeaten ?? 0, rank: 0, credits: 0, posting: !daily.practice };
      setLastDaily(result);
      if (!daily.practice) {
        recordScoredRun(run.key, { score: result.score, level: result.level, bosses: result.bosses, rank: 0 });
        leaderboardService.submitDailyScore(run.key, currentPlayer().name, result.score, publicFlair()).then(rank => {
          const credits = dailyCredits(rank);
          recordScoredRun(run.key, { score: result.score, level: result.level, bosses: result.bosses, rank });
          handleLexCoinChange(credits, `📅 Daily #${run.number}${rank ? `: #${rank} today` : ''} · 🪙 +${credits}`);
          setLastDaily(d => (d && d.run.key === run.key ? { ...d, rank, credits, posting: false } : d));
        });
      }
    } else {
      setLastDaily(null);
    }
    // Bones: leave this run's final hand and charms for another player to find. (The finder's
    // card makes sure the hand can spell a word, swapping tiles if it can't.)
    const fallen = [...gameState.log].reverse().find(e => e.type === 'game_over') as { finalHand?: string[] } | undefined;
    const bones = { name: currentPlayer().name, level: levelFor(validWords), hand: (fallen?.finalHand ?? []).map(l => String(l).toUpperCase()), charms: (gameState.activeCharms ?? []).map(c => c.id), score: gameState.score };
    if (worthLeaving(bones)) postBones(bones);
    // Grudge Match: a boss still on the board when the run ended got away.
    if (gameState.boss?.id) recordBossResult(gameState.boss.id, 'escaped');
    // Head Start: an early ending adds seconds to this player's next starting clock.
    const headStart = recordRunForHeadStart(levelFor(validWords));
    if (headStart > 0) showToast(`🛠️ Head Start: +${headStart}s on your next run`, 3500);
    recordCareerRun({ score: gameState.score, level: levelFor(validWords), bestWord: gameState.highestScoringWord, longestWord: gameState.longestWord });
    const finalState: FinalGameState = {
      score: gameState.score,
      log: gameState.log,
      longestWord: gameState.longestWord,
      foundEasterEggs: gameState.foundEasterEggs,
      activeCharms: gameState.activeCharms,
      unlockedWordBonusIds: gameState.unlockedWordBonusIds,
      activeBuffs: gameState.activeBuffs,
      highestScoringWord: gameState.highestScoringWord,
      longestStreak: gameState.longestStreak,
      timeLedger: gameState.timeLedger,
    };
    
    // Auto-save the log on game over
    logService.autoSaveLog(finalState);

    // Daily streak: a finished run banks today. New milestones pay credits and unlock rewards.
    const streak = recordRunFinished();
    const milestoneCredits = streak.milestones.reduce((sum, m) => sum + m.credits, 0);
    if (milestoneCredits) setLexCoins(c => c + milestoneCredits);
    const themeRewards = streak.milestones.map(m => m.themeId).filter((id): id is string => !!id);
    if (themeRewards.length) setUnlockedPackIds(ids => [...new Set([...ids, ...themeRewards])]);
    setLastStreakUpdate(streak);
    setProfileVersion(v => v + 1);
    const previousBest = getPersonalBest();
    const isNewBest = recordRunScore(finalState.score);
    setLastRunIsNewBest(isNewBest);
    // v7.100.2 (the owner's picks): a run that would make the Top 50, or is a new personal best, posts itself under the
    // player's own name; a scored Daily run cross-posts the same way with its 📅. Practice runs never post.
    const scoredDaily = !!daily && !daily.practice;
    if (daily?.practice || finalState.score <= 0) setAutoPost({ status: 'none' });
    else {
      setAutoPost({ status: 'checking' });
      leaderboardService.getLeaderboard()
        .then(async ({ entries, source }) => {
          if (source !== 'online' || !qualifiesForTop50(finalState.score, isNewBest, entries)) { setAutoPost({ status: 'none' }); return; }
          const { rank, source: posted } = await leaderboardService.submitScore(currentPlayer().name, finalState.score, { ...publicFlair(), ...(scoredDaily ? { daily: true } : {}) });
          if (posted !== 'online') { setAutoPost({ status: 'none' }); return; }
          setAutoPost({ status: 'posted', rank });
          showToast(rank > 0 && rank <= 50 ? `🏆 Posted to the Top 50: #${rank}!` : '🏆 New best posted!', 3000);
        })
        .catch(() => setAutoPost({ status: 'none' }));
    }

    // Secrets are saved to the collection as they're found; this catches any that weren't.
    finalState.foundEasterEggs.forEach(egg => { if (!getCollection()[egg.id]) recordFound(egg.id); });
    const collection = getCollection();
    const ids = new Set(Object.keys(collection));
    setLastRunRecap({
      newSecretIds: finalState.foundEasterEggs.map(e => e.id).filter(id => (collection[id]?.firstFoundAt ?? 0) >= runStartedAt.current),
      collection: { found: ids.size, total: SECRET_BONUSES.length },
      previousBest,
      nextHint: pickNextHint(ids),
    });
    
    setLastGameResult(finalState);
    setScreen(Screen.GameOver);
    musicService.stop();
  }, [handleLexCoinChange]);

  const handlePlayAgain = useCallback(() => {
    runStartedAt.current = Date.now();
    setIsResuming(false);
    // After a Daily Run, Play Again practices the same day's deal (a new day means a regular run).
    const today = lastDaily ? todaysRun() : null;
    if (today && today.key === lastDaily!.run.key) storage.remove(STORAGE_KEYS.savedDailyGame);
    setDailyRun(today && today.key === lastDaily!.run.key ? { ...today, practice: true } : null);
    setLastGameResult(null);
    setScreen(Screen.Game);
    musicService.play();
  }, [lastDaily]);
  
  const handleSubmitScore = useCallback(async (_typed?: string) => {
    // v7.100.2 (the owner's call): scores always post under the player who played (their ID card's name).
    const name = currentPlayer().name || playerName || 'Player';
    if (lastGameResult) {
      const score = lastGameResult.score;
      // A scored Daily Run is marked 📅 on the Top 50 (practice runs can't be submitted).
      const { rank } = await leaderboardService.submitScore(name, score, { ...publicFlair(), ...(lastDaily && !lastDaily.run.practice ? { daily: true } : {}) });
      setPlayerName(name);

      if (rank > 0 && rank <= 10) {
        setRankingModalData({ rank, name, score });
        setAutoShowLeaderboard(false);
      } else {
        setRankingModalData(null);
        setAutoShowLeaderboard(true);
        showToast("Score saved!");
      }
    }
    setLastGameResult(null);
    setScreen(Screen.Start);
    musicService.stop();
  }, [lastGameResult, lastDaily]);

  const handleGoToMenu = useCallback(() => {
    setLastGameResult(null);
    setScreen(Screen.Start);
    setRankingModalData(null); // Clear ranking data on menu navigation
    musicService.stop();
  }, []);

  // After a crash: back to the menu with music stopped and no half-finished modals.
  const handleRecoverFromCrash = useCallback(() => {
    setIsGoldenRound(false);
    setIsBossRound(false);
    setIsTimeLow(false);
    setLastGameResult(null);
    setRankingModalData(null);
    setScreen(Screen.Start);
    musicService.stop();
  }, []);

  // The 1-minute tour (v7.78.0): from the start screen's pill, or offered on a new player's first Play.
  const [tour, setTour] = useState<{ name: string; fromPlay: boolean } | null>(null);
  const handleShowTour = useCallback((name: string, fromPlay: boolean) => {
    soundService.initialize();
    markTourSeen(name);
    setTour({ name, fromPlay });
    setScreen(Screen.Tour);
  }, []);
  const tourSaved = screen === Screen.Tour && !tour?.fromPlay ? storage.getJSON<{ playerName?: string } | null>(STORAGE_KEYS.savedGame, null) : null;
  const handleTourPlay = useCallback(() => {
    const name = tour?.name.trim() ?? '';
    if (tourSaved?.playerName) { handleResumeGame(tourSaved.playerName); return; }
    if (!name) { handleGoToMenu(); return; }
    musicService.play();
    handlePlay(name);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour, tourSaved?.playerName]);

  const handleShowHowToPlay = useCallback(() => {
    soundService.initialize();
    soundService.playUIClick();
    setScreen(Screen.HowToPlay);
  }, []);
  
  const handleShowCollection = useCallback(() => {
    soundService.initialize();
    soundService.playUIClick();
    setScreen(Screen.Collection);
  }, []);

  const handleShowProfile = useCallback(() => {
    soundService.initialize();
    soundService.playUIClick();
    setScreen(Screen.Profile);
  }, []);

  const handleShowBadgeCase = useCallback(() => {
    soundService.initialize();
    soundService.playUIClick();
    setScreen(Screen.BadgeCase);
  }, []);

  // The shop can open on a tab (v7.53.0: the music banner and the sound panel open 🎵 Music).
  const [shopTab, setShopTab] = useState<string | undefined>(undefined);
  const handleShowVibez = useCallback((tab?: string) => {
    soundService.initialize();
    soundService.playUIClick();
    setShopTab(typeof tab === 'string' ? tab : undefined);
    setScreen(Screen.Vibez);
  }, []);
  const handleBuyTrack = useCallback((id: string) => {
    const cost = buyTrack(id, lexCoins);
    if (!cost) return;
    setLexCoins(c => c - cost);
    musicService.setTrack(id);
    setProfileVersion(v => v + 1);
    showToast(`${trackById(id)?.icon ?? '🎵'} ${trackById(id)?.name} is yours, and it's playing in your next run!`);
    soundService.playMilestone();
  }, [lexCoins]);
  const handleSelectTrack = useCallback((id: string) => {
    if (!selectTrack(id)) return;
    musicService.setTrack(id);
    setProfileVersion(v => v + 1);
    soundService.playUIClick();
  }, []);

  // Bottom tabs (v7.31): the same five destinations from every menu screen. Top 50 and the
  // home-screen pop-ups (switch player, streak, Event Logs, Missed Words) open on the start screen.
  const [startOpen, setStartOpen] = useState<StartOpen | null>(null);
  const goHomeAnd = useCallback((what: StartOpen | null) => {
    setStartOpen(what);
    setLastGameResult(null);
    setScreen(Screen.Start);
  }, []);
  const handleTab = useCallback((tab: TabId) => {
    if (tab === 'play') goHomeAnd(null);
    else if (tab === 'top50') { setAutoShowLeaderboard(true); goHomeAnd(null); }
    else if (tab === 'collect') handleShowCollection();
    else if (tab === 'shop') handleShowVibez();
    else handleShowProfile();
  }, [goHomeAnd, handleShowCollection, handleShowVibez, handleShowProfile]);

  const handleSpin = useCallback(() => {
    if (!canSpin) return;
    const newData = powerWordService.spin();
    if (newData) {
      setPowerWordData(newData);
      setCanSpin(false);
      soundService.playMilestone();
      showToast(`Your Power Word is ${newData.powerWord.toUpperCase()}!`);
    }
  }, [canSpin]);


  const renderScreen = () => {
    switch (screen) {
      case Screen.Start:
        return <StartScreen 
          onPlay={handlePlay} 
          onPlayDaily={handlePlayDaily}
          onShowTour={handleShowTour}
          onResumeGame={handleResumeGame} 
          onShowHowToPlay={handleShowHowToPlay} 
          onShowVibez={handleShowVibez} 
          onShowCollection={handleShowCollection}
          onShowBadgeCase={handleShowBadgeCase}
          onShowProfile={handleShowProfile}
          onTab={handleTab}
          openOnMount={startOpen}
          onOpened={() => setStartOpen(null)}
          lexCoins={lexCoins} 
          autoShowLeaderboard={autoShowLeaderboard}
          setAutoShowLeaderboard={setAutoShowLeaderboard}
          rankingModalData={rankingModalData}
          setRankingModalData={setRankingModalData}
          powerWordData={powerWordData}
          canSpin={canSpin}
          onSpin={handleSpin}
          profileVersion={profileVersion}
          onBuyFreeze={handleBuyFreeze}
          onAwardCredits={handleLexCoinChange}
          />;
      case Screen.Game:
        return <GameScreen 
            playerName={playerName} 
            onGameOver={handleGameOver} 
            onSaveGame={handleSaveGame}
            onLeaveRun={handleLeaveRun}
            isResuming={isResuming}
            onTimeLow={setIsTimeLow}
            onGoldenRoundChange={setIsGoldenRound}
            onBossRoundChange={setIsBossRound}
            onScoreUpdate={handleScoreUpdate}
            onLexCoinChange={handleLexCoinChange}
            tileClass={selectedPack.tileClass}
            powerWord={powerWordData?.powerWord}
            daily={dailyRun}
            lexCoins={lexCoins}
            />;
      case Screen.GameOver:
        return lastGameResult && (
          <GameOverScreen
            playerName={currentPlayer().name || playerName}
            gameState={lastGameResult} 
            isNewBest={lastRunIsNewBest}
            personalBest={getPersonalBest()}
            recap={lastRunRecap}
            streak={lastStreakUpdate}
            onPlayAgain={handlePlayAgain}
            onSubmitScore={handleSubmitScore}
            onGoToMenu={handleGoToMenu}
            daily={lastDaily}
            autoPost={autoPost}
            reveal={lastReveal}
          />
        );
      case Screen.HowToPlay:
        return <HowToPlayScreen onBack={handleGoToMenu} />;
      case Screen.Tour:
        return <QuickTour tileClass={selectedPack.tileClass} hasSavedRun={!!tourSaved?.playerName} onPlay={handleTourPlay} onFullGuide={handleShowHowToPlay} onMenu={handleGoToMenu} onFinished={() => { if (tour?.name.trim()) markTourFinished(tour.name); }} />;
      case Screen.Collection:
        return <CollectionScreen onBack={handleGoToMenu} onTab={handleTab} onShowBadgeCase={handleShowBadgeCase} lexCoins={lexCoins} />;
      case Screen.BadgeCase:
        return <BadgeCaseScreen onBack={handleGoToMenu} onTab={handleTab} onShowCollection={handleShowCollection} lexCoins={lexCoins} />;
      case Screen.Profile:
        return <ProfileScreen onBack={handleGoToMenu} onTab={handleTab} onEditBling={handleShowVibez} onShowHowToPlay={handleShowHowToPlay} onOpenOnHome={goHomeAnd} lexCoins={lexCoins} />;
      case Screen.Vibez:
        return <VibezScreen 
          onBack={handleGoToMenu} 
          onTab={handleTab}
          lexCoins={lexCoins}
          unlockedPackIds={unlockedPackIds}
          selectedPackId={selectedPackId}
          onUnlockPack={handleUnlockPack}
          onSelectPack={handleSelectPack}
          profileVersion={profileVersion}
          onBuyCosmetic={handleBuyCosmetic}
          onEquipCosmetic={handleEquipCosmetic}
          onBuyFreeze={handleBuyFreeze}
          initialTab={shopTab}
          onBuyTrack={handleBuyTrack}
          onSelectTrack={handleSelectTrack}
          />;
      default:
        return <StartScreen onPlay={handlePlay} onPlayDaily={handlePlayDaily} onResumeGame={handleResumeGame} onShowHowToPlay={handleShowHowToPlay} onShowTour={handleShowTour} onShowVibez={handleShowVibez} onShowCollection={handleShowCollection} onShowBadgeCase={handleShowBadgeCase} onShowProfile={handleShowProfile} onTab={handleTab} openOnMount={startOpen} onOpened={() => setStartOpen(null)} lexCoins={lexCoins} autoShowLeaderboard={autoShowLeaderboard} setAutoShowLeaderboard={setAutoShowLeaderboard} rankingModalData={rankingModalData} setRankingModalData={setRankingModalData} powerWordData={powerWordData} canSpin={canSpin} onSpin={handleSpin} profileVersion={profileVersion} onBuyFreeze={handleBuyFreeze} onAwardCredits={handleLexCoinChange}/>;
    }
  };

  if (showToolPage) {
    return (
      <main id="main-container" className="w-full min-h-dvh bg-crt-950 text-slate-100">
        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-8 py-6">
          <Suspense fallback={<ScreenFallback />}>{showStats ? <StatsPage /> : <BonusCatalog />}</Suspense>
        </div>
      </main>
    );
  }

  return (
    <main id="main-container" className={`safe-area w-screen h-[var(--app-h,100dvh)] flex items-center justify-center transition-all duration-500 ${selectedPack.themeClass}`}>
      <div data-app-frame className={`relative z-10 w-full max-w-xl h-full sm:max-h-[800px] bg-crt-900 sm:rounded-2xl shadow-2xl flex flex-col overflow-y-auto overscroll-contain transition-all duration-300 ${selectedPack.frameClass} ${isTimeLow ? 'low-time-flash' : ''} ${isGoldenRound ? 'golden-round-active' : ''}`}>
        {selectedPack.id === 'rustic-workbench' && (
          <>
            <div className="corner-bolt top-left"></div>
            <div className="corner-bolt top-right"></div>
            <div className="corner-bolt bottom-left"></div>
            <div className="corner-bolt bottom-right"></div>
          </>
        )}
        {/* v7.90.0: arcade-cabinet side art behind the start and menu screens (the board keeps its theme). */}
        {screen !== Screen.Game && <TableBackdrop />}
        <ErrorBoundary key={screen} onRecover={handleRecoverFromCrash}>
          {/* v8.17.0: each screen fades and rises in (0.24 s, no fill, so nothing stays transformed afterwards). */}
          <div className="screen-enter flex-1 min-h-0 flex flex-col" data-testid="screen-enter" data-screen={String(screen)}>
            <Suspense fallback={<ScreenFallback />}>{renderScreen()}</Suspense>
          </div>
        </ErrorBoundary>
        {showUpdated && (
          <div className="absolute top-3 inset-x-0 z-[80] flex justify-center pointer-events-none" role="status" aria-live="polite">
            <div className="message-pop rounded-full bg-crt-950/95 ring-1 ring-neon-green px-4 py-1.5 osd-text text-lg leading-none text-neon-green shadow-glow-cyan">
              ✨ UPDATED TO VER {__APP_VERSION__}
            </div>
          </div>
        )}
        {selectedPack.id === 'arcade' && <div className="crt-overlay" aria-hidden="true" />}
        {/* Unmissable gold frame while a Golden Round runs (any theme). */}
        {isGoldenRound && screen === Screen.Game && <div className="golden-frame" aria-hidden="true" />}
        {isBossRound && !isGoldenRound && screen === Screen.Game && <div className="boss-frame" aria-hidden="true" />}
      </div>
    </main>
  );
};

export default App;
