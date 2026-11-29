import React from 'react';

// v7.101.0 (the owner's design, "Game Night"): the candlelit tabletop behind the start and menu screens.
// Oak planks, a soft candle glow near the top and dark edges. It replaced the v7.90 arcade-cabinet sky.
// It sits behind the screen's content (z-index -1 inside the app frame); the glow holds still with reduced motion.
const TableBackdrop: React.FC = () => (
  <div className="table-backdrop" aria-hidden="true" data-testid="table-backdrop"><div className="candle" /></div>
);

export default TableBackdrop;
