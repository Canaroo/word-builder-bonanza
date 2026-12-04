
import { Sec } from '../../components/Seconds';
import React, { useState, useEffect, useMemo } from 'react';
import LockerReveal from '../../components/LockerReveal';
import MyLocker from '../../components/MyLocker';
import { myLocker } from '../lockerData';
import { markRevealed, type BlingWin } from '../flair';
import { flairById, yearOf, yearOpen } from '../../data/flair';
import { FinalGameState, WordLogEntry, TimeLedger } from '../../types';
import { soundService } from '../soundService';
import EventLogDisplay from '../../components/EventLogDisplay';
import { showToast } from '../toast';
import ArcadeButton from '../../components/ArcadeButton';
import { buildShareText, secretIcon, RunRecap } from '../runRecap';
import { splitName } from '../../components/BonusReveal';
import MissionsPanel from '../../components/MissionsPanel';
import { BadgeIcon } from '../../components/PlayerPlate';
import { cosmeticById } from '../../data/cosmetics';
import { PACKS_LIST } from '../../data/packs';
import { getProfile, nextMilestone, type StreakUpdate } from '../progression';
import { dailyShareText, type DailyRun } from '../daily';
import { runReview } from '../runReview';


interface GameOverScreenProps {
  playerName: string;
  gameState: FinalGameState;
  onPlayAgain: () => void;
  onSubmitScore: (name: string) => Promise<void> | void;
  /** v7.100.2: whether this run posted itself to the Top 50 (a qualifying run or a new personal best). */
  autoPost?: { status: 'checking' | 'posted' | 'none'; rank?: number };
  onGoToMenu: () => void;
  /** This run beat the device's previous best score. */
  isNewBest?: boolean;
  personalBest?: number;
  recap?: RunRecap | null;
  /** What this run did to the daily streak. */
  streak?: StreakUpdate | null;
  /** A Daily Run's result (v7.30): its board rank once posted, and the Credits it paid. */
  daily?: DailyResult | null;
  /** v7.110.0: flair and Boss Bling to reveal in the locker (after any streak milestone card). */
  reveal?: { flair: string[]; bling: BlingWin[] } | null;
}

export interface DailyResult {
  run: DailyRun;
  score: number;
  level: number;
  bosses: number;
  /** Rank on the day's board (0 if it missed the top 50 or couldn't post). */
  rank: number;
  credits: number;
  /** Still posting to the day's board. */
  posting: boolean;
}

const TIME_SOURCES = [
  { key: 'words', label: 'Words', icon: '📝', bar: 'bg-[#d8b26a]' },
  { key: 'powerUps', label: 'PowerPlays & charms', icon: '⚡', bar: 'bg-neon-pink' },
  { key: 'shuffles', label: 'Shuffles', icon: '🔀', bar: 'bg-[#4fb3c8]' }, // v8.20.0: teal, so it isn't read as the brass Words bar
] as const;

