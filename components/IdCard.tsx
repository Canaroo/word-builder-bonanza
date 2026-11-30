import React from 'react';
import type { IdCardStats } from '../types';
import { BadgeIcon, TitleText, StreakFlame } from './PlayerPlate';
import { BOSSES } from '../data/bosses';
import { SECRET_BONUSES } from '../data/secretBonuses';
import { FLAIR, byRarity, yearOf, yearOpen } from '../data/flair';
import { FlairSticker } from './LockerArt';

/** A player's "driver's license": badge as the photo, name, title, streak, and their key stats. */
const IdCard: React.FC<{
  name: string;
  badge?: string | null;
  title?: string | null;
  streak?: number;
  bosses?: number;
  /** v7.99.0: Daily Challenge wins (🏆 Daily Champ). */
  dailyWins?: number;
  card?: IdCardStats;
  /** Footer line, e.g. "AS OF OCT 30, 2026" or "ISSUED OCT 2026". */
  stamp?: string;
  /** v7.110.0: flair ids earned (undefined: not posted with this score). */
  flair?: readonly string[];
  /** Opens their locker (shown when set). */
  onLocker?: () => void;
}> = ({ name, badge, title, streak = 0, bosses = 0, dailyWins = 0, card, stamp, flair, onLocker }) => {
  // v7.112: a sticker from a sheet that hasn't opened yet stays hidden here too.
  const best = flair ? byRarity(flair).filter(f => yearOpen(yearOf(f), flair.length)).slice(0, 3) : [];
  const stats: { label: string; value: string; hint: string }[] = card ? [
    { label: 'Best score', value: card.best.toLocaleString(), hint: 'Highest single run' },
    { label: 'Runs', value: card.runs.toLocaleString(), hint: 'Games finished' },
    { label: 'Avg score', value: card.avg.toLocaleString(), hint: 'Per finished run' },
    { label: 'Top level', value: `LV ${card.level}`, hint: 'Furthest level reached' },
    { label: 'Best word', value: card.word || '—', hint: card.word ? `${card.wordScore.toLocaleString()} pts in one word` : 'Highest-scoring word' },
    { label: 'Longest word', value: card.longest || '—', hint: card.longest ? `${card.longest.length} letters` : 'Most letters in one word' },
    { label: 'Boss Bling', value: `📌 ${bosses}/${BOSSES.length}`, hint: 'Different bosses beaten' },
    { label: 'Secrets', value: `${card.secrets}/${SECRET_BONUSES.length}`, hint: 'Secret bonuses found' },
  ] : [];

  // v7.111.0: a Game Night student ID (it was the old neon arcade card): brass rim, an oak header,
  // parchment with ink, and the flair strip as a little locker-blue door.
  return (
    <div className="sid-card relative w-full max-w-sm mx-auto" role="group" aria-label={`${name || 'Player'}'s player ID`} data-testid="id-card">
      <div className="sid-slot" aria-hidden="true" />
      <div className="sid-inner">
        <div className="sid-head">
          <span className="sid-school">WORD NERD HIGH</span>
          <span className="sid-kind">STUDENT ID 🪪</span>
        </div>

        <div className="sid-body parchment-panel">
          <div className="flex gap-3 items-center">
            <div className="sid-photo" aria-label={badge ? 'Worn badge' : 'No badge worn'}>
              {badge ? <BadgeIcon id={badge} size="lg" /> : <span className="text-4xl" aria-hidden="true">👾</span>}
            </div>
            <div className="min-w-0 flex-1">
              <div className="sid-label">NAME</div>
              <div className="sid-name truncate">{name || 'Player'}</div>
              <div className="min-h-[1.25rem] mt-0.5">
                {title ? <TitleText id={title} className="text-base leading-tight" /> : <span className="sid-hint">No title yet</span>}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                {streak > 0 ? <><StreakFlame count={streak} className="text-lg" /><span className="sid-label">DAY STREAK</span></> : <span className="sid-hint">No streak yet</span>}
              </div>
              {dailyWins > 0 && (
                <div className="sid-champ" data-testid="id-daily-champ">
                  <span aria-hidden="true">🏆</span> {dailyWins}-TIME DAILY CHAMP
                </div>
              )}
            </div>
          </div>

          {flair && (
            <div className="sid-flair" data-testid="id-flair">
              <div className="flex justify-between items-center">
                <span className="sid-flair-title">✨ FLAIR {flair.length} / {FLAIR.length}</span>
                <span className="sid-flair-sub">{best.length ? 'RAREST FIRST' : 'NONE YET'}</span>
              </div>
              <div className="sid-bar"><i style={{ width: `${(flair.length / FLAIR.length) * 100}%` }} /></div>
              {best.length > 0 && (
                <div className="flex justify-around gap-2">
                  {best.map(f => <span key={f.id} className="w-[28%] max-w-[5rem]" title={f.name}><FlairSticker flair={f} className="w-full h-auto overflow-visible" /></span>)}
                </div>
              )}
              {onLocker && (
                <button type="button" className="mt-2 w-full rounded-lg brass-btn font-display text-sm py-2" onClick={onLocker} data-testid="visit-locker">🔒 Visit locker</button>
              )}
            </div>
          )}

          {card ? (
            <dl className="sid-stats">
              {stats.map(st => (
                <div key={st.label} className="sid-stat">
                  <dt className="sid-label">{st.label}</dt>
                  <dd className="sid-value truncate">{st.value}</dd>
                  <dd className="sid-hint leading-tight">{st.hint}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="sid-none">No stats on file for this score. It was posted before player IDs existed.</p>
          )}

          <div className="sid-foot">
            <span className="sid-barcode" aria-hidden="true" />
            <span className="sid-stamp">{stamp}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default IdCard;
