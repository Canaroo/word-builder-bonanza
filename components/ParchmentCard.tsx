import React from 'react';
import type { Charm, PowerPlay } from '../types';
import { INSTANT_POWER_PLAY_IDS, TIME_CARD_IDS } from '../data/powerPlays';
import { UPGRADABLE_CHARM_IDS } from '../data/charms';
import { FRAGILE } from '../config/gameplay';

// v7.102.0 (the owner's ask: cards that feel hand-made, like a tabletop RPG deck, not a poker hand).
// One look for every charm and PowerPlay card: inked parchment in a metal frame whose colour says what the
// item is, filigree corners, a brass name plate with a gem, an etched art window, a type line, the rules in a
// book face and the flavor line after a ❦. `ParchmentRow` is the wide card used in offers, the Video Store and
// the info pop-up; `PortraitCard` is the tall card in the start screen's fan and its inspect view.

export type CardKind = 'charm' | 'fragile' | 'powerPlay' | 'instant' | 'time' | 'tile' | 'poster' | 'mystery' | 'upgrade';

/** The frame for an item: fragile charms are ruby, PowerPlays blue, instant ones violet, time cards teal. */
export const kindFor = (item: Charm | PowerPlay, isPowerPlay: boolean): CardKind => {
  if (isPowerPlay) {
    if (TIME_CARD_IDS.has(item.id)) return 'time';
    if (INSTANT_POWER_PLAY_IDS.has(item.id)) return 'instant';
    return 'powerPlay';
  }
  return (item as Charm).breaks ? 'fragile' : 'charm';
};

/** The type line: what the item is, then the one thing worth knowing about it. */
export const typeLineFor = (item: Charm | PowerPlay, kind: CardKind): [string, string] => {
  switch (kind) {
    case 'fragile': return ['Charm', `Fragile · ${FRAGILE.lifeWords} words`];
    case 'charm': return ['Charm', UPGRADABLE_CHARM_IDS.has(item.id) ? 'Upgradable' : 'Rest of the run'];
    case 'instant': return ['PowerPlay', 'Fires on pick'];
    case 'time': return ['PowerPlay', 'Time'];
    // v7.103.0: the duration lives here now (it was a separate pill that repeated the type line).
    case 'powerPlay': return ['PowerPlay', 'oncePerRun' in item && item.oncePerRun ? 'Once a run'
      : item.durationTag === 'PERSISTENT' ? 'Rest of the run' : item.durationTag === 'LIMITED' ? 'A few words' : 'One use'];
    default: return ['Item', ''];
  }
};

const Corner: React.FC<{ at: 'tl' | 'tr' | 'bl' | 'br' }> = ({ at }) => (
  <svg className={`pc-corner ${at}`} viewBox="0 0 24 24" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M2 20V7q0-5 5-5h13" /><path d="M5 15q1-8 10-10" /><path d="M8 11q3 0 3-3" /></g>
    <circle cx="5" cy="5" r="1.6" fill="currentColor" /><circle cx="20" cy="2" r="1" fill="currentColor" /><circle cx="2" cy="20" r="1" fill="currentColor" />
  </svg>
);
const Corners = () => <><Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" /></>;

interface RowProps {
  kind: CardKind;
  icon: string;
  /** A picture in the art window instead of the emoji (Wildcard's clip). */
  art?: string;
  name: string;
  type?: [string, string];
  /** Small pills under the type line (duration, once a run...). */
  badges?: React.ReactNode;
  text: React.ReactNode;
  fine?: React.ReactNode;
  flavor?: string;
  /** Lines in the dark footer (swap notes, set notes, charm time): they keep their neon colours there. */
  note?: React.ReactNode;
  /** The action on the right (TAKE, EQUIP...). */
  tag?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  dim?: boolean;
  shine?: boolean;
  compact?: boolean;
  testId?: string;
  ariaLabel?: string;
  /** v8.24.0: a banner across the top ("🧩 COMPLETES A SET · +150 A WORD") and a breathing frame for set pieces. */
  ribbon?: React.ReactNode;
  glow?: 'build' | 'complete';
  children?: React.ReactNode;
}

