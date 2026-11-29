import React from 'react';

/** Dedicated title-screen illustration, independent of the gameplay sprite rig. */
export const HomeRiderArt: React.FC<{ className?: string }> = ({ className = 'home-rider-image' }) => (
  <img
    src={new URL('./assets/art/home/arash-17-jump.webp', document.baseURI).href}
    className={className}
    alt="آرش با موتور فیروزه‌ای شمارهٔ ۱۷ در حال پرش"
    draggable={false}
    decoding="async"
  />
);
