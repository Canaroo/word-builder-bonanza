// The locker (v7.110.0, the owner's design): flair stickers on the door, Boss Bling buttons on a denim
// jacket inside. LockerDoor draws it (also used by the end-of-run reveal); LockerView is the full-screen
// browser for your own locker or a visited one; LockerDetail is the close-up of one sticker or button.
import React, { useMemo, useState } from 'react';
import { FLAIR, FLAIR_TIER_LABEL, FLAIR_YEARS, flairById, flairBadgeId, flairForYear, yearOf, yearOpen, isSecret, rateText, type Flair, type FlairYear } from '../data/flair';
import { BOSSES, bossById, type Boss } from '../data/bosses';
import { FlairSticker, BlingFace, BlingCoin, JacketArt, stickerSpot, pinSpot, RIM_LABEL } from './LockerArt';
import type { BlingFacts } from '../services/flair';
import ArcadeButton from './ArcadeButton';
import { soundService } from '../services/soundService';

export interface LockerData {
  name: string;
  flair: readonly string[];
  bling: readonly string[];
  /** The worn badge (`f_<id>` when it's flair). */
  worn?: string | null;
  /** Your own locker: dates, button backs, Wear. */
  mine?: boolean;
  earnedAt?: Record<string, number>;
  facts?: Record<string, BlingFacts>;
}

/** A locker number from the name, so a friend's locker always has the same one. */
export const lockerNumber = (name: string) => 100 + [...name.toUpperCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 900, 7);

const TIER_CHIP: Record<Flair['tier'], string> = { easy: 'lk-tier-easy', mid: 'lk-tier-mid', hard: 'lk-tier-hard' };
const BOSS_CHIP: Record<Boss['tier'], string> = { early: 'lk-tier-easy', mid: 'lk-tier-mid', late: 'lk-tier-hard' };

export const LockerDoor: React.FC<{
  locker: LockerData;
  open?: boolean;
  /** Ids not shown yet (the reveal places them). */
  hideFlair?: readonly string[];
  hideBling?: readonly string[];
  onSticker?: (f: Flair) => void;
  onPin?: (b: Boss) => void;
  className?: string;
  /** Which sticker sheet is on the door (v7.111). */
  year?: FlairYear;
}> = ({ locker, open = false, hideFlair = [], hideBling = [], onSticker, onPin, className = '', year = 1 }) => {
  const owned = new Set(locker.flair.filter(id => !hideFlair.includes(id)));
  const pinned = new Set(locker.bling.filter(id => !hideBling.includes(id)));
  const worn = locker.worn?.startsWith('f_') ? locker.worn.slice(2) : null;
  return (
    <div className={`lk-locker ${className}`} data-testid="locker">
      <div className="lk-inside">
        <div className="lk-shelf-tag" data-testid="bling-count">📌 BOSS BLING {pinned.size} / {BOSSES.length}</div>
        <div className="lk-shelf" />
        <div className="lk-jacket" data-testid="jacket">
          <JacketArt />
          {BOSSES.map((b, i) => {
            const p = pinSpot(i), has = pinned.has(b.id);
            return (
              <button key={b.id} type="button" className={`lk-pin ${has ? '' : 'lk-empty'}`} data-boss={b.id} tabIndex={open ? 0 : -1}
                style={{ left: `${p.x}%`, top: `${p.y}%`, ['--r' as string]: `${p.r}deg` }}
                aria-label={has ? `Boss Bling: ${b.name}` : `Not beaten yet: ${b.name}`}
                onClick={e => { const el = e.currentTarget; el.classList.remove('lk-boing'); void el.offsetWidth; el.classList.add('lk-boing'); onPin?.(b); }}>
                {has ? <BlingFace boss={b} grudge={locker.facts?.[b.id]?.grudge} /> : <BlingFace boss={b} ghost />}
              </button>
            );
          })}
        </div>
        <div className="lk-floor" aria-hidden="true"><span>👟<small>👟</small></span><span>📚</span></div>
      </div>
      <div className={`lk-door ${open ? 'lk-open' : ''}`}>
        <div className="lk-face">
          <div className="lk-vents" /><div className="lk-vents lk-vents-b" />
          <div className="lk-tape">{locker.name.toUpperCase()}'S</div>
          <div className="lk-plate">{lockerNumber(locker.name)}</div>
          <div className="lk-lock" /><div className="lk-handle" />
          <div className="lk-slots">
            {flairForYear(year).map((f, i) => {
              const p = stickerSpot(i), has = owned.has(f.id);
              return (
                <button key={f.id} type="button" className={`lk-slot ${has ? '' : 'lk-empty'} ${worn === f.id ? 'lk-worn' : ''}`} data-flair={f.id} tabIndex={open ? -1 : 0}
                  style={{ left: `${p.x}%`, top: `${p.y}%`, ['--r' as string]: `${p.r}deg` }}
                  aria-label={has ? `${f.name} sticker` : `Empty spot: ${f.tier === 'hard' ? 'a hard flair' : f.name}`}
                  onClick={() => onSticker?.(f)}>
                  <FlairSticker flair={f} ghost={!has} />
                </button>
              );
            })}
          </div>
        </div>
        <div className="lk-door-back" />
      </div>
    </div>
  );
};

