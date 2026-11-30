// Your own locker (v7.110.0): wear a sticker by your name, and share a picture of the door.
import React, { useState } from 'react';
import LockerView from './Locker';
import { myLocker } from '../services/lockerData';
import { equipCosmetic } from '../services/progression';
import { shareLocker } from '../services/shareLocker';
import { showToast } from '../services/toast';

const MyLocker: React.FC<{ onClose: () => void; onChanged?: () => void }> = ({ onClose, onChanged }) => {
  const [locker, setLocker] = useState(myLocker);
  return (
    <LockerView
      locker={locker}
      onClose={onClose}
      onWear={badge => {
        equipCosmetic('badge', badge);
        setLocker(myLocker());
        onChanged?.();
        showToast(badge ? '✨ Wearing it by your name' : 'Took it off');
      }}
      onShare={async year => {
        const root = document.querySelector('[data-testid="locker-view"] [data-testid="locker"]') as HTMLElement | null;
        if (!root) return;
        showToast('📸 Making your picture…', 1500);
        const done = await shareLocker(root, locker.name, locker.flair.length, locker.bling.length, year);
        if (done === 'saved') showToast('📥 Saved a picture of your locker', 2500);
        if (done === 'failed') showToast("Couldn't make the picture", 2500);
      }}
    />
  );
};

export default MyLocker;