export const ParchmentRow: React.FC<RowProps> = ({ kind, icon, art, name, type, badges, text, fine, flavor, note, tag, onClick, selected, dim, shine, compact, testId, ariaLabel, ribbon, glow, children }) => {
  const cls = `pcard k-${kind} w-full block ${shine ? 'shine' : ''} ${selected ? 'is-selected' : ''} ${dim ? 'is-dim' : ''} ${glow ? `set-glow set-glow-${glow}` : ''}`;
  // v7.103.0 (the owner's readability pass): the art and name share the top row, the rules run the full width of the
  // card underneath in a bigger book face, and the action sits under them as a wax seal instead of squeezing the text.
  const body = (
    <div className="pc-face">
      <Corners />
      {ribbon && <span className="set-ribbon" data-testid="set-ribbon">{ribbon}</span>}
      <div className={`relative ${compact ? 'p-2.5' : 'p-3'}`}>
        <div className="flex items-center gap-2.5">
          <span className={`pc-art shrink-0 ${compact ? 'w-11 h-11 text-2xl' : 'w-14 h-14 text-3xl'}`}>
            {art ? <img src={art} alt="" aria-hidden="true" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <span aria-hidden="true">{icon}</span>}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="pc-plate text-[15px] leading-tight px-2 py-0.5 truncate min-w-0">{name}</span>
              <span className="pc-gem" aria-hidden="true" />
            </div>
            {type && <p className="pc-type text-[11px] leading-none mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1"><span>{type[0]}</span><i>{type[1]}</i></p>}
            {badges && <div className="pc-badges flex flex-wrap items-center gap-1 mt-1.5">{badges}</div>}
          </div>
        </div>
        <div className="pc-text text-[17px] leading-snug mt-2.5">{text}</div>
        {fine && <p className="pc-fine text-[14px] leading-snug mt-1" data-testid="fine-print">{fine}</p>}
        {flavor && !compact && <p className="pc-flavor text-[14.5px] leading-snug mt-1.5">{flavor}</p>}
        {children}
        {tag && <div className="flex justify-end mt-2 relative z-[3]">{tag}</div>}
      </div>
      {note && <div className="pc-foot relative px-3 py-2 osd-text text-base leading-snug">{note}</div>}
    </div>
  );
  return onClick
    ? <button type="button" onClick={onClick} className={cls} data-testid={testId} aria-label={ariaLabel}>{body}</button>
    : <div className={cls} data-testid={testId}>{body}</div>;
};

interface PortraitProps {
  kind: CardKind;
  icon: string;
  name: string;
  type: [string, string];
  text?: string;
  flavor?: string;
  /** A wax coin in the corner: what it costs in the Video Store, in seconds. */
  cost?: number;
  width: number;
  small?: boolean;
  shine?: boolean;
  /** The art window's colours. */
  sky?: [string, string];
}

export const PortraitCard: React.FC<PortraitProps> = ({ kind, icon, name, type, text, flavor, cost, width, small, shine, sky }) => (
  <div className={`pcard portrait k-${kind} ${small ? 'small' : ''} ${shine ? 'shine' : ''}`}
    style={{ ['--w' as string]: `${width}px`, ...(sky ? { ['--sky1' as string]: sky[0], ['--sky2' as string]: sky[1] } : {}) }}>
    <div className="pc-face">
      <Corners />
      <div className="relative z-[3] flex items-center gap-[.3em]">
        {cost !== undefined && <span className="pc-coin w-[1.7em] h-[1.7em] text-[.78em]">{cost}<small className="text-[.62em]">s</small></span>}
        <span className="pc-plate flex-1 min-w-0 text-[.82em] leading-[1.05] px-[.4em] py-[.25em] text-center truncate">{name}</span>
        <span className="pc-gem" aria-hidden="true" />
      </div>
      <div className="pc-art h-full min-h-0"><span className="text-[3.1em]" aria-hidden="true">{icon}</span></div>
      <p className="pc-type text-[.58em] flex justify-between items-center border-b border-[#8a6a3466] pb-[.15em]"><span>{type[0]}</span><i>{type[1]}</i></p>
      {text && <p className="pc-text text-[.78em] leading-[1.2]">{text}</p>}
      {flavor && <p className="pc-flavor text-[.66em] leading-[1.2] border-t border-[#8a6a3455] pt-[.25em]">{flavor}</p>}
    </div>
  </div>
);

export default ParchmentRow;
