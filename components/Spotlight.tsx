import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { storage, STORAGE_KEYS } from '../services/storage';
import { playerKey } from '../services/players';
import { DEEP_BLUE } from '../config/gameplay';

/**
 * v8.23.0 (the owner's ask: players didn't see Deep Blue's PLAY IT button when it first showed up).
 * The first time a player meets a board element that needs a tap, the board pauses for a moment: the rest
 * of the screen darkens, a brass ring closes in on the element, and a short label says what it is and what
 * to do. After SPOTLIGHT_MS it lets go and play goes on. Once per player for each element.
 *
 * Any element joins by carrying `data-spotlight="<key>"` with an entry in SPOTLIGHTS below.
 */
export const SPOTLIGHT_MS = 1600;

export interface SpotlightInfo { icon: string; title: string; text: string }
export const SPOTLIGHTS: Record<string, SpotlightInfo> = {
  pocket: { icon: '⚡', title: 'YOUR POWERPLAY', text: 'It waits here until you need it. Tap ▶ USE to fire it.' },
  deepBlue: { icon: '♟️', title: 'DEEP BLUE', text: `The chess computer plays for you: tap PLAY IT and it spells your longest word. ${DEEP_BLUE.uses} uses, then it breaks.` },
  click: { icon: '⏯️', title: 'CLICK', text: 'Tap PAUSE to stop your clock for a few seconds. Once per level.' },
  hold: { icon: '🧲', title: 'HOLD THAT THOUGHT', text: 'Tap HOLD, then a tile, to save that tile for a later hand.' },
  piggy: { icon: '🐷', title: "HAMM'S PIGGY BANK", text: 'Press and hold here to smash him and cash out. Do it before the clock runs out.' },
  jenga: { icon: '🧱', title: 'JENGA!', text: 'Press and hold here to cash out before the tower topples.' },
  'notice-power': { icon: '⚡', title: 'POWER WORD CLUE', text: 'Your clue lives here. Tap it to light up the tiles or read more.' },
  'notice-skill': { icon: '🎯', title: 'SKILL SHOT', text: 'Use the lit tile in your next word for bonus points.' },
};

const seenKey = () => playerKey(STORAGE_KEYS.spotlightSeen);
export const spotlightSeen = (): string[] => storage.getJSON<string[]>(seenKey(), []) ?? [];
export const markSpotlightSeen = (key: string) => {
  const seen = spotlightSeen();
  if (!seen.includes(key)) storage.setJSON(seenKey(), [...seen, key]);
};

/** The first element on screen with a spotlight this player hasn't had yet. */
export const nextSpotlight = (root: ParentNode, seen: readonly string[]): { key: string; el: HTMLElement } | null => {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-spotlight]'))) {
    const key = el.dataset.spotlight ?? '';
    if (!SPOTLIGHTS[key] || seen.includes(key)) continue;
    const r = el.getBoundingClientRect();
    // jsdom has no layout, so a zero rect only counts as hidden in a real browser.
    if (typeof window !== 'undefined' && 'ResizeObserver' in window && (r.width === 0 || r.height === 0)) continue;
    return { key, el };
  }
  return null;
};

type Spot = { key: string; rect: { top: number; left: number; width: number; height: number } };

/**
 * Watches the board while it's free (no pop-up, not paused) and spotlights a new element. `onActive` tells
 * the game to hold the clock while it shows.
 */
export const Spotlight: React.FC<{ blocked: boolean; onActive?: (on: boolean) => void }> = ({ blocked, onActive }) => {
  const [spot, setSpot] = useState<Spot | null>(null);
  const firstSeen = useRef<Record<string, number>>({});
  useEffect(() => {
    if (blocked || spot) return;
    const check = () => {
      const found = nextSpotlight(document, spotlightSeen());
      if (!found) return;
      // Wait until it has been on screen for a moment, so it has finished sliding or popping in.
      const now = Date.now();
      const since = firstSeen.current[found.key] ??= now;
      if (now - since < 350) return;
      const r = found.el.getBoundingClientRect();
      markSpotlightSeen(found.key);
      setSpot({ key: found.key, rect: { top: r.top, left: r.left, width: r.width, height: r.height } });
    };
    check();
    const iv = setInterval(check, 200);
    return () => clearInterval(iv);
  }, [blocked, spot]);
  useEffect(() => {
    if (!spot) return;
    onActive?.(true);
    const t = setTimeout(() => setSpot(null), SPOTLIGHT_MS);
    return () => { clearTimeout(t); onActive?.(false); };
  }, [spot]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!spot || typeof document === 'undefined') return null;
  const info = SPOTLIGHTS[spot.key];
  const pad = 6;
  const { top, left, width, height } = spot.rect;
  const vh = window.innerHeight;
  const below = top + height / 2 < vh * 0.55;
  return createPortal(
    <div className="spot-layer" data-testid="spotlight" data-key={spot.key} role="status" aria-live="assertive"
      aria-label={`New: ${info.title}. ${info.text}`} onPointerDown={e => { e.preventDefault(); e.stopPropagation(); }}>
      <div className="spot-hole" style={{ top: top - pad, left: left - pad, width: width + pad * 2, height: height + pad * 2 }} aria-hidden="true">
        <span className="spot-ring" />
      </div>
      <div className="spot-label" style={below ? { top: top + height + pad + 12 } : { bottom: vh - top + pad + 12 }}>
        <div className="spot-kicker">✨ NEW · <span aria-hidden="true">{info.icon}</span> {info.title}</div>
        <div className="spot-text">{info.text}</div>
        <div className="spot-bar"><span style={{ animationDuration: `${SPOTLIGHT_MS}ms` }} /></div>
      </div>
    </div>,
    document.body,
  );
};
