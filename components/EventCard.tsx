import React from 'react';

// v7.105.0 (the owner's design, the "Word Nerd Event Cards" artifact): every pop-up is a real card on the table.
// A metal frame whose colour says what kind of card it is, a leather face with filigree corners, a carved title, an
// art window that shows the card's subject and grows to fill the screen, the key number on a plaque (or a ribbon)
// over the art, the words on parchment, and the action at the bottom inside the card. The card sits a little in
// from the screen edge, so its frame is always fully visible on a rounded phone.

/** gold = an event, bronze = a bonus, ice = time, green = a gain, red = a loss, pink = a gamble or a secret,
 *  arcane = how something works, teal = a gem or a tile. */
export type EventTheme = 'gold' | 'bronze' | 'ice' | 'green' | 'red' | 'pink' | 'arcane' | 'teal';

const Corner: React.FC<{ at: string }> = ({ at }) => (
  <svg className={`ev-cn ${at}`} viewBox="0 0 24 24" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M2 20V7q0-5 5-5h13" /><path d="M5 15q1-8 10-10" /><path d="M8 11q3 0 3-3" /></g>
    <circle cx="5" cy="5" r="1.6" fill="currentColor" /><circle cx="20" cy="2" r="1" fill="currentColor" /><circle cx="2" cy="20" r="1" fill="currentColor" />
  </svg>
);

interface EventCardProps {
  theme: EventTheme;
  /** Small line over the title: what kind of card this is ("PowerPlay · Everybody Chill", "Chain bonus"). */
  kicker?: React.ReactNode;
  title: React.ReactNode;
  /** What sits in the art window: an emoji (shown big) or any element (a tile, a row of ducks). */
  hero?: React.ReactNode;
  /** The key number on a plaque over the art: "+444 points", "10 sec on ice". */
  stat?: { value: React.ReactNode; label?: string };
  /** The words, on parchment. */
  children?: React.ReactNode;
  /** Extra lines under the parchment (a badge earned, a warning). */
  extra?: React.ReactNode;
  /** The buttons. */
  actions: React.ReactNode;
  /** Accessible name for the dialog. */
  label: string;
  testId?: string;
  /** A smaller art window, for cards with a lot to read. */
  compactArt?: boolean;
}

const EventCard: React.FC<EventCardProps> = ({ theme, kicker, title, hero, stat, children, extra, actions, label, testId, compactArt }) => (
  <div className="absolute inset-0 z-50 flex items-center justify-center bg-crt-950/90 backdrop-blur-sm p-3 sm:p-6 animate-fade-in" role="dialog" aria-modal="true" aria-label={label}>
    <div className={`ev ev-${theme} level-stage-in`} data-testid={testId}>
      <div className="ev-in">
        <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
        <div className="ev-head">
          {kicker && <p className="ev-kicker">{kicker}</p>}
          <h2 className="ev-title carved-title">{title}</h2>
          <span className="carved-rule ev-rule" aria-hidden="true" />
        </div>
        {(hero || stat) && (
          <div className={`ev-art ev-scene-${theme} ${compactArt ? 'ev-art-compact' : ''}`}>
            {typeof hero === 'string' ? <span className="ev-hero" aria-hidden="true">{hero}</span> : hero}
            {stat && <div className="ev-stat"><b>{stat.value}</b>{stat.label && <span>{stat.label}</span>}</div>}
          </div>
        )}
        {children && <div className="ev-body parchment-panel">{children}</div>}
        {extra && <div className="ev-extra">{extra}</div>}
        <div className="ev-foot">{actions}</div>
      </div>
    </div>
  </div>
);

export default EventCard;

/**
 * v7.106.0: the same card frame for game cards (gambles, arcade games): the frame, corners and carved title, then the
 * game itself as the centrepiece. Children sit in a centred column; `.ev-art` and `.ev-body` work inside it too.
 */
export const EventFrame: React.FC<{ theme: EventTheme; kicker?: React.ReactNode; title: React.ReactNode; label: string; testId?: string; z?: string; children: React.ReactNode }> = ({ theme, kicker, title, label, testId, z = 'z-50', children }) => (
  <div className={`absolute inset-0 ${z} flex items-center justify-center bg-crt-950/90 backdrop-blur-sm p-3 sm:p-6 animate-fade-in`} role="dialog" aria-modal="true" aria-label={label}>
    <div className={`ev ev-${theme} level-stage-in`} data-testid={testId}>
      <div className="ev-in">
        <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
        <div className="ev-head">
          {kicker && <p className="ev-kicker">{kicker}</p>}
          <h2 className="ev-title carved-title">{title}</h2>
          <span className="carved-rule ev-rule" aria-hidden="true" />
        </div>
        <div className="ev-content">{children}</div>
      </div>
    </div>
  </div>
);

/** Rule chips for a game card: what each thing is worth at a glance. */
export const EventChips: React.FC<{ chips: { icon: string; value: string; label: string; tone?: 'good' | 'bad' | 'info' }[] }> = ({ chips }) => (
  <div className="ev-chips" style={{ gridTemplateColumns: `repeat(${chips.length}, minmax(0, 1fr))` }}>
    {chips.map((c, i) => <div key={i} className="ev-chip"><em aria-hidden="true">{c.icon}</em><b className={`ev-tone-${c.tone ?? 'info'}`}>{c.value}</b><span>{c.label}</span></div>)}
  </div>
);

/** Icon rows for a list of rules inside the parchment ("⏱ 30 seconds: your clock waits"). */
export const EventRows: React.FC<{ rows: { icon: string; text: React.ReactNode }[] }> = ({ rows }) => (
  <div className="ev-rows">
    {rows.map((r, i) => <div key={i}><i aria-hidden="true">{r.icon}</i><span>{r.text}</span></div>)}
  </div>
);