const when = (ms?: number) => (ms ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');

/** The close-up of one sticker or button, as a bottom sheet over the locker. */
export const LockerDetail: React.FC<{
  locker: LockerData;
  flair?: Flair | null;
  boss?: Boss | null;
  onWear?: (badge: string | null) => void;
  onClose: () => void;
}> = ({ locker, flair, boss, onWear, onClose }) => {
  const [flipped, setFlipped] = useState(false);
  if (!flair && !boss) return null;
  let body: React.ReactNode;
  if (flair) {
    const has = locker.flair.includes(flair.id);
    const secret = !has && isSecret(flair);
    const senior = FLAIR_YEARS.find(y => y.year === yearOf(flair))?.secret;
    const wearing = locker.worn === flairBadgeId(flair.id);
    body = <>
      <div className="lk-detail-art">{<FlairSticker flair={flair} ghost={!has} />}</div>
      <div className="text-center"><span className={`lk-tier ${TIER_CHIP[flair.tier]}`}>{FLAIR_TIER_LABEL[flair.tier]}</span></div>
      <h2 className="lk-detail-name">{secret ? (senior ? '??? · a Senior Year secret' : '??? · a hard flair') : flair.name}</h2>
      {!secret && <p className="lk-detail-ref">{flair.ref}</p>}
      {secret
        ? <><p className="lk-clue">“{flair.clue}”</p><p className="lk-detail-rule text-center">{senior ? 'Every Senior Year flair keeps its rule a secret. This clue is all you get.' : 'Hard flair keep their rule a secret. This clue is all you get.'}</p></>
        : <p className="lk-detail-rule">{has ? (locker.mine ? flair.why : `To earn it: ${flair.rule}`) : <><b>To earn it:</b> {flair.rule}</>}</p>}
      <div className="lk-detail-meta">
        <span>{has ? (locker.earnedAt?.[flair.id] ? `Earned ${when(locker.earnedAt[flair.id])}` : 'Earned') : locker.mine ? 'Not earned yet' : `${locker.name} hasn't earned it`}</span>
        <span>{rateText(flair)}</span>
      </div>
      {has && locker.mine && onWear && (
        <ArcadeButton className="w-full" data-testid="wear-flair" onClick={() => { soundService.playUIClick(); onWear(wearing ? null : flairBadgeId(flair.id)); }}>
          {wearing ? '✓ Wearing it · take it off' : 'Wear it by my name'}
        </ArcadeButton>
      )}
    </>;
  } else if (boss) {
    const has = locker.bling.includes(boss.id);
    const facts = locker.facts?.[boss.id];
    body = <>
      {has
        ? <button type="button" className={`lk-bigcoin ${flipped ? 'lk-flipped' : ''}`} onClick={() => setFlipped(f => !f)} aria-label="Flip the button" data-testid="bling-flip"><BlingCoin boss={boss} facts={facts} /></button>
        : <div className="lk-detail-art lk-detail-ghost"><BlingFace boss={boss} ghost /></div>}
      <div className="text-center"><span className={`lk-tier ${BOSS_CHIP[boss.tier]}`}>{RIM_LABEL[boss.tier]}</span></div>
      <h2 className="lk-detail-name">{has ? `I Beat ${boss.name}` : boss.name}</h2>
      <p className="lk-detail-ref">{boss.source}</p>
      <p className="lk-detail-rule">
        {has
          ? <>{facts?.level ? `Beaten at level ${facts.level}, landing ${facts.hits} of ${facts.need} hits on ${boss.rule}.` : `Beaten: ${boss.rule}.`}{facts?.grudge ? ' A grudge match: they got away once, not twice.' : ''}{locker.mine ? <i className="lk-hint"> Tap the button to flip it.</i> : null}</>
          : <>Not beaten yet. Rule: {boss.description}</>}
      </p>
    </>;
  }
  return (
    <div className="lk-sheet" role="dialog" aria-modal="true" aria-label={flair?.name ?? boss?.name} onClick={onClose}>
      <div className="lk-sheet-box" onClick={e => e.stopPropagation()} data-testid="locker-detail">
        {body}
        <ArcadeButton variant="outline" color="slate" className="w-full mt-2" onClick={() => { soundService.playUIClick(); onClose(); }}>Close</ArcadeButton>
      </div>
    </div>
  );
};

/** A sheet that hasn't opened yet (v7.112): a padlocked door saying what opens it. */
const LockedYear: React.FC<{ year: FlairYear; count: number; mine: boolean; name: string }> = ({ year, count, mine, name }) => {
  const y = FLAIR_YEARS.find(v => v.year === year)!;
  const left = Math.max(0, y.opensAt - count);
  return (
    <div className="lk-locked" data-testid="locker-locked">
      <div className="lk-locked-lock" aria-hidden="true">🔒</div>
      <h3 className="lk-locked-title">{y.name}</h3>
      <p className="lk-locked-text">
        {mine
          ? <>Opens at <b>{y.opensAt} flair</b>. You have {count}, so {left} more to go.</>
          : <>{name} hasn't opened {y.name} yet ({count} of {y.opensAt} flair).</>}
      </p>
      <p className="lk-locked-sub">{y.secret ? 'Senior Year keeps every rule a secret. Only the clues show, even once it opens.' : 'Its flair are harder and rarer than the years before.'}{mine ? ' Anything you earn here early waits behind the lock.' : ''}</p>
    </div>
  );
};

/** A full-screen locker: yours (from My ID or Game Over) or a friend's (from the Top 50). */
export const LockerView: React.FC<{
  locker: LockerData;
  onClose: () => void;
  onWear?: (badge: string | null) => void;
  onShare?: (year: FlairYear) => void;
}> = ({ locker, onClose, onWear, onShare }) => {
  const [open, setOpen] = useState(false);
  const [flair, setFlair] = useState<Flair | null>(null);
  const [boss, setBoss] = useState<Boss | null>(null);
  const [year, setYear] = useState<FlairYear>(1);
  const count = useMemo(() => locker.flair.filter(id => flairById(id)).length, [locker.flair]);
  const inYear = (y: FlairYear) => locker.flair.filter(id => { const f = flairById(id); return f && yearOf(f) === y; }).length;
  const bling = useMemo(() => locker.bling.filter(id => bossById(id)).length, [locker.bling]);
  const click = (fn: () => void) => () => { soundService.playUIClick(); fn(); };
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-crt-950 lk-screen" role="dialog" aria-modal="true" aria-label={locker.mine ? 'My locker' : `${locker.name}'s locker`} data-testid="locker-view">
      <div className="lk-screen-scroll">
        <div className="flex items-center gap-2 mb-2">
          <button type="button" className="lk-back" onClick={click(onClose)} aria-label="Back" data-testid="locker-back">◀</button>
          <h2 className="flex-1 text-center font-display text-2xl brass-title pr-10 truncate">{locker.mine ? 'My Locker' : `${locker.name}'s Locker`}</h2>
        </div>
        <div className="flex justify-between osd-text text-sm text-neon-yellow mb-2 px-1">
          <span data-testid="flair-count">✨ FLAIR {count} / {FLAIR.length}</span>
          <span>{locker.mine ? '' : 'VISITING · '}📌 BOSS BLING {bling} / {BOSSES.length}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 mb-2" role="tablist" aria-label="Sticker sheets">
          {FLAIR_YEARS.map(y => {
            const isOpen = yearOpen(y.year, count);
            return (
              <button key={y.year} type="button" role="tab" aria-selected={year === y.year && !open} data-testid={`locker-year-${y.year}`} data-locked={!isOpen || undefined}
                className={`min-w-0 rounded-lg px-1 py-1 font-display text-xs leading-tight ring-1 ring-white/15 flex flex-col items-center ${year === y.year && !open ? 'tab-on' : 'bg-crt-950/70 text-slate-300'}`}
                onClick={click(() => { setYear(y.year); setOpen(false); })}>
                <span className="truncate max-w-full">{y.short}</span>
                <span className="osd-text text-[11px]">{isOpen ? `${inYear(y.year)}/${flairForYear(y.year).length}` : `🔒 ${y.opensAt}`}</span>
              </button>
            );
          })}
        </div>
        {yearOpen(year, count) || open
          ? <LockerDoor locker={locker} open={open} year={year} onSticker={f => setFlair(f)} onPin={b => setTimeout(() => setBoss(b), 220)} />
          : <LockedYear year={year} count={count} mine={!!locker.mine} name={locker.name} />}
        <div className="flex gap-2 mt-3">
          <ArcadeButton className="flex-1" data-testid="locker-door" onClick={click(() => setOpen(o => !o))}>{open ? '🚪 Close · Flair' : '🚪 Open · Boss Bling'}</ArcadeButton>
          {onShare && <ArcadeButton variant="outline" className="shrink-0" data-testid="locker-share" onClick={click(() => onShare(year))}>📤 Share</ArcadeButton>}
        </div>
        <p className="text-sm text-slate-400 text-center mt-2 leading-snug">
          {open ? 'One button for every villain beaten. Tap one to see it up close.' : locker.mine ? 'Tap a sticker to see it, or wear it by your name. Empty spots say how to earn them.' : 'Tap a sticker or a button to see what it takes.'}
        </p>
      </div>
      <LockerDetail locker={locker} flair={flair} boss={boss} onWear={onWear ? b => { onWear(b); setFlair(null); } : undefined} onClose={() => { setFlair(null); setBoss(null); }} />
    </div>
  );
};

export default LockerView;
