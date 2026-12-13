import React from 'react';

// v7.101.0 (the owner's design, "Game Night"): the start screen's logo. WORD NERD is spelled in the game's
// keycap tiles on a wooden rack. v7.102.1 (the owner's ask): both words are the biggest thing on the screen, and the
// framed word board (with its 3W/2L squares) is gone. v8.26.0 (the owner's call): the fan of charm cards behind the
// rack is gone too, to calm the start screen.

const LETTERS: [string, number][][] = [[['W', 4], ['O', 1], ['R', 1], ['D', 2]], [['N', 1], ['E', 1], ['R', 1], ['D', 2]]];

const LogoRack: React.FC = () => (
  <div className="relative w-full flex flex-col items-center" data-testid="logo-rack">
    <h1 className="sr-only">Word Nerd</h1>
    <div className="logo-rack" aria-hidden="true">
      {LETTERS.map((row, r) => (
        <div key={r} className="flex gap-[5px] justify-center">
          {row.map(([ch, pts], i) => <span key={i} className={`rack-tile ${r === 0 ? 'rack-word' : 'rack-nerd'}`}><i>{ch}</i><sub>{pts}</sub></span>)}
        </div>
      ))}
    </div>
  </div>
);

export default LogoRack;