/** Where this run's time came from: a stacked bar and the seconds from each source. */
const TimeRecap: React.FC<{ ledger?: TimeLedger }> = ({ ledger }) => {
  const total = ledger ? ledger.words + ledger.powerUps + ledger.shuffles : 0;
  if (!ledger || total <= 0) return null;
  return (
    <div className="py-2 border-b border-dashed border-white/10 text-left" aria-label="Where your time came from">
      <div className="flex items-baseline justify-between gap-2">
        <span className="osd-text text-lg leading-none text-[#e8c98a]/90">⏱ TIME EARNED</span>
        <span className="font-osd text-2xl leading-none text-white">{total}<Sec /></span>
      </div>
      <div className="mt-2 flex h-2.5 rounded-full overflow-hidden bg-crt-700">
        {TIME_SOURCES.map(src => ledger[src.key] > 0 && (
          <div key={src.key} className={src.bar} style={{ width: `${(ledger[src.key] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-1.5 space-y-0.5">
        {TIME_SOURCES.map(src => (
          <li key={src.key} className="flex items-center justify-between gap-2 osd-text text-base leading-tight text-slate-300">
            <span className="flex items-center gap-1.5"><span className={`inline-block w-2 h-2 rounded-full ${src.bar}`} />{src.icon} {src.label.toUpperCase()}</span>
            <span className="tabular-nums">{ledger[src.key]}s · {Math.round((ledger[src.key] / total) * 100)}%</span>
          </li>
        ))}
      </ul>
      {ledger.goldenRounds > 0 && (
        <p className="osd-text text-base leading-tight text-neon-yellow mt-1">
          🌟 {ledger.goldenRounds} GOLDEN ROUND{ledger.goldenRounds === 1 ? '' : 'S'} PAUSED YOUR CLOCK
        </p>
      )}
    </div>
  );
};

const StatRow: React.FC<{ label: string; value: React.ReactNode; icon: string; isHighlighted?: boolean; }> = ({ label, value, icon, isHighlighted }) => {
  const valueColor = isHighlighted ? 'text-neon-yellow' : 'text-white';
  const finalIcon = isHighlighted ? '👑' : icon;

  return (
    <div className="grid grid-cols-[auto,1fr] items-center py-2 border-b border-dashed border-white/10 gap-2">
      <div className="flex items-center gap-2">
        <span className="text-xl w-6 text-center">{finalIcon}</span>
        <span className="osd-text text-lg leading-none text-[#e8c98a]/90 uppercase">{label}</span>
      </div>
      <span className={`font-osd text-2xl leading-none ${valueColor} text-right truncate`}>{value}</span>
    </div>
  );
};


/**
 * v7.100.0 (the owner's design): 📼 RUN REVIEW, a video-store critic's take on the run: stars, a verdict and four
 * one-sentence lines (what carried you, what ended it, a tip, the best moment), written from the run's own numbers.
 */
const RunReviewBox: React.FC<{ gameState: GameOverScreenProps['gameState']; isNewBest: boolean }> = ({ gameState, isNewBest }) => {
  const review = useMemo(() => runReview(gameState as any, isNewBest), [gameState, isNewBest]);
  if (!review.lines.length) return null;
  return (
    <div className="parchment-panel text-left p-3 mb-2" data-testid="run-review">
      <div className="flex items-center justify-between gap-2">
        <span className="osd-text text-lg leading-none text-neon-yellow">📼 RUN REVIEW</span>
        <span className="text-lg leading-none text-neon-yellow tracking-wider" aria-label={`${review.stars} of 5 stars`}>{'★'.repeat(review.stars)}<span className="text-slate-600">{'★'.repeat(5 - review.stars)}</span></span>
      </div>
      <p className="font-display text-base leading-tight text-white mt-1" data-testid="run-review-verdict">{review.verdict}</p>
      <ul className="mt-1.5 space-y-1.5">
        {review.lines.map(l => (
          <li key={l.kind} className="flex gap-2 items-start" data-testid={`run-review-${l.kind}`}>
            <span className="text-lg leading-none mt-0.5" aria-hidden="true">{l.icon}</span>
            <span className="min-w-0">
              <span className="block osd-text text-sm leading-none text-[#e8c98a]">{l.label}</span>
              <span className="block text-[14px] leading-snug text-slate-100">{l.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const GameOverScreen: React.FC<GameOverScreenProps> = ({ playerName, gameState, onPlayAgain, onSubmitScore, onGoToMenu, isNewBest = false, personalBest = 0, recap = null, streak = null, daily = null, autoPost = { status: 'none' }, reveal = null }) => {
  const [showMilestones, setShowMilestones] = useState(() => (streak?.milestones.length ?? 0) > 0);
  // v7.110.0: the locker reveal opens once the numbers have settled (and after a streak milestone card).
  // v7.112: flair from a sheet that hasn't opened yet (Junior, Senior) stays queued until it opens.
  const [revealLocker] = useState(() => (reveal && (reveal.flair.length + reveal.bling.length) > 0 ? myLocker() : null));
  const shownFlair = useMemo(() => (reveal && revealLocker
    ? reveal.flair.filter(id => { const f = flairById(id); return !!f && yearOpen(yearOf(f), revealLocker.flair.length); })
    : []), [reveal, revealLocker]);
  const hasReveal = !!reveal && (shownFlair.length + reveal.bling.length) > 0;
  const [revealState, setRevealState] = useState<'waiting' | 'open' | 'done'>(hasReveal ? 'waiting' : 'done');
  const [lockerOpen, setLockerOpen] = useState(false);
  useEffect(() => {
    if (revealState !== 'waiting' || showMilestones) return;
    const t = setTimeout(() => setRevealState('open'), 1400);
    return () => clearTimeout(t);
  }, [revealState, showMilestones]);
  const finishReveal = () => { markRevealed(shownFlair); setRevealState('done'); };
  const next = streak ? nextMilestone(streak.count) : undefined;
  const [showWordLog, setShowWordLog] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submissionName, setSubmissionName] = useState(playerName);
  const [isActionLocked, setIsActionLocked] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const ACTION_COOLDOWN_MS = 1000;

  // New stat calculations
  const validWords = gameState.log.filter(e => e.type === 'word' && e.status === 'valid') as WordLogEntry[];
  const totalScoreFromWords = validWords.reduce((sum, word) => sum + word.score, 0);
  const averageWordScore = validWords.length > 0 ? Math.round(totalScoreFromWords / validWords.length) : '—';
  const topScoringWordDisplay = gameState.highestScoringWord
    ? `${gameState.highestScoringWord.word.toUpperCase()} (${gameState.highestScoringWord.score})`
    : '—';
  const wordStreakDisplay = gameState.longestStreak > 1 ? `${gameState.longestStreak} words` : '—';


  useEffect(() => {
    setSubmissionName(playerName);
  }, [playerName]);

  const handleAction = (action: () => void) => {
    if (isActionLocked) return;

    soundService.playUIClick();
    action();

    setIsActionLocked(true);
    setTimeout(() => {
      setIsActionLocked(false);
    }, ACTION_COOLDOWN_MS);
  };

  const handlePlayAgainClick = () => handleAction(onPlayAgain);
  // v7.100.2 (the owner's call): the name is the player's own, so the button posts straight away (no name box).
  const handleSubmitScoreClick = () => handleAction(() => { doSubmit(); });
  const handleShowWordLogClick = () => handleAction(() => setShowWordLog(true));
  const handleMenuClick = () => handleAction(onGoToMenu);

  const handleShare = () => handleAction(async () => {
    if (!recap) return;
    const url = `${location.origin}${location.pathname}`;
    const p = getProfile();
    // A scored Daily Run shares its own card (same deal for everyone, so the numbers compare).
    const text = daily && !daily.run.practice
      ? dailyShareText(daily.run, daily)
      : buildShareText(gameState, recap, isNewBest, url, { streak: streak?.count ?? 0, title: cosmeticById(p.title)?.name, badge: cosmeticById(p.badge)?.icon });
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      showToast('Copied! Paste it anywhere.');
    } catch (e) {
      // Closing the share sheet counts as an error; only report real failures.
      if ((e as Error)?.name !== 'AbortError') showToast("Couldn't share from this browser.");
    }
  });

  const newSecrets = new Set(recap?.newSecretIds ?? []);
  const bestGap = recap && !isNewBest && recap.previousBest > gameState.score ? recap.previousBest - gameState.score : 0;
  
  const doSubmit = async () => {
    if (isSaving) return;
    soundService.playUIClick();
    setIsSaving(true);
    try {
      await onSubmitScore(playerName);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSubmit();
  };
  
  const handleCancelSubmit = () => {
    soundService.playUIClick();
    setShowSubmitModal(false);
  }
  
  const handleCloseWordLog = () => {
      soundService.playUIClick();
      setShowWordLog(false);
  }

  return (
    <div className="flex flex-col h-full p-4 md:p-6 text-center justify-between relative animate-fade-in">
      {showWordLog && (
        <div className="sheet-overlay absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="sheet-box bg-crt-900 border-2 border-neon-purple shadow-glow-pink rounded-2xl p-5 text-center max-w-md w-full flex flex-col modal-max-h">
                <h2 className="font-display text-2xl carved-title mb-2 flex-shrink-0">Event Log</h2>
                <div className="flex-grow overflow-y-auto pr-2">
                    <EventLogDisplay log={gameState.log} />
                </div>
                <div className="mt-4 space-y-2 flex-shrink-0">
                    <ArcadeButton color="slate" variant="outline" className="w-full" onClick={handleCloseWordLog}>Close</ArcadeButton>
                </div>
            </div>
        </div>
      )}
      
      {showSubmitModal && (
        <div className="sheet-overlay absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="sheet-box bg-crt-900 border-2 border-[#d8b26a] shadow-glow-cyan rounded-2xl p-6 max-w-sm w-full bonus-insert">
            <h2 className="font-display text-2xl carved-title mb-1">Enter Initials</h2>
            <form onSubmit={handleConfirmSubmit}>
              <p className="osd-text text-lg text-slate-300 mb-3">YOUR NAME FOR THE TOP 50</p>
              <input
                type="text"
                value={submissionName}
                onChange={(e) => setSubmissionName(e.target.value)}
                placeholder="Enter Your Name"
                maxLength={12}
                aria-label="Name for the leaderboard"
                className="w-full px-4 py-2 font-osd text-3xl uppercase tracking-widest text-center bg-crt-950/80 border-2 border-[#d8b26a]/50 rounded-lg focus:outline-none focus:border-[#d8b26a] focus:shadow-glow-cyan text-[#e8c98a] placeholder:text-[#e8c98a]/40 placeholder:normal-case"
              />
              <ArcadeButton type="submit" color="yellow" className="w-full mt-4" disabled={!submissionName.trim() || isActionLocked || isSaving}>
                {isSaving ? <span className="blink">Saving…</span> : 'Confirm'}
              </ArcadeButton>
            </form>
            <ArcadeButton color="slate" variant="text" className="mx-auto mt-2" onClick={handleCancelSubmit} disabled={isActionLocked || isSaving}>
              Cancel
            </ArcadeButton>
          </div>
        </div>
      )}

      {showMilestones && streak && (
        <div className="sheet-overlay absolute inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="Streak milestone">
          <div className="sheet-box bg-crt-900 border-2 border-neon-orange rounded-2xl p-5 max-w-sm w-full text-center bonus-insert shadow-[0_6px_18px_rgba(0,0,0,0.5)]">
            <div className="text-6xl" aria-hidden="true">🔥</div>
            <h2 className="font-display text-3xl carved-title leading-none mt-1">{streak.count}-DAY STREAK!</h2>
            <p className="osd-text text-lg text-slate-300 mt-1">MILESTONE REWARD{streak.milestones.length > 1 ? 'S' : ''} UNLOCKED</p>
            <ul className="mt-3 space-y-2 text-left">
              {streak.milestones.map(m => (
                <li key={m.day} className="rounded-lg bg-crt-950/80 ring-1 ring-neon-orange/40 p-2 space-y-1">
                  <p className="osd-text text-base leading-none text-neon-orange">DAY {m.day}</p>
                  <p className="text-sm text-white">🏷️ Title: <strong>{cosmeticById(m.title)?.name}</strong></p>
                  {m.badge && <p className="text-sm text-white flex items-center gap-2"><BadgeIcon id={m.badge} size="sm" /> Badge: <strong>{cosmeticById(m.badge)?.name}</strong></p>}
                  {m.themeId && <p className="text-sm text-white">🎨 Theme: <strong>{PACKS_LIST.find(p => p.id === m.themeId)?.name}</strong></p>}
                  <p className="text-sm text-neon-yellow">🪙 +{m.credits} credits</p>
                </li>
              ))}
            </ul>
            <p className="text-sm text-slate-400 mt-2">Wear your new bling from the Vibez Shop.</p>
            <ArcadeButton color="yellow" className="w-full mt-3" onClick={() => { soundService.playUIClick(); setShowMilestones(false); }}>Sweet!</ArcadeButton>
          </div>
        </div>
      )}

      {revealState === 'open' && reveal && revealLocker && (
        <LockerReveal locker={revealLocker} newFlair={shownFlair} newBling={reveal.bling}
          onDone={finishReveal} onOpenLocker={() => { finishReveal(); setLockerOpen(true); }} />
      )}
      {lockerOpen && <MyLocker onClose={() => setLockerOpen(false)} />}

      {/* v8.11.3: the header, stats and buttons scroll as one page. The stats box used to be the only scroller, squeezed
          to 41 px on an iPhone SE between the big score and the buttons; the buttons stay pinned at the bottom. */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col -mx-4 px-4 md:-mx-6 md:px-6" data-testid="gameover-scroll">
      {/* Header */}
      <div className="flex-shrink-0 pt-2">
          <h1 className="font-display text-4xl min-[375px]:text-5xl whitespace-nowrap carved-title">GAME OVER</h1><span className="carved-rule" aria-hidden="true" />
          {isNewBest ? (
            <p className="osd-text text-2xl text-neon-yellow blink mt-1">★ NEW HIGH SCORE ★</p>
          ) : personalBest > 0 ? (
            <p className="osd-text text-xl text-slate-400 mt-1">BEST {personalBest.toLocaleString()}</p>
          ) : null}
          <div className={`font-osd leading-none text-neon-yellow drop-shadow-glow-yellow mt-2 tabular-nums ${gameState.score >= 100000 ? 'text-6xl' : 'text-7xl'}`}>{gameState.score.toLocaleString()}</div>
          <p className="osd-text text-lg text-[#e8c98a]/80">FINAL SCORE</p>
          <button type="button" className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-crt-950/80 ring-1 ring-neon-yellow/60 px-3 py-1 osd-text text-base text-neon-yellow" data-testid="gameover-locker"
            onClick={() => { soundService.playUIClick(); setLockerOpen(true); }}>🔒 MY LOCKER{hasReveal ? ` · ${shownFlair.length + reveal!.bling.length} NEW` : ''}</button>
          {daily && (
            <p className={`osd-text text-lg leading-tight mt-1 ${daily.run.practice ? 'text-slate-400' : 'text-[#e8c98a]'}`} aria-live="polite">
              📅 DAILY #{daily.run.number}{daily.run.practice
                ? ' · PRACTICE (NOT POSTED)'
                : daily.posting ? ' · POSTING…' : `${daily.rank ? ` · #${daily.rank} TODAY` : ''} · 🪙 +${daily.credits}`}
            </p>
          )}
          {streak && (
            <p className={`osd-text text-lg leading-tight mt-1 ${streak.extended ? 'text-neon-orange' : 'text-slate-400'}`}>
              {streak.extended
                ? `🔥 ${streak.count}-DAY STREAK${streak.count > 1 ? ' (+1)' : ' STARTED'}${streak.freezesUsed ? ` · 🧊 FREEZE USED` : ''}`
                : `🔥 ${streak.count}-DAY STREAK · TODAY ALREADY BANKED`}
              {next && <span className="text-slate-400"> · {next.day - streak.count} TO NEXT REWARD</span>}
            </p>
          )}
      </div>

      {/* Stats Panel */}
      <div className="my-4 bg-crt-950/70 ring-1 ring-[#d8b26a]/30 px-4 py-2 rounded-xl flex-grow" data-testid="gameover-stats">
          <RunReviewBox gameState={gameState} isNewBest={isNewBest} />
          {recap && (
            <div className="text-left pb-2 border-b border-dashed border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="osd-text text-lg leading-none text-neon-pink uppercase">📼 Secrets this run</span>
                <span className="osd-text text-lg leading-none text-slate-400">COLLECTION {recap.collection.found}/{recap.collection.total}</span>
              </div>
              {gameState.foundEasterEggs.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {gameState.foundEasterEggs.map(egg => (
                    <li key={egg.id} className={`flex items-center gap-1 rounded-md px-2 py-1 text-sm ring-1 ${newSecrets.has(egg.id) ? 'ring-neon-yellow bg-neon-yellow/10 text-neon-yellow' : 'ring-white/15 text-slate-200'}`}>
                      <span aria-hidden="true">{secretIcon(egg)}</span>
                      <span className="font-semibold">{splitName(egg.name).title}</span>
                      {newSecrets.has(egg.id) && <span className="osd-text text-base leading-none">NEW</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400">None this time.</p>
              )}
              {recap.nextHint && (
                <p className="text-sm text-slate-300"><span className="osd-text text-lg leading-none text-[#e8c98a]">NEXT SECRET?</span> {recap.nextHint}</p>
              )}
              {bestGap > 0 && (
                <p className="osd-text text-lg leading-none text-neon-yellow">ONLY {bestGap.toLocaleString()} PTS FROM YOUR BEST</p>
              )}
            </div>
          )}
          <div className="py-2 border-b border-dashed border-white/10">
            <MissionsPanel compact />
          </div>
          <div className="text-left">
              <StatRow icon="📝" label="Words Found" value={validWords.length} />
              <StatRow icon="📏" label="Longest Word" value={gameState.longestWord.toUpperCase() || '—'} />
              <StatRow icon="🏆" label="Top Word" value={topScoringWordDisplay} isHighlighted />
              <StatRow icon="📊" label="Avg Word" value={averageWordScore} />
              <StatRow icon="🔥" label="Best Streak" value={wordStreakDisplay} />
              <TimeRecap ledger={gameState.timeLedger} />
          </div>
      </div>

      {/* Actions */}
      <div className="w-full max-w-sm mx-auto flex flex-col gap-3 flex-shrink-0 pb-1 sticky bottom-0 z-10 pt-3" style={{ background: 'linear-gradient(to bottom, transparent, rgba(14, 9, 5, .94) 1.25rem)' }} data-testid="gameover-actions">
        {daily?.run.practice ? (
          <p className="osd-text text-base text-slate-400 leading-tight">PRACTICE RUNS DON'T POST TO THE TOP 50</p>
        ) : autoPost.status === 'posted' ? (
          <p className="osd-text text-xl leading-tight text-neon-green" data-testid="auto-posted">
            {autoPost.rank && autoPost.rank <= 50 ? `✓ POSTED TO THE TOP 50 · #${autoPost.rank}` : `✓ POSTED · YOUR NEW BEST`}{daily ? ' · 📅' : ''}
          </p>
        ) : (
          <ArcadeButton color="cyan" variant="outline" className="w-full" onClick={handleSubmitScoreClick} disabled={isActionLocked || isSaving || autoPost.status === 'checking'} data-testid="submit-score">
            {autoPost.status === 'checking' ? <span className="blink">Checking the Top 50…</span> : isSaving ? <span className="blink">Saving…</span> : <>🏆 Post as {(playerName || 'Player').toUpperCase()}</>}
          </ArcadeButton>
        )}
        <ArcadeButton color="yellow" size="lg" className="w-full" onClick={handlePlayAgainClick} disabled={isActionLocked}>
          {/* v8.9.2: shorter, so it fits the large button at phone width (it clipped as "Practice the Daily Challeng") */}
          {daily ? '▶ Practice Daily' : '▶ Play Again'}
        </ArcadeButton>
        <div className="grid grid-cols-3 gap-2">
          <ArcadeButton color="slate" variant="outline" size="sm" onClick={handleShowWordLogClick} disabled={isActionLocked}>📼 Log</ArcadeButton>
          <ArcadeButton color="green" variant="outline" size="sm" onClick={handleShare} disabled={isActionLocked || !recap}>📤 Share</ArcadeButton>
          <ArcadeButton color="slate" variant="outline" size="sm" onClick={handleMenuClick} disabled={isActionLocked}>Menu</ArcadeButton>
        </div>
        <p className="osd-text text-sm text-slate-500 leading-tight">RUN SAVED · PIN IT ANYTIME FROM EVENT LOGS</p>
      </div>
      </div>
    </div>
  );
};

export default GameOverScreen;
