import React from 'react';
import { GAMEPLAY } from '../config/gameplay';
import { Tile } from '../types';

const COLLECTOR_ICON: Record<string, string> = { chrome: '💿', holo: '✨', static: '📺', rewind: '⏪' };

interface TileProps {
  tile: Tile;
  onClick: () => void;
  /** No longer used for the tile's look (v7.80.0: one signature keycap for every theme); kept so callers needn't change. */
  packTileClass: string;
  /** Position of this tile in a hinted word (1 = first letter), from Carmen Sandiego or Phone-a-Friend. */
  hintOrder?: number;
  isGolden?: boolean;
  /** Boss round: 'dim' if the tile would break the rule, 'glow' if the rule needs it. */
  bossHint?: 'dim' | 'glow' | null;
  /** v7.61.0: part of the hidden power word (lit after tapping the hint chip). */
  powerLit?: boolean;
  /** Bird Box: the tile is face down (letter and points hidden) but can still be played. */
  faceDown?: boolean;
  /** Skill Shot: this is the level's lit tile, and the points it pays (shown on the tile). */
  skillShot?: number;
}

const TileComponent: React.FC<TileProps> = ({ tile, onClick, packTileClass, hintOrder, isGolden, bossHint, faceDown, skillShot, powerLit }) => {
  if (faceDown) {
    return (
      <button
        onPointerDown={e => { if (e.button !== 0) return; e.preventDefault(); if (!tile.isLocked) onClick(); }}
        onClick={e => { e.preventDefault(); if (e.detail === 0 && !tile.isLocked) onClick(); }}
        onContextMenu={e => e.preventDefault()}
        className="tile-3d relative w-full h-full rounded-lg flex items-center justify-center cursor-pointer select-none bg-slate-700 text-slate-400"
        aria-label="Tile, face down"
      >
        <span className="font-display text-2xl leading-none" aria-hidden="true">🙈</span>
      </button>
    );
  }
  const hasMultiplier = tile.multiplier && tile.multiplier > 1;
  const hasTempPoints = tile.tempPoints && tile.tempPoints > 0;
  
  const isSpecialTile = tile.isCombo || tile.isSuper || hasMultiplier;
  // v7.96.3: a Collector's Tile gets its shine on an inner layer, so the clip that keeps the sweep inside
  // the keycap doesn't cut off its frame (Chrome always shines).
  const glimmerClass = isSpecialTile && !tile.collector ? 'glimmer-effect' : '';
  const innerGlimmer = !!tile.collector && (isSpecialTile || tile.collector === 'chrome');

  // Tiles act the moment a finger (or mouse button) goes down. A click only arrives after the
  // finger lifts, and phones drop it if the finger slid a little or pressed a bit long, which made
  // quick taps feel unresponsive.
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (tile.isLocked) return;
    onClick();
  };
  // Pointer taps were already handled on pointer-down; a click with detail 0 comes from the
  // keyboard (Enter/Space) or a script, so it still works for them.
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (e.detail !== 0 || tile.isLocked) return;
    onClick();
  };
  
  const tileStyle = isGolden
    ? 'golden-tile'
    : tile.collector || tile.wild
    ? 'tile-key'
    : tile.isCombo
    ? 'bg-green-500 text-white'
    : (tile.isSuper || (hasMultiplier && tile.multiplier === 4 && !tile.isGem)
        ? 'bg-red-600 text-white' 
        : (hasMultiplier
            ? (tile.isGem ? 'bg-gradient-to-br from-cyan-300 to-teal-600 text-crt-900' : 'bg-purple-600 text-white')
            : (hasTempPoints 
                ? 'bg-amber-400 text-slate-900 animate-pulse' 
                : 'tile-key')));
  
  const isSuperLook = tile.isSuper || (hasMultiplier && tile.multiplier === 4 && !tile.isGem);


  return (
    <button
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onContextMenu={e => e.preventDefault()}
      disabled={tile.isLocked}
      className={`tile-3d relative w-full h-full rounded-lg flex items-center justify-center cursor-pointer select-none ${tileStyle} ${glimmerClass} ${tile.isLocked ? 'opacity-50 cursor-not-allowed' : ''} ${powerLit ? 'power-tile-glow' : bossHint === 'dim' ? 'boss-tile-dim' : bossHint === 'glow' ? 'boss-tile-glow' : ''}`}
      aria-label={`Tile ${tile.letter} with ${tile.tempPoints ?? tile.points} points${hintOrder ? `, hint letter ${hintOrder}` : ''}${isGolden ? ', Golden Tile' : ''}${skillShot ? `, Skill Shot tile: use it in this word for ${skillShot} points` : ''}${tile.isGem ? `, gem x${tile.multiplier}` : ''}${tile.wild ? `, wild tile${tile.letter === '?' ? ': tap to pick its letter' : ''}` : ''}${tile.collector ? `, ${tile.collector} Collector's Tile${tile.collector === 'static' && tile.letter === '?' ? ': tap to pick its letter' : ''}` : ''}${tile.isLocked ? ' (locked for this turn)' : ''}${bossHint === 'dim' ? ', breaks the boss rule' : bossHint === 'glow' ? ', the boss rule needs this tile' : ''}${powerLit ? ', part of the hidden power word' : ''}`}
    >
      {/* v7.80.0: the dished face of the keycap (cream on plain tiles, a soft see-through dish on special ones). */}
      {!isGolden && <span className="tile-face" aria-hidden="true" />}
      {innerGlimmer && <span className="tile-overlay glimmer-effect" aria-hidden="true" />}
      {/* Rings and glows are overlays: the tile's own box-shadow is its 3D edge. */}
      {isSuperLook && <span className="tile-overlay ring-4 ring-red-400 animate-pulse" aria-hidden="true" />}
      {isGolden && (
        <span className="absolute top-0.5 left-1 z-20 text-[11px] font-extrabold leading-none px-1 py-0.5 rounded-full bg-[#3b2300] text-[#ffd23f] shadow-md" aria-hidden="true">
          ★x{GAMEPLAY.goldenRound.tileMultiplier}
        </span>
      )}
      {hintOrder !== undefined && (
        <>
          <span className={`tile-overlay ring-4 ${hintOrder === 1 ? 'ring-neon-red' : 'ring-neon-cyan'} animate-pulse`} aria-hidden="true" />
          <span className={`absolute -top-2 -left-2 z-20 w-6 h-6 rounded-full font-osd text-lg leading-6 text-center shadow-md ${hintOrder === 1 ? 'bg-neon-red text-white' : 'bg-neon-cyan text-crt-900'}`} aria-hidden="true">
            {hintOrder}
          </span>
        </>
      )}
      <span className={`tile-letter relative z-10 -mt-0.5 font-tile font-extrabold leading-none ${tile.letter.length > 2 ? 'text-base' : tile.letter.length > 1 ? 'text-xl' : 'text-[1.7rem]'}`}>{tile.letter}</span>
      <span className="absolute bottom-0.5 right-1 font-osd text-sm leading-none z-10">{tile.tempPoints ?? tile.points}</span>
      {(tile.isSuper || (hasMultiplier && tile.multiplier === 4 && !tile.isGem)) && (
        <span className="absolute top-0 left-1 text-xs font-extrabold z-10 text-white bg-red-700/80 rounded-full px-1 py-0.5 leading-none shadow-md">
          4X
        </span>
      )}
      {hasMultiplier && !tile.isSuper && (tile.multiplier !== 4 || tile.isGem) && (
        // v7.66.1: gems use the same small corner pill as x2 tiles (the wider "💎x3" pill covered the
        // letter), with a tiny 💎 in the other corner. Every gem looks the same, x4 included.
        <span className={`absolute top-0.5 right-0.5 text-[10px] font-extrabold z-10 text-white rounded-full px-1 py-px leading-none ${tile.isGem ? 'bg-teal-900/90' : 'bg-purple-700'}`}>
          x{tile.multiplier}
        </span>
      )}
      {tile.isGem && !tile.isSuper && <span className="absolute top-0.5 left-0.5 text-[10px] z-10 leading-none" aria-hidden="true">💎</span>}
      {/* v7.96.0: a Collector's Tile wears its icon in the corner; v7.96.3: and a frame of its own (collector-*). */}
      {/* v8.9.0: JOKER's wild tile wears a 🃏 and a purple-and-green frame of its own. */}
      {tile.wild && <><span className="absolute top-0.5 left-0.5 text-[10px] z-10 leading-none" aria-hidden="true">🃏</span><span className="collector-frame-glow collector-wild" aria-hidden="true" /><span className="collector-frame collector-wild" aria-hidden="true" data-testid="wild-frame" /></>}
      {tile.collector && <span className="absolute top-0.5 left-0.5 text-[10px] z-10 leading-none" aria-hidden="true">{COLLECTOR_ICON[tile.collector]}</span>}
      {tile.collector && <><span className={`collector-frame-glow collector-${tile.collector}`} aria-hidden="true" /><span className={`collector-frame collector-${tile.collector}`} aria-hidden="true" data-testid="collector-frame" /></>}
      {skillShot && (
        <>
          <span className="tile-overlay ring-4 ring-neon-pink animate-pulse" aria-hidden="true" />
          <span className="absolute -top-2.5 -right-2 z-20 px-1.5 py-0.5 rounded-full bg-neon-pink text-white font-extrabold text-xs leading-none shadow-md animate-bounce" aria-hidden="true">🎯+{skillShot}</span>
        </>
      )}
      {tile.isDuplicate && (
        <span className="absolute top-0 left-1 text-xs font-bold text-slate-900 z-10">🪝</span>
      )}
      {tile.isLocked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-lg">
          <span className="text-3xl" role="img" aria-label="Locked">🔒</span>
        </div>
      )}
    </button>
  );
};

export default TileComponent;