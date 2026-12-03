import React from 'react';
import GameIcon from './GameIcon';

/**
 * v8.12.0: the one strip every timed arcade game shows: what you've got on the left (score, pot,
 * lane...), the seconds on the right, and a bar under both that drains with the clock. It turns red
 * and pulses under `warnBelow`. Seconds never show as a bare "s" (the display fonts read it as a 5).
 */
const GameHud: React.FC<{ ms: number; total: number; warnBelow: number; children: React.ReactNode; testId?: string }> = ({ ms, total, warnBelow, children, testId }) => {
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
