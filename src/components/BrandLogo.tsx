import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-20 h-14 sm:w-24 sm:h-16 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`${SIZE_CLASSES[size]} bg-[#2B0854] border border-amber-400/35 overflow-hidden flex items-center justify-center shrink-0 shadow-sm ${className}`}
    >
      {!imgError ? (
        <img
          src="/assets/aistudio/IMG_20261028_123220_4f483f24.png"
          alt="MS Namkeen Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-left scale-[1.04]"
        />
      ) : (
        <span className="font-display font-bold text-amber-300 tracking-tight text-sm">
          MS
        </span>
      )}
    </div>
  );
};
