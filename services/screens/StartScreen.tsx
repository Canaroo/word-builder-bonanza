
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import SoundMenu from '../../components/SoundMenu';
import { SHOP_NEWS } from '../../config/progression';
import { soundService } from '../soundService';
import { musicService } from '../musicService';
import Leaderboard from '../../components/Leaderboard';
import ChampsArchive from '../../components/ChampsArchive';
import { leaderboardService, LeaderboardSource } from '../leaderboardService';
import { LeaderboardEntry, FinalGameState, MissedWord, PowerWordData } from '../../types';
import { logService } from '../logService';
import { missedWordsService } from '../missedWordsService';
import { powerWordService } from '../powerWordService';
import EventLogDisplay from '../../components/EventLogDisplay';
import RankingModal from '../../components/RankingModal';
import EndRunCard from '../../components/EndRunCard';
import ArcadeButton from '../../components/ArcadeButton';
import { collectionProgress } from '../collection';
import { BOSSES } from '../../data/bosses';
import { listPlayers, switchToPlayer, currentPlayer, sameName, playerKey } from '../players';
import { storage, STORAGE_KEYS } from '../storage';
import { todaysRun, dailyRecord, dailyShareText, scoredRunUsed } from '../daily';
import { DAILY_RUN, DAILY_RESET_HOUR } from '../../config/progression';
import { showToast } from '../toast';
import MissionsPanel from '../../components/MissionsPanel';
import LogoRack from '../../components/LogoRack';
import { CHARM_SLOTS, COLLECTOR } from '../../config/gameplay';
import BottomTabs, { type TabId } from '../../components/BottomTabs';
import ScreenShell from '../../components/ScreenShell';
import { getTodaysMissions } from '../missions';
import { levelFor } from '../rules';
import StreakPanel from '../../components/StreakPanel';
import { BadgeIcon, TitleText, ChampCount } from '../../components/PlayerPlate';
import { useDailyChamps, unseenWins, winsSeen, markWinsSeen, dailyLabel } from '../dailyChamps';
import { DAILY_CHAMP } from '../../config/progression';
import { getCareer } from '../career';
import { tourSeenBy, markTourSeen, tourFinishedBy } from '../tour';
import { getProfile, currentStreak, playedToday, powerWordBonusFor } from '../progression';


/** Pop-ups another screen can ask the start screen to open (the Me page's switch player, streak, logs...). */
export type StartOpen = 'switcher' | 'streak' | 'logs' | 'missed';

interface StartScreenProps {
  /** Bottom tabs: where each tab goes (App decides). */
  onTab: (tab: TabId) => void;
  /** A pop-up to open as soon as the screen shows, then onOpened clears it. */
  openOnMount?: StartOpen | null;
  onOpened?: () => void;
  onPlay: (name: string) => void;
  /** Today's Daily Run (v7.30): starts, resumes or practices it. */
  onPlayDaily: (name: string) => void;
  onResumeGame: (name: string) => void;
  onShowHowToPlay: () => void;
  /** The 1-minute tour (v7.78.0); fromPlay when it was offered on a new player's first Play. */
  onShowTour: (name: string, fromPlay: boolean) => void;
  onShowVibez: (tab?: string) => void;
  onShowCollection: () => void;
  onShowBadgeCase: () => void;
  onShowProfile: () => void;
  lexCoins: number;
  autoShowLeaderboard: boolean;
  setAutoShowLeaderboard: (show: boolean) => void;
  rankingModalData: { rank: number; name: string; score: number } | null;
  setRankingModalData: (data: { rank: number; name: string; score: number } | null) => void;
  powerWordData: PowerWordData | null;
  canSpin: boolean;
  onSpin: () => void;
  /** Changes whenever badges, titles or freezes change, so the profile is re-read. */
  profileVersion?: number;
  onBuyFreeze: () => void;
  /** v7.99.0: pays a Daily Champ win (App adds the Credits and shows the toast). */
  onAwardCredits?: (amount: number, label?: string) => void;
}

/** v7.101.0: the three pouches under Play, what a run builds (numbers from config). */
const POUCHES = [
  { icon: '🍀', label: 'Charms', sub: `${CHARM_SLOTS} slots`, pips: CHARM_SLOTS },
  { icon: '⚡', label: 'PowerPlays', sub: '1 pocket', pips: 1 },
  { icon: '💿', label: 'Rare Tiles', sub: `up to ${COLLECTOR.max}`, pips: COLLECTOR.max },
];

