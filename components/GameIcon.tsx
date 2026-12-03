import React from 'react';
import { GAME_ICONS, GameIconName } from '../data/gameIcons';

/**
 * v8.12.0: an icon from game-icons.net (CC BY 3.0, credited in How to Play), drawn in the text colour.
 * Pass `label` when the icon means something on its own; without it the icon is decorative.
 */
const GameIcon: React.FC<{ name: GameIconName; size?: number | string; className?: string; label?: string }> = ({ name, size = '1em', className = '', label }) => (
  <svg viewBox="0 0 512 512" width={size} height={size} className={`game-icon inline-block shrink-0 ${className}`}
    role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    dangerouslySetInnerHTML={{ __html: GAME_ICONS[name] }} />
);

export default GameIcon;
