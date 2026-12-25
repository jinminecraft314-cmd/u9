import React, { useEffect, useState } from 'react';
import { Package, Snowflake } from 'lucide-react';
import type { IconPreset } from '../types/launcher';
import { FROST_LOGO_PATH } from '../data/initialInstances';

interface InstanceIconProps {
  preset?: IconPreset;
  customSrc?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-xl',
  xl: 'w-full aspect-square rounded-xl',
};

/**
 * Clean minimal icon renderer: uses custom uploaded image when provided,
 * otherwise the Frost snowflake logo (removes cheesy clipart preset SVGs).
 */
export const InstanceIcon: React.FC<InstanceIconProps> = ({
  customSrc,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [customSrc]);

  const baseClass = `${SIZE_MAP[size]} overflow-hidden flex items-center justify-center shrink-0 select-none ${className}`;

  if (customSrc && !imgFailed) {
    return (
      <div className={`${baseClass} bg-[#0E1117] border border-white/10`}>
        <img
          src={customSrc}
          alt="Instance icon"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (logoFailed) {
    return (
      <div className={`${baseClass} bg-[#0E1117] border border-frost-ice/25 text-frost-ice`}>
        <Snowflake className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <div className={`${baseClass} bg-[#0E1117] border border-frost-ice/20`}>
      <img
        src={FROST_LOGO_PATH}
        alt="Frost Launcher"
        referrerPolicy="no-referrer"
        onError={() => setLogoFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

interface ModIconProps {
  src?: string;
  alt: string;
  className?: string;
}

export const ModIcon: React.FC<ModIconProps> = ({
  src,
  alt,
  className = 'w-10 h-10 rounded-lg',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-[#1A2433] border border-frost-ice/15 flex items-center justify-center text-frost-ice/70 shrink-0`}
      >
        <Package className="w-5 h-5" />
      </div>
    );
  }

  const isDataUrl = src.startsWith('data:');
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-[#1A2433] border border-white/10 shrink-0 ${
        isDataUrl ? '[image-rendering:pixelated]' : ''
      }`}
    />
  );
};
