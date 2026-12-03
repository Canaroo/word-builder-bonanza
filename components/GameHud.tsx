import React from 'react';
import GameIcon from './GameIcon';

/**
 * v8.12.0: the one strip every timed arcade game shows: what you've got on the left (score, pot,
 * lane...), the seconds on the right, and a bar under both that drains with the clock. It turns red
 * and pulses under `warnBelow`. Seconds never show as a bare "s" (the display fonts read it as a 5).
 * v8.13.0: without `ms` it's a status strip for games with turns instead of a clock ("ROUND 2 OF 3"
 * on the left, `right` on the right).
 */
const GameHud: React.FC<{ ms?: number; total?: number; warnBelow?: number; right?: React.ReactNode; children: React.ReactNode; testId?: string }> = ({ ms, total = 1, warnBelow = 0, right, children, testId }) => {
  if (ms === undefined) {
    return (
      <div className="game-hud gh-static" data-testid={testId ?? 'game-hud'}>
        <div className="gh-main">{children}</div>
        {right !== undefined && <span className="gh-right">{right}</span>}
      </div>
    );
  }
  const n = Math.ceil(Math.max(0, ms) / 1000);
  const warn = ms < warnBelow;
  const pct = Math.max(0, Math.min(100, (ms / total) * 100));
  return (
    <div className={`game-hud ${warn ? 'gh-warn' : ''}`} data-testid={testId ?? 'game-hud'}>
      <div className="gh-main">{children}</div>
      <span className="gh-time" role="timer" aria-label={`${n} ${n === 1 ? 'second' : 'seconds'} left`}>
        <GameIcon name="hourglass" className="gh-glass" />
        <b>{n}</b><i>sec</i>
      </span>
      <span className="gh-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
    </div>
  );
};

export default GameHud;
