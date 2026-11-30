import React from 'react';
import { POWER_PLAY_VALUES } from '../config/gameplay';
import { boardGoldSquare } from '../services/rules';
import type { Tile } from '../types';

// 🎲 Board Game Night (v8.5.0, the owner's pick of the Hot Spots idea). While it runs, the word row is
// a board of 8 squares filled from the left: the gold square pays for its letter's points, the ★ square
// doubles a word that reaches it (scored in calculateScore and completeSubmission).

const B = POWER_PLAY_VALUES.boardGameNight;
const SQUARES = 8;

const Mark: React.FC<{ square: number }> = ({ square }) =>
  square === B.goldSquare ? (
    <span className="bgn-mark bgn-mark-gold"><span className="bgn-mark-icon">◆</span>+{B.goldPerPoint}/PT</span>
  ) : square === B.starSquare ? (
    <span className="bgn-mark bgn-mark-star"><span className="bgn-mark-icon">★</span>{B.starMultiplier}× WORD</span>
  ) : null;

const squareClass = (square: number) =>
  `bgn-square ${square === B.goldSquare ? 'bgn-gold' : ''} ${square === B.starSquare ? 'bgn-star' : ''}`;

/** The small board drawn in the explainer card's art window. */
export const BoardPreview: React.FC = () => (
  <div className="bgn-board bgn-preview" aria-hidden="true">
    {Array.from({ length: SQUARES }, (_, i) => (
      <div key={i} className={squareClass(i + 1)}><Mark square={i + 1} /></div>
    ))}
  </div>
);

export interface BoardRowProps {
  placed: { tile: Tile; index: number }[];
  wordsLeft: number;
  level: number;
  renderTile: (item: { tile: Tile; index: number }) => React.ReactNode;
}

/** The stage's word row while Board Game Night runs: 8 fixed squares, filled from the left. */
export const BoardRow: React.FC<BoardRowProps> = ({ placed, wordsLeft, level, renderTile }) => {
  const gold = boardGoldSquare(placed.map(p => p.tile), level);
  const next = placed.length + 1;
  return (
    <div className="w-full flex flex-col items-center gap-1" data-testid="board-game-night-row">
      <p className="bgn-head" data-testid="board-words-left">🎲 BOARD GAME NIGHT · {wordsLeft} {wordsLeft === 1 ? 'WORD' : 'WORDS'} LEFT</p>
      <div className="bgn-board" role="group" aria-label={`Board Game Night board. Square ${B.goldSquare} is gold, square ${B.starSquare} doubles the word.`}>
        {Array.from({ length: SQUARES }, (_, i) => {
          const square = i + 1;
          const item = placed[i];
          return (
            <div key={square} className={`${squareClass(square)} ${square === next ? 'bgn-next' : ''}`} data-square={square}>
              {item ? (
                <div className="tile-land w-full h-full">{renderTile(item)}</div>
              ) : <Mark square={square} />}
              {item && square === B.goldSquare && gold && gold.points > 0 && (
                <span className="bgn-chip bgn-chip-gold" data-testid="board-gold-chip">+{gold.points}</span>
              )}
              {item && square === B.starSquare && <span className="bgn-chip bgn-chip-star" data-testid="board-star-chip">{B.starMultiplier}× WORD</span>}
              <span className="bgn-num" aria-hidden="true">{square}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