const StartScreen: React.FC<StartScreenProps> = ({ 
  onPlay, 
  onPlayDaily,
  onTab,
  openOnMount = null,
  onOpened,
  onResumeGame, 
  onShowHowToPlay, 
  onShowTour,
  onShowVibez, 
  onShowCollection,
  onShowBadgeCase,
  onShowProfile,
  lexCoins, 
  autoShowLeaderboard, 
  setAutoShowLeaderboard,
  rankingModalData,
  setRankingModalData,
  powerWordData,
  canSpin,
  onSpin,
  profileVersion = 0,
  onBuyFreeze,
  onAwardCredits,
}) => {
  // Bumped when a different local player takes over, so their own profile and saves are read.
  const [playerVersion, setPlayerVersion] = useState(0);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const profile = useMemo(() => getProfile(), [profileVersion, playerVersion]);
  // Today's Daily Run for the current player: whether it's been played, and any unfinished save.
  const today = useMemo(() => todaysRun(), [profileVersion, playerVersion]);
  // v7.99.0 (the owner's design): 🏆 Daily Champ. Wins come from the Daily boards; a win this player hasn't seen yet
  // opens a card that pays DAILY_CHAMP.credits once per win.
  const champs = useDailyChamps();
  const [champCard, setChampCard] = useState<{ days: string[]; armed: boolean } | null>(null);
  useEffect(() => {
    const who = (storage.getString(STORAGE_KEYS.playerName) || '').trim();
    if (!champs.ready || !who || champCard) return;
    const days = unseenWins(champs.champs, who, winsSeen());
    if (days.length) {
      setChampCard({ days, armed: false });
      soundService.playMilestone();
      setTimeout(() => setChampCard(c => (c ? { ...c, armed: true } : c)), 900);
    }
  }, [champs.ready, champs.champs, playerVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const collectChamp = () => {
    if (!champCard?.armed) return;
    const pay = DAILY_CHAMP.credits * champCard.days.length;
    markWinsSeen(champCard.days);
    onAwardCredits?.(pay, `🏆 Daily Champ: +${pay} Credits!`);
    setChampCard(null);
  };
  const todayRecord = useMemo(() => dailyRecord(today.key), [today]);
  const dailySave = useMemo(() => {
    const saved = storage.getJSON<any>(STORAGE_KEYS.savedDailyGame, null);
    return saved?.gameScreenState?.gameState?.daily?.key === today.key ? saved as { playerName: string; savedAt?: number; gameScreenState?: any } : null;
  }, [today]);
  const streak = currentStreak(profile);
  const bankedToday = playedToday(profile);
  const [showStreak, setShowStreak] = useState(false);
  const [name, setName] = useState(() => storage.getString(STORAGE_KEYS.playerName) || '');
  const [isMuted, setIsMuted] = useState(soundService.getMuteState());
  const collection = useMemo(() => collectionProgress(), [playerVersion]);
  const players = useMemo(() => listPlayers(), [playerVersion, showSwitcher]);
  const isNewName = !!name.trim() && !players.some(p => sameName(p.name, name));
  const choosePlayer = (playerName: string) => {
    switchToPlayer(playerName);
    setName(playerName);
    setPlayerVersion(v => v + 1);
  };
  // Typing a name that's already on this device switches to that player right away.
  const handleNameChange = (value: string) => {
    setName(value);
    if (players.some(p => sameName(p.name, value)) && !sameName(currentPlayer().name, value)) {
      switchToPlayer(value);
      setPlayerVersion(v => v + 1);
    }
  };
  const [savedGame, setSavedGame] = useState<{ playerName: string; gameScreenState?: any } | null>(null);
  // The name field only shows for a new player (first launch, or "New Player" from the switcher);
  // after that the top bar's player chip shows who's playing.
  const showNameEntry = !name.trim() || isNewName;
  // A saved regular run makes the main button CONTINUE, with a hint of where the run is.
  const continueRun = useMemo(() => {
    if (!savedGame?.gameScreenState?.gameState) return null;
    const gs = savedGame.gameScreenState.gameState;
    const words = (gs.log ?? []).filter((e: any) => e.type === 'word' && e.status === 'valid').length;
    return { label: `${savedGame.playerName} · LV ${levelFor(words)} · ${(gs.score ?? 0).toLocaleString()} PTS` };
  }, [savedGame]);
  // v8.10.0 (the owner: players saved a Daily, came back, tapped the big button and thought the run was lost): an
  // unfinished Daily gets the big CONTINUE button too. With a regular run also saved, the newer save gets the big
  // button and the other a smaller one under it.
  const dailyRunLabel = useMemo(() => {
    const gs = dailySave?.gameScreenState?.gameState;
    if (!gs) return '';
    const words = (gs.log ?? []).filter((e: any) => e.type === 'word' && e.status === 'valid').length;
    return `LV ${levelFor(words)} · ${(gs.score ?? 0).toLocaleString()} PTS`;
  }, [dailySave]);
  
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
  const [leaderboardSource, setLeaderboardSource] = useState<LeaderboardSource>('local');
  const [leaderboardOfflineReason, setLeaderboardOfflineReason] = useState<string | undefined>();
  // The Top 50 has two boards: all-time, and today's Daily Run.
  const [leaderboardTab, setLeaderboardTab] = useState<'all' | 'recent' | 'daily' | 'champs'>('all');

  const [showEventLogsModal, setShowEventLogsModal] = useState(false);
  const [eventLogs, setEventLogs] = useState<FinalGameState[]>([]);
  const [selectedRun, setSelectedRun] = useState<FinalGameState | null>(null);

  const [showMissedWordsModal, setShowMissedWordsModal] = useState(false);
  const [missedWords, setMissedWords] = useState<MissedWord[]>([]);
  
  const [showPowerWordInfo, setShowPowerWordInfo] = useState(false);
  // The missions row's expanded panel.
  const [showMissions, setShowMissions] = useState(false);
  const missionSummary = useMemo(() => {
    const { missions } = getTodaysMissions();
    return { done: missions.filter(m => m.done).length, total: missions.length };
  }, [playerVersion, profileVersion]);

  useEffect(() => {
    if (rankingModalData) {
        soundService.initialize();
        const mainContainer = document.getElementById('main-container');
        switch (true) {
            case rankingModalData.rank === 1:
                soundService.playNESFanfare();
                if (mainContainer) {
                  mainContainer.classList.add('screen-shake');
                  setTimeout(() => mainContainer.classList.remove('screen-shake'), 500);
                }
                break;
            case rankingModalData.rank <= 5:
                soundService.playHeroicChord();
                break;
            case rankingModalData.rank <= 10:
                soundService.playBroadwayRiff();
                break;
        }
    }
  }, [rankingModalData]);

  useEffect(() => {
    if (autoShowLeaderboard) {
      handleShowLeaderboard();
      setAutoShowLeaderboard(false); // Reset the trigger
    }
  }, [autoShowLeaderboard, setAutoShowLeaderboard]);

  useEffect(() => {
    // Check for a saved game when component mounts
    const gameData = storage.getJSON<any>(STORAGE_KEYS.savedGame, null);
    if (gameData && gameData.playerName && gameData.gameScreenState) {
        setSavedGame(gameData);
        // Pre-fill name from saved game if no general player name is set
        if (!name) {
          setName(gameData.playerName);
        }
    }
  }, [name]);
  
  const fetchLeaderboard = useCallback(async (retry = false) => {
    if (leaderboardTab === 'champs') return; // 🏆 CHAMPS reads the Daily archive (useDailyChamps)
    setIsLoadingLeaderboard(true);
    const { entries, source, offlineReason } = leaderboardTab === 'daily'
      ? await leaderboardService.getDailyLeaderboard(today.key, { retry })
      : leaderboardTab === 'recent'
        ? await leaderboardService.getRecentLeaderboard({ retry })
        : await leaderboardService.getLeaderboard({ retry });
    setLeaderboardData(entries);
    setLeaderboardSource(source);
    setLeaderboardOfflineReason(offlineReason);
    setIsLoadingLeaderboard(false);
  }, [leaderboardTab, today.key]);

  useEffect(() => {
    if (showLeaderboardModal) fetchLeaderboard();
  }, [showLeaderboardModal, fetchLeaderboard]);

  useEffect(() => {
    if (showEventLogsModal) {
      setEventLogs(logService.getSavedLogs());
    }
  }, [showEventLogsModal]);

  useEffect(() => {
    if (showMissedWordsModal) {
      setMissedWords(missedWordsService.getMissedWords());
    }
  }, [showMissedWordsModal]);


  // Starting over erases a saved run, so ask first when there is one.
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const handlePlayClick = () => {
    if (name.trim() && savedGame && !confirmNewGame) {
      soundService.playUIClick();
      setConfirmNewGame(true);
      return;
    }
    setConfirmNewGame(false);
    if (!name.trim()) return;
    // A brand-new player (a new name, or one with no finished runs) is offered the tour once.
    if (!tourSeenBy(name) && (isNewName || getCareer().runs === 0)) {
      soundService.initialize();
      soundService.playUIClick();
      setShowTourOffer(true);
      return;
    }
    playAfterTourCheck();
  };
  const [showTourOffer, setShowTourOffer] = useState(false);
  // v7.78.1: once this player has finished the tour, the pill under the logo shrinks to a ❓ in the top bar.
  const tourDone = !!name.trim() && !showNameEntry && tourFinishedBy(name);
  const answerTourOffer = (take: boolean) => {
    setShowTourOffer(false);
    markTourSeen(name);
    if (take) { onShowTour(name.trim(), true); return; }
    playAfterTourCheck();
  };
  const playAfterTourCheck = () => {
    // One Play button (v7.48): the first Play of the day, while the Daily Challenge is still open,
    // asks which game to start. Picking either answers it for the day; the chip in the Today strip
    // stays as the way back in.
    if (dailyState === 'new' && storage.getString(playerKey(STORAGE_KEYS.dailyChooserDay)) !== today.key) {
      soundService.initialize();
      soundService.playUIClick();
      setShowChooser(true);
      return;
    }
    startRegular();
  };
  const startRegular = () => {
    soundService.initialize(); // Initialize AudioContext on user gesture
    musicService.play();
    soundService.playUIClick();
    onPlay(name.trim());
  };
  const [showChooser, setShowChooser] = useState(false);
  const answerChooser = (choice: 'daily' | 'regular') => {
    storage.setString(playerKey(STORAGE_KEYS.dailyChooserDay), today.key);
    setShowChooser(false);
    if (choice === 'regular') { startRegular(); return; }
    // The chooser already explained the challenge, so it starts straight away.
    soundService.initialize(); musicService.play(); soundService.playUIClick();
    onPlayDaily(name.trim());
  };
  
  const handleShowLeaderboard = () => {
    soundService.initialize();
    soundService.playUIClick();
    setShowLeaderboardModal(true);
  };

  const handleMuteToggle = () => {
    soundService.initialize();
    const newMuteState = soundService.toggleMute();
    setIsMuted(newMuteState);
  };
  // The 🔊 button opens the sound panel (v7.53.0): mute and the music track.
  const [showSound, setShowSound] = useState(false);
  // "New in the shop" banner (v7.53.0): shown until it's tapped, closed, or the shop is visited.
  const [shopNews, setShopNews] = useState(() => storage.getString(STORAGE_KEYS.shopNewsSeen) !== SHOP_NEWS.id);
  const closeShopNews = () => { storage.setString(STORAGE_KEYS.shopNewsSeen, SHOP_NEWS.id); setShopNews(false); };

  // End the saved run (v7.67.5): two confirmations, then it's gone (nothing recorded).
  const [endingSaved, setEndingSaved] = useState(false);
  const endSavedRun = () => {
    storage.remove(STORAGE_KEYS.savedGame);
    // Mark the slot ended, so a copy of that run still open in another window can't write it back.
    storage.setString(STORAGE_KEYS.savedGameOwner, `ended-${Date.now()}`);
    setSavedGame(null);
    setEndingSaved(false);
    showToast('🗑️ Run ended. Ready for a fresh one!');
  };

  const handleResumeClick = () => {
    if (savedGame) {
        soundService.initialize();
        musicService.play();
        soundService.playUIClick();
        onResumeGame(savedGame.playerName);
    }
  };
  
  // Before the scored Daily Run starts, a pop-up explains it (one shared deal, one scored try,
  // where the score shows up). Backing out costs nothing: the try is only used once it starts.
  const [showDailyIntro, setShowDailyIntro] = useState(false);
  const tryUsed = useMemo(() => scoredRunUsed(today.key), [today]);
  const startsScoredDaily = !tryUsed && !(dailySave && dailySave.playerName === name.trim());
  // What the Today's Run card shows: not played, an unfinished run to resume, done (with its score),
  // or a try that was started and never finished (replays are practice).
  const dailyState: 'new' | 'resume' | 'done' | 'started' =
    dailySave && dailySave.playerName === name.trim() && todayRecord?.score === undefined ? 'resume'
      : todayRecord?.score !== undefined ? 'done'
      : tryUsed ? 'started'
      : 'new';
  const dailyResumable = dailyState === 'resume';
  const dailyFirst = dailyResumable && (!continueRun || (dailySave?.savedAt ?? 0) >= ((savedGame as any)?.savedAt ?? 0));
  const handleDailyClick = () => {
    if (!name.trim()) return;
    if (startsScoredDaily && !showDailyIntro) {
      soundService.initialize();
      soundService.playUIClick();
      setShowDailyIntro(true);
      return;
    }
    setShowDailyIntro(false);
    soundService.initialize();
    musicService.play();
    soundService.playUIClick();
    onPlayDaily(name.trim());
  };

  const handleShareDaily = async () => {
    if (todayRecord?.score === undefined) return;
    const text = dailyShareText(today, { score: todayRecord.score, level: todayRecord.level ?? 1, bosses: todayRecord.bosses, rank: todayRecord.rank });
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      showToast('Copied! Paste it anywhere.');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') showToast("Couldn't share from this browser.");
    }
  };

  // Panels opened from the Me page go back there; ones opened here go back home.
  const [fromMe, setFromMe] = useState(false);
  // Another screen asked for one of these pop-ups (the Me page links here).
  useEffect(() => {
    if (!openOnMount) return;
    setFromMe(openOnMount !== 'switcher');
    if (openOnMount === 'switcher') setShowSwitcher(true);
    else if (openOnMount === 'streak') setShowStreak(true);
    else if (openOnMount === 'logs') setShowEventLogsModal(true);
    else if (openOnMount === 'missed') setShowMissedWordsModal(true);
    onOpened?.();
  }, [openOnMount, onOpened]);

  const handleDeleteRun = (timestamp: string) => {
      if (window.confirm("Are you sure you want to delete this event log? This cannot be undone.")) {
        logService.deleteLog(timestamp);
        setEventLogs(logService.getSavedLogs()); // Refresh list
        soundService.playClear();
      }
  }
  
  const handleTogglePin = (timestamp: string) => {
    logService.togglePinLog(timestamp);
    setEventLogs(logService.getSavedLogs());
    soundService.playUIClick();
  };

  const handleViewRun = (run: FinalGameState) => {
      if (!run.isViewed) {
          logService.markLogAsViewed(run.saveTimestamp!);
          // Update the state immediately for UI responsiveness
          setEventLogs(prevLogs => prevLogs.map(log => 
              log.saveTimestamp === run.saveTimestamp ? { ...log, isViewed: true } : log
          ));
      }
      setSelectedRun(run);
      soundService.playUIClick();
  }

  const handleShowPowerWordInfo = () => {
    soundService.playUIClick();
    setShowPowerWordInfo(true);
  };
  const handleClosePowerWordInfo = () => {
    soundService.playUIClick();
    setShowPowerWordInfo(false);
  };

  const formatDate = (isoString?: string | number) => {
    if (!isoString) return 'Unknown Date';
    return new Date(isoString).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short"
    });
  };

  // Full-screen panels (v7.32.1) share the menu-screen frame instead of floating pop-ups.
  const panel: 'top50' | 'logs' | 'missed' | 'streak' | null =
    showLeaderboardModal ? 'top50' : showEventLogsModal ? 'logs' : showMissedWordsModal ? 'missed' : showStreak ? 'streak' : null;
  const closePanels = () => {
    setShowLeaderboardModal(false);
    setShowEventLogsModal(false);
    setShowMissedWordsModal(false);
    setShowStreak(false);
    setSelectedRun(null);
  };
  const panelBack = () => {
    if (panel === 'logs' && selectedRun) { setSelectedRun(null); return; }
    closePanels();
    if (fromMe) { setFromMe(false); onTab('me'); }
  };
  const panelTab = (tab: TabId) => {
    if (tab === 'top50') { closePanels(); setFromMe(false); setShowLeaderboardModal(true); return; }
    closePanels();
    setFromMe(false);
    if (tab !== 'play') onTab(tab);
  };

  const renderPanel = () => {
    if (panel === 'top50') return (
      <ScreenShell title="TOP 50" tone="pink" onBack={panelBack} credits={lexCoins} tab="top50" onTab={panelTab} subheader={
        <div className="grid grid-cols-4 gap-1" role="tablist" aria-label="Leaderboards">
          {(['all', 'recent', 'daily', 'champs'] as const).map(tab => (
            <button key={tab} type="button" role="tab" aria-selected={leaderboardTab === tab} data-testid={`lb-tab-${tab}`}
              onClick={() => { soundService.playUIClick(); setLeaderboardTab(tab); }}
              className={`osd-text text-sm min-[375px]:text-base leading-none rounded-lg py-2 px-0.5 ring-1 whitespace-nowrap overflow-hidden ${leaderboardTab === tab ? 'tab-on ring-[#7a5418]' : 'ring-white/15 text-slate-400'}`}>
              {tab === 'all' ? '🏆 TOP 50' : tab === 'recent' ? '🕒 RECENT' : tab === 'daily' ? `📅 #${today.number}` : '👑 CHAMPS'}
            </button>
          ))}
        </div>
      }>
        <div className="h-full flex flex-col">
          {leaderboardTab === 'champs' ? <ChampsArchive /> : (
          <Leaderboard key={leaderboardTab} recent={leaderboardTab === 'recent'} data={leaderboardData} isLoading={isLoadingLeaderboard} source={leaderboardSource} offlineReason={leaderboardOfflineReason} onRetry={() => fetchLeaderboard(true)} />
          )}
        </div>
      </ScreenShell>
    );
    if (panel === 'logs') return (
      <ScreenShell title={selectedRun ? 'RUN LOG' : 'EVENT LOGS'} onBack={panelBack} credits={lexCoins} tab="me" onTab={panelTab}
        subheader={selectedRun ? undefined : <p className="osd-text text-base leading-none text-slate-400 text-center">{eventLogs.length}/{logService.MAX_LOGS} SAVED · ⭐ PIN ONE TO KEEP IT</p>}>
        {selectedRun ? (
          <div className="text-left"><EventLogDisplay log={selectedRun.log} /></div>
        ) : eventLogs.length > 0 ? (
          <ul className="space-y-2">
            {eventLogs.map(run => (
              <li key={run.saveTimestamp} className="bg-crt-950/90 ring-1 ring-white/10 px-3 py-2 rounded-xl flex items-center gap-2">
                <div className="flex-1 min-w-0 text-left">
                  <p className="flex items-center gap-2">
                    <span className="font-osd text-2xl leading-none text-neon-yellow tabular-nums">{run.score.toLocaleString()}</span>
                    {!run.isViewed && <span className="osd-text text-sm leading-none bg-neon-green text-crt-900 px-1.5 py-0.5 rounded">NEW</span>}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{formatDate(run.saveTimestamp)}</p>
                </div>
                <button onClick={() => handleTogglePin(run.saveTimestamp!)} aria-label={run.isPinned ? 'Unpin this run' : 'Pin this run'} className={`p-1.5 rounded-md text-xl ${run.isPinned ? '' : 'opacity-50 hover:opacity-100'}`}>
                  {run.isPinned ? '🌟' : '⭐'}
                </button>
                <ArcadeButton color="cyan" variant="outline" size="sm" onClick={() => handleViewRun(run)}>View</ArcadeButton>
                <button onClick={() => handleDeleteRun(run.saveTimestamp!)} aria-label="Delete this run" className="p-1.5 rounded-md text-lg text-slate-400 hover:text-neon-red">🗑️</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="osd-text text-xl text-slate-400 text-center py-12 px-4">NO SAVED RUNS YET. FINISH A RUN TO SEE ITS LOG.</p>
        )}
      </ScreenShell>
    );
    if (panel === 'missed') return (
      <ScreenShell title="MISSED WORDS" tone="pink" onBack={panelBack} credits={lexCoins} tab="me" onTab={panelTab}
        subheader={<p className="osd-text text-base leading-none text-slate-400 text-center">YOUR LAST {missedWordsService.MAX_WORDS} FROM FAILED CHALLENGES</p>}>
        {missedWords.length > 0 ? (
          <ul className="space-y-2">
            {missedWords.map(word => (
              <li key={word.timestamp} className="bg-crt-950/90 ring-1 ring-white/10 px-3 py-2 rounded-xl text-left">
                <p className="font-osd text-2xl leading-none uppercase tracking-wider text-neon-pink">{word.word}</p>
                <p className="text-sm text-slate-300 italic leading-snug mt-0.5">{word.definition}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="osd-text text-xl text-slate-400 text-center py-12 px-4">NO MISSED WORDS YET. KEEP PLAYING!</p>
        )}
      </ScreenShell>
    );
    if (panel === 'streak') return (
      <ScreenShell title="DAILY STREAK" onBack={panelBack} credits={lexCoins} tab={fromMe ? 'me' : 'play'} onTab={panelTab}>
        <div className="p-1 -m-1"><StreakPanel coins={lexCoins} onBuyFreeze={onBuyFreeze} /></div>
      </ScreenShell>
    );
    return null;
  };

  return (
    <>
      {showSound && <SoundMenu isMuted={isMuted} onToggleMute={handleMuteToggle} onClose={() => setShowSound(false)} onShop={() => { setShowSound(false); onShowVibez('music'); }} />}
      {showTourOffer && (
        <div className="absolute inset-0 z-50 bg-crt-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="New here?" data-testid="tour-offer">
          <div className="bg-crt-900 border-2 border-[#d8b26a] shadow-glow-cyan rounded-2xl p-5 max-w-sm w-full text-center flex flex-col gap-3 bonus-insert">
            <p className="osd-text text-lg tracking-[0.3em] text-slate-300">INSERT COIN... OR NOT</p>
            <div className="text-5xl leading-none" aria-hidden="true">🕹️</div>
            <h2 className="font-display text-2xl carved-title leading-tight">New here?</h2>
            <p className="text-slate-200 text-[15px] leading-snug">Take the 1-minute tour: spell a word, watch it score and learn how the clock works. No pressure, nothing counts.</p>
            <ArcadeButton color="cyan" size="lg" className="w-full" onClick={() => answerTourOffer(true)}>❓ Take the tour</ArcadeButton>
            <ArcadeButton color="yellow" variant="text" className="w-full" onClick={() => answerTourOffer(false)}>Skip, just play</ArcadeButton>
            <p className="text-xs text-slate-500 leading-snug">The tour stays under the logo if you want it later.</p>
          </div>
        </div>
      )}
      {showChooser && (
        <div className="absolute inset-0 z-50 bg-crt-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="Which game?">
          <div className="bg-crt-900 border-2 border-neon-yellow shadow-glow-yellow rounded-2xl p-5 max-w-sm w-full text-center flex flex-col gap-3 bonus-insert">
            <p className="osd-text text-lg tracking-[0.3em] text-slate-300">FIRST GAME TODAY</p>
            <h2 className="font-display text-2xl carved-title leading-tight">Which game?</h2>
            <button type="button" onClick={() => answerChooser('daily')} aria-label={`Daily Challenge number ${today.number}`}
              className="w-full text-left rounded-xl p-3 ring-2 ring-[#d8b26a] bg-[#d8b26a]/10 hover:bg-[#d8b26a]/20 flex gap-3 items-start outline-none focus-visible:ring-white">
              <span className="text-3xl leading-none" aria-hidden="true">🏆</span>
              <span className="flex-1">
                <span className="block font-display text-lg text-[#e8c98a] leading-tight">Daily Challenge #{today.number}</span>
                <span className="block text-sm text-slate-200 leading-snug mt-0.5">
                  <strong className="text-white">Same tiles for everyone today.</strong> Your one shot at today's Daily board, +{DAILY_RUN.finishCredits} Credits (+{DAILY_RUN.topCredits} more for a top {DAILY_RUN.topRank}).
                </span>
              </span>
            </button>
            <button type="button" onClick={() => answerChooser('regular')} aria-label="Regular game"
              className="w-full text-left rounded-xl p-3 ring-2 ring-neon-yellow/70 bg-crt-950/90 hover:bg-neon-yellow/10 flex gap-3 items-start outline-none focus-visible:ring-white">
              <span className="text-3xl leading-none" aria-hidden="true">🎲</span>
              <span className="flex-1">
                <span className="block font-display text-lg text-neon-yellow leading-tight">Regular game</span>
                <span className="block text-sm text-slate-200 leading-snug mt-0.5">Fresh random tiles. Play as many as you like; your best still goes on the Top 50.</span>
              </span>
            </button>
            <p className="text-xs text-slate-500 leading-snug">Not feeling it today? The Daily Challenge waits under Play until the {DAILY_RESET_HOUR} AM reset.</p>
            <button type="button" className="osd-text text-lg text-slate-400 underline leading-tight" onClick={() => { soundService.playUIClick(); setShowChooser(false); }}>Back</button>
          </div>
        </div>
      )}
      {showDailyIntro && (
        <div className="absolute inset-0 z-50 bg-crt-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label={`Daily Challenge #${today.number}`}>
          <div className="bg-crt-900 border-2 border-[#d8b26a] shadow-glow-cyan rounded-2xl p-5 max-w-sm w-full text-center flex flex-col gap-3 bonus-insert">
            <p className="osd-text text-lg tracking-[0.3em] text-slate-300">HEADS UP, WORD NERD</p>
            <div className="text-5xl leading-none" aria-hidden="true">📅</div>
            <h2 className="font-display text-2xl carved-title leading-tight">Daily Challenge #{today.number}</h2>
            <p className="text-slate-200 leading-snug">
              You're about to start the <strong className="text-white">Daily Challenge</strong>. Everyone in the world gets the
              <strong className="text-white"> same tiles, offers and bosses</strong> today, so it's a fair fight.
            </p>
            <ul className="text-left text-sm text-slate-200 space-y-1.5 rounded-lg bg-crt-950/90 ring-1 ring-white/10 p-3">
              <li>🎯 <strong className="text-white">One scored try.</strong> It counts once you play your first word. Back out before that and it's still waiting for you. Replays after are just practice.</li>
              <li>📅 Your score goes on <strong className="text-white">today's Daily board</strong>, and you can add it to the <strong className="text-white">🏆 Top 50</strong> too.</li>
              <li>🪙 Finish for <strong className="text-neon-yellow">+{DAILY_RUN.finishCredits} Credits</strong>, plus <strong className="text-neon-yellow">+{DAILY_RUN.topCredits}</strong> for a top-{DAILY_RUN.topRank} finish.</li>
            </ul>
            <p className="osd-text text-lg text-neon-yellow leading-none">READY TO STEP UP TO THE MIC?</p>
            <ArcadeButton color="cyan" size="lg" className="w-full" onClick={handleDailyClick}>▶ Start</ArcadeButton>
            <button type="button" className="osd-text text-lg text-slate-400 underline leading-tight" onClick={() => { soundService.playUIClick(); setShowDailyIntro(false); }}>
              Not yet. Save it for later
            </button>
            <p className="text-xs text-slate-500">Backing out doesn't use your try. It's here until the {DAILY_RESET_HOUR} AM reset.</p>
          </div>
        </div>
      )}
      {endingSaved && savedGame && (
        <EndRunCard summary={continueRun?.label} onCancel={() => setEndingSaved(false)} onConfirm={endSavedRun} />
      )}
      {confirmNewGame && savedGame && (
        <div className="absolute inset-0 z-50 bg-crt-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="Start a new game?">
          <div className="bg-crt-900 border-2 border-neon-yellow rounded-2xl p-6 max-w-sm w-full text-center flex flex-col gap-3">
            <h2 className="font-display text-2xl carved-title">Run in progress!</h2>
            <p className="text-slate-200">{savedGame.playerName}'s run is saved. Starting a new game will erase it.</p>
            <ArcadeButton color="green" className="w-full" onClick={() => { setConfirmNewGame(false); handleResumeClick(); }}>⏯ Resume the run</ArcadeButton>
            <ArcadeButton color="red" variant="outline" className="w-full" onClick={handlePlayClick}>Start over</ArcadeButton>
            <button type="button" className="osd-text text-lg text-slate-400 underline" onClick={() => setConfirmNewGame(false)}>Cancel</button>
          </div>
        </div>
      )}
      {rankingModalData && (
          <RankingModal
              data={rankingModalData}
              onClose={() => setRankingModalData(null)}
              onShowLeaderboard={() => {
                  setRankingModalData(null);
                  handleShowLeaderboard();
              }}
          />
      )}
      
      {champCard && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-crt-950/90 backdrop-blur-sm animate-fade-in" role="dialog" aria-modal="true" aria-label="You won the Daily Challenge" data-testid="champ-card">
          <div className="w-full max-w-sm rounded-2xl bg-crt-900 ring-2 ring-neon-yellow shadow-[0_6px_18px_rgba(0,0,0,0.5)] p-5 flex flex-col items-center gap-2 text-center bonus-insert">
            <div className="text-6xl leading-none" aria-hidden="true">🏆</div>
            <p className="osd-text text-lg leading-none tracking-widest text-neon-yellow">DAILY CHAMP!</p>
            <h2 className="font-display text-2xl leading-tight carved-title text-balance">
              You won {champCard.days.length === 1 ? dailyLabel(champCard.days[0]) : `${champCard.days.length} Daily Challenges`}!
            </h2>
            <p className="text-slate-200 text-[15px] leading-snug">
              {champCard.days.length === 1 ? 'Nobody beat your score on that day\'s tiles.' : `Nobody beat your score on ${champCard.days.map(dailyLabel).join(', ')}.`}{' '}
              You're now a <b className="text-neon-yellow">{champs.winsFor(name)}-time Daily Champ</b>. Everyone sees your 🏆 on the Top 50 and your ID.
            </p>
            <ArcadeButton color="yellow" className="w-full mt-1" data-testid="champ-collect" disabled={!champCard.armed} onClick={collectChamp}>
              🪙 Collect +{DAILY_CHAMP.credits * champCard.days.length} Credits
            </ArcadeButton>
          </div>
        </div>
      )}

      {showSwitcher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-crt-950/85 backdrop-blur-sm animate-fade-in" role="dialog" aria-modal="true" aria-label="Who's playing?">
          <div className="w-full max-w-sm rounded-2xl bg-crt-900 ring-2 ring-[#d8b26a]/60 p-4 flex flex-col gap-3">
            <h2 className="font-display text-2xl text-center neon-text-cyan">WHO'S PLAYING?</h2>
            <p className="osd-text text-base text-center text-slate-400 leading-tight">EACH PLAYER HAS THEIR OWN ID, STREAK AND BADGES. CREDITS ARE SHARED.</p>
            <ul className="flex flex-col gap-2 max-h-[45vh] overflow-y-auto">
              {players.map(p => {
                const isCurrent = sameName(p.name, name) || (!name.trim() && p.slot === currentPlayer().slot);
                return (
                  <li key={p.slot}>
                    <button
                      type="button"
                      onClick={() => { soundService.playUIClick(); choosePlayer(p.name); setShowSwitcher(false); }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg ring-1 ${isCurrent ? 'bg-[#d8b26a]/15 ring-[#d8b26a]' : 'bg-crt-950/80 ring-white/10 hover:ring-[#d8b26a]/50'}`}
                    >
                      <span className="font-osd text-2xl uppercase tracking-wider text-[#e8c98a] truncate">{p.name}</span>
                      {isCurrent && <span className="osd-text text-base text-neon-yellow">PLAYING</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <ArcadeButton color="green" variant="outline" className="w-full" onClick={() => {
              soundService.playUIClick();
              setName('');
              setShowSwitcher(false);
              setTimeout(() => document.getElementById('player-name')?.focus(), 50);
            }}>＋ New Player</ArcadeButton>
            <ArcadeButton color="slate" variant="text" className="mx-auto" onClick={() => { soundService.playUIClick(); setShowSwitcher(false); }}>Close</ArcadeButton>
          </div>
        </div>
      )}

      {showPowerWordInfo && powerWordData && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-crt-900 border-2 border-neon-yellow rounded-2xl p-6 text-center shadow-2xl max-w-md w-full flex flex-col">
            <h2 className="font-display text-2xl carved-title mb-2 flex-shrink-0 flex items-center justify-center gap-3">
              <span className="text-4xl">💥</span>
              <span>Power Word Info</span>
            </h2>
            <div className="flex-grow my-4">
              <p className="font-bold text-3xl text-white font-digital tracking-widest">{powerWordData.powerWord.toUpperCase()}</p>
              <p className="text-slate-300 italic mt-2 mb-4">"{powerWordData.definition}"</p>
              <p className="text-green-400 font-semibold bg-slate-900/50 p-3 rounded-lg">
                Use this word during a run for a <strong className="font-bold">{powerWordBonusFor(streak)} point bonus!</strong>
                {streak > 0 && <span className="block text-sm text-neon-orange mt-1">🔥 Boosted by your {streak}-day streak</span>}
              </p>
            </div>
            <ArcadeButton color="yellow" className="w-full mt-4" onClick={handleClosePowerWordInfo}>Got It</ArcadeButton>
          </div>
        </div>
      )}


      {/* --- START SCREEN (v7.31): top bar, logo, one Play card, Today's Run, a Today strip, bottom tabs --- */}
      {panel ? renderPanel() : (
      <div className="flex flex-col min-h-full text-center">
        {/* Top bar: who's playing (tap to switch, add a player or see your ID), streak, credits, sound. */}
        <div className="flex items-center justify-between gap-2 shrink-0 px-4 pt-4">
          <button
            type="button"
            onClick={() => { soundService.playUIClick(); setShowSwitcher(true); }}
            className="leather-tag min-w-0 flex items-center gap-1.5 pl-3 pr-3 py-1.5 rounded-md hover:brightness-110"
            aria-label={name.trim() ? `Playing as ${name.trim()}. Switch player` : 'Choose a player'}
          >
            <span className="wn-1p" aria-hidden="true">1P</span>
            {profile.badge ? <BadgeIcon id={profile.badge} size="sm" /> : <span className="text-lg leading-none" aria-hidden="true">👤</span>}
            <span className="font-rpg font-bold text-[15px] leading-none text-[#f6e2b5] uppercase truncate max-w-[7rem]">{showNameEntry ? 'NEW PLAYER' : name.trim()}</span>
            {!showNameEntry && <ChampCount count={champs.winsFor(name)} className="text-lg hidden min-[375px]:inline" />}
            <span className="text-[#c99a5a] text-xs" aria-hidden="true">▾</span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => { soundService.playUIClick(); setShowStreak(true); }}
              className={`leather-tag flex items-center gap-1 pl-2.5 pr-2.5 py-1.5 rounded-md ${bankedToday ? 'ring-1 ring-neon-orange' : 'hover:brightness-110'}`}
              aria-label={`Daily streak: ${streak} days${bankedToday ? ', today banked' : ''}`}
            >
              <span className={`text-lg leading-none ${streak > 0 && !bankedToday ? 'animate-pulse' : ''}`} aria-hidden="true">🔥</span>
              <span className="font-rpg font-bold text-[15px] leading-none text-[#ffb36b]">{streak}</span>
            </button>
            <button onClick={() => onShowVibez()} className="leather-tag flex items-center gap-1 pl-2.5 pr-2.5 py-1.5 rounded-md hover:brightness-110" aria-label={`${lexCoins} credits. Open the shop`}>
              <span className="text-lg leading-none" aria-hidden="true">🪙</span>
              <span className="font-rpg font-bold text-[15px] leading-none text-[#ffe2a0]">{lexCoins}</span>
            </button>
            {tourDone && (
              <button type="button" onClick={() => { soundService.playUIClick(); onShowTour(name.trim(), false); }} data-testid="tour-icon"
                className="leather-tag w-8 h-8 rounded-md flex items-center justify-center text-base hover:brightness-110"
                aria-label="How to play: replay the 1-minute tour">❓</button>
            )}
            <button onClick={() => { soundService.initialize(); soundService.playUIClick(); setShowSound(true); }} className="leather-tag w-8 h-8 rounded-md flex items-center justify-center text-base hover:brightness-110" aria-label={`Sound and music (${isMuted ? 'sound off' : 'sound on'})`}>
              {isMuted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        <div className="flex-1 w-full max-w-sm mx-auto flex flex-col items-center gap-3 [@media(max-height:760px)]:gap-2 px-4 pt-2 pb-3">
          {/* Logo (v7.101.0, "Game Night"): WORD NERD on a tile rack, a hand of charm cards behind it. */}
          <div className="flex-1 w-full flex flex-col items-center justify-center text-center">
            {shopNews && (
              <div className="leather-tag mb-2 flex items-stretch rounded-md animate-fade-in">
                <button type="button" onClick={() => { closeShopNews(); onShowVibez(SHOP_NEWS.tab); }} className="font-book text-[15px] leading-none text-[#ffe2a0] pl-3 pr-2 py-1.5 hover:text-white" aria-label={`${SHOP_NEWS.text}. Open the shop`}>
                  {SHOP_NEWS.text} ›
                </button>
                <button type="button" onClick={() => { soundService.playUIClick(); closeShopNews(); }} className="text-[#c99a5a] hover:text-white px-2.5 border-l border-[#c99a5a55]" aria-label="Dismiss">✕</button>
              </div>
            )}
            <LogoRack />
            <p className="font-rpg font-black text-[15px] tracking-[.12em] text-[#ffe2a0] mt-3 [text-shadow:0_2px_0_rgba(0,0,0,.6)]" data-testid="motto">
              <span className="text-[#d9a94a]" aria-hidden="true">✦ </span>SPELL · COLLECT · CONQUER<span className="text-[#d9a94a]" aria-hidden="true"> ✦</span>
            </p>
            <p className="osd-text text-sm leading-none text-[#b9a88a] mt-1.5">VER {__APP_VERSION__}</p>
            {!tourDone && <button type="button" onClick={() => { soundService.playUIClick(); onShowTour(name.trim(), false); }} data-testid="tour-pill"
              className="leather-tag mt-2 flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:brightness-110 animate-fade-in"
              aria-label="How to play: a 1-minute tour">
              <span className="text-base leading-none" aria-hidden="true">❓</span>
              <span className="font-rpg font-bold text-[13px] tracking-wider leading-none text-[#ffe2a0]">HOW TO PLAY · 1-MIN TOUR</span>
            </button>}
          </div>

          {/* Play card: one main action. A saved run makes it CONTINUE; New Game drops to an outline button. */}
          <section className="w-full flex flex-col gap-2.5" aria-label="Play">
            {showNameEntry && (
              <div className="w-full flex flex-col gap-1">
                <input
                  id="player-name"
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Enter Your Name"
                  maxLength={12}
                  aria-label="Player name"
                  className="w-full px-4 py-2 font-rpg font-bold text-2xl uppercase tracking-widest text-center bg-[#efe0bd] border-2 border-[#7a5418] rounded-lg focus:outline-none focus:border-[#ffe2a0] text-[#2e2214] placeholder:text-[#8a7350] placeholder:normal-case"
                />
                <p className="font-book text-[15px] leading-none text-[#e6d6b6]">{isNewName ? '✨ NEW PLAYER · PRESS START TO MAKE YOUR ID' : 'ENTER YOUR NAME TO PLAY'}</p>
              </div>
            )}
            {dailyFirst ? (
              <>
                <button type="button" className="brass-btn brass-breathe w-full h-[64px] [@media(max-height:700px)]:h-[56px] flex flex-col items-center justify-center" data-testid="play-button" data-resume="daily" onClick={handleDailyClick}>
                  <span className="font-rpg font-black text-[22px] tracking-[.1em] leading-none [text-shadow:0_1px_0_rgba(255,255,255,.4)]">▶ CONTINUE DAILY</span>
                  <span className="font-book font-bold text-[14px] leading-none text-[#5a3a0c] mt-1">📅 #{today.number} · {dailyRunLabel}</span>
                </button>
                {continueRun && <ArcadeButton color="yellow" variant="outline" className="w-full" onClick={handleResumeClick} data-testid="continue-regular">▶ Continue my game</ArcadeButton>}
                <ArcadeButton color="yellow" variant="outline" className="w-full" disabled={!name.trim()} onClick={handlePlayClick}>New Game</ArcadeButton>
              </>
            ) : continueRun ? (
              <>
                <button type="button" className="brass-btn brass-breathe w-full h-[64px] [@media(max-height:700px)]:h-[56px] flex flex-col items-center justify-center" data-testid="play-button" onClick={handleResumeClick}>
                  <span className="font-rpg font-black text-[24px] tracking-[.12em] leading-none [text-shadow:0_1px_0_rgba(255,255,255,.4)]">▶ CONTINUE</span>
                  <span className="font-book font-bold text-[14px] leading-none text-[#5a3a0c] mt-1">{continueRun.label}</span>
                </button>
                {dailyResumable && <ArcadeButton color="yellow" variant="outline" className="w-full" onClick={handleDailyClick} data-testid="continue-daily">▶ Continue Daily #{today.number}</ArcadeButton>}
                <ArcadeButton color="yellow" variant="outline" className="w-full" disabled={!name.trim()} onClick={handlePlayClick}>New Game</ArcadeButton>
                <button type="button" className="osd-text text-base leading-none text-slate-500 underline hover:text-neon-red -mt-0.5" onClick={() => { soundService.playUIClick(); setEndingSaved(true); }}>🗑️ End the saved run</button>
              </>
            ) : (
              <>
                <button type="button" className={`brass-btn w-full h-[64px] [@media(max-height:700px)]:h-[56px] flex flex-col items-center justify-center ${name.trim() ? 'brass-breathe' : ''}`} data-testid="play-button" disabled={!name.trim()} onClick={handlePlayClick}>
                  <span className="font-rpg font-black text-[25px] tracking-[.14em] leading-none [text-shadow:0_1px_0_rgba(255,255,255,.4)]">▶ PLAY</span>
                  <span className="font-rpg font-bold text-[10.5px] tracking-[.22em] leading-none text-[#5a3a0c] mt-1.5">BEGIN A NEW RUN</span>
                </button>
              </>
            )}
          </section>

          {/* What a run builds (v7.101.0): three leather pouches. */}
          <section className="w-full grid grid-cols-3 gap-2 [@media(max-height:700px)]:hidden" aria-label="What a run builds" data-testid="pouches">
            {POUCHES.map(p => (
              <div key={p.label} className="leather-pouch px-1 pt-2 pb-1.5 text-center">
                <span className="block text-[21px] leading-none [filter:drop-shadow(0_2px_1px_rgba(0,0,0,.6))]" aria-hidden="true">{p.icon}</span>
                <span className="block font-rpg font-extrabold text-[10.5px] tracking-[.1em] uppercase text-[#ffe2a0] mt-1">{p.label}</span>
                <span className="block font-book text-[13px] leading-tight text-[#d8c59f]">{p.sub}</span>
                <span className="flex justify-center gap-[3px] mt-1" aria-hidden="true">{Array.from({ length: p.pips }, (_, i) => <span key={i} className="pouch-pip" />)}</span>
              </div>
            ))}
          </section>

          {/* Today (v7.101.0): three quest notes pinned to the table. */}
          <section className="w-full grid grid-cols-3 gap-2.5 px-0.5" aria-label="Today">
            <button type="button" disabled={!name.trim()} onClick={handleDailyClick} className="quest-note pt-3 pb-1.5 px-1 text-center -rotate-2" data-testid="quest-daily"
              aria-label={`Daily Challenge number ${today.number}: ${dailyState === 'resume' ? 'resume it' : dailyState === 'new' ? 'not played yet, try it' : 'practice'}`}>
              <span className="block text-[19px] leading-none" aria-hidden="true">📅</span>
              <span className="block font-rpg font-extrabold text-[10px] tracking-[.08em] uppercase mt-0.5">Daily #{today.number}</span>
              <span className="block font-book italic text-[13px] leading-tight text-[#6a5233]">
                {dailyState === 'resume' ? 'unfinished: resume'
                  : dailyState === 'done' ? `${todayRecord!.score!.toLocaleString()}${todayRecord!.rank ? ` · #${todayRecord!.rank}` : ''}`
                  : dailyState === 'started' ? 'try used: practice'
                  : 'not played yet'}
              </span>
            </button>
            {canSpin ? (
              <button type="button" onClick={onSpin} className="quest-note pt-3 pb-1.5 px-1 text-center rotate-1" aria-label="Spin for your daily Power Word">
                <span className="block text-[19px] leading-none animate-spin" aria-hidden="true">💥</span>
                <span className="block font-rpg font-extrabold text-[10px] tracking-[.08em] uppercase mt-0.5">Power Word</span>
                <span className="block font-book italic text-[13px] leading-tight text-[#6a5233]">spin today</span>
              </button>
            ) : (
              <button type="button" onClick={handleShowPowerWordInfo} disabled={!powerWordData} className="quest-note pt-3 pb-1.5 px-1 text-center rotate-1 min-w-0" aria-label={powerWordData ? `Power Word: ${powerWordData.powerWord}. Show info` : powerWordService.getCooldownMessage()}>
                <span className="block text-[19px] leading-none" aria-hidden="true">💥</span>
                <span className="block font-rpg font-extrabold text-[10px] tracking-[.08em] uppercase mt-0.5">Power Word</span>
                <span className="block font-book italic text-[13px] leading-tight text-[#6a5233] truncate">{powerWordData ? powerWordData.powerWord.toUpperCase() : 'spun'}</span>
              </button>
            )}
            <button type="button" onClick={() => { soundService.playUIClick(); setShowMissions(v => !v); }} aria-expanded={showMissions}
              className="quest-note pt-3 pb-1.5 px-1 text-center rotate-[2.5deg]"
              aria-label={`Missions: ${missionSummary.done} of ${missionSummary.total} done. ${showMissions ? 'Hide' : 'Show'}`}>
              <span className="block text-[19px] leading-none" aria-hidden="true">{missionSummary.done === missionSummary.total ? '✅' : '🎯'}</span>
              <span className="block font-rpg font-extrabold text-[10px] tracking-[.08em] uppercase mt-0.5">Missions</span>
              <span className="block font-book italic text-[13px] leading-tight text-[#6a5233]">{missionSummary.done} of {missionSummary.total} done {showMissions ? '▴' : '▾'}</span>
            </button>
          </section>
          {dailyState === 'done' && <button type="button" onClick={handleShareDaily} className="leather-tag rounded-md font-rpg font-bold text-[12px] tracking-wider text-[#ffe2a0] px-3 py-1 -mt-1">📤 SHARE TODAY'S DAILY</button>}
          {showMissions && <MissionsPanel />}
        </div>

        {/* Bottom tabs: everything that isn't playing, in the thumb zone (same bar on every menu screen). */}
        <BottomTabs current="play" onTab={(tab) => {
          soundService.playUIClick();
          if (tab === 'top50') handleShowLeaderboard();
          else if (tab !== 'play') onTab(tab);
        }} />
      </div>
      )}

    </>
  );
};

export default StartScreen;
