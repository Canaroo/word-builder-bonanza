import React from 'react';

/**
 * The big picture in a card's art window: the emoji, drawn in Noto (fonts/wn-emoji.css, v8.19.0) on every phone.
 * v8.18.0 swapped in game-icons.net drawings on brass medallions; the owner preferred Noto's art.
 */
const HeroArt: React.FC<{ emoji?: string; className?: string }> = ({ emoji, className = '' }) => (
  <span className={`ev-hero ${className}`} aria-hidden="true">{emoji}</span>
);

export default HeroArt;
