import React from 'react';
import GameIcon from './GameIcon';
import type { GameIconName } from '../data/gameIcons';
import { iconForEmoji } from '../data/heroIcons';

/**
 * v8.18.0: the big picture in a card's art window. A drawn game-icons.net icon (engraved brass on a dark medallion)
 * when there is one, either passed in or looked up from the emoji; otherwise the emoji, as before.
 */
const HeroArt: React.FC<{ emoji?: string; icon?: GameIconName; className?: string }> = ({ emoji, icon, className = '' }) => {
  const name = icon ?? iconForEmoji(emoji);
  if (!name) return <span className={`ev-hero ${className}`} aria-hidden="true">{emoji}</span>;
  return (
    <span className={`ev-hero ev-hero-drawn ${className}`} aria-hidden="true" data-icon={name}>
      <GameIcon name={name} size="100%" />
    </span>
  );
};

export default HeroArt;
