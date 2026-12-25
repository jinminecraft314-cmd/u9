import React, { useState } from 'react';
import { FROST_LOGO_PATH } from '../data/initialInstances';

interface McAvatarProps {
  mcid: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-6 h-6 rounded-md text-[10px]',
  sm: 'w-8 h-8 rounded-lg text-xs',
  md: 'w-9 h-9 rounded-lg text-xs',
  lg: 'w-11 h-11 rounded-xl text-sm',
};

export const McAvatar: React.FC<McAvatarProps> = ({
  mcid,
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const safeName = mcid.trim() || 'Steve';
  const isSystem = safeName.toLowerCase() === 'frostlauncher';

  if (isSystem) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-gradient-to-br from-sky-500/20 to-blue-600/25 border border-frost-ice/40 flex items-center justify-center shrink-0 select-none overflow-hidden p-1 ${className}`}
      >
        <img
          src={FROST_LOGO_PATH}
          alt="Frostlauncher"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-frost-surface-elevated border border-[var(--frost-border)] flex items-center justify-center font-bold text-[#9AA4B4] shrink-0 select-none ${className}`}
      >
        {safeName.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={`https://mc-heads.net/avatar/${encodeURIComponent(safeName)}/64`}
      alt={safeName}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} bg-frost-surface-elevated object-cover shrink-0 [image-rendering:pixelated] ${className}`}
    />
  );
};
