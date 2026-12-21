import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'boxed' | 'bare';
  className?: string;
}

const BOXED_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-lg p-1',
  sm: 'w-10 h-10 rounded-xl p-1',
  md: 'w-12 h-12 rounded-xl p-1.5',
  lg: 'w-20 h-16 sm:w-24 sm:h-16 rounded-2xl p-2',
  xl: 'w-28 h-20 rounded-2xl p-2.5',
};

const BARE_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 w-auto',
  sm: 'h-9 w-auto',
  md: 'h-11 w-auto',
  lg: 'h-14 sm:h-16 w-auto',
  xl: 'h-20 w-auto',
};

export const MS_LOGO_SRC = '/assets/aistudio/LS20261221194913_8c9984b8.png';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'boxed',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  if (variant === 'bare') {
    if (imgError) {
      return (
        <span
          className={`font-display font-bold text-[#F5D042] tracking-tight text-xl select-none shrink-0 ${className}`}
        >
          MS
        </span>
      );
    }
    return (
      <img
        src={MS_LOGO_SRC}
        alt="MS Namkeen"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${BARE_SIZE_CLASSES[size]} object-contain select-none shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.22)] ${className}`}
      />
    );
  }

  return (
    <div
      className={`${BOXED_SIZE_CLASSES[size]} bg-gradient-to-br from-[#2B0854] via-[#220644] to-[#16032E] border border-[#F5D042]/35 flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(37,8,71,0.18)] overflow-hidden ${className}`}
    >
      {!imgError ? (
        <img
          src={MS_LOGO_SRC}
          alt="MS Namkeen"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain select-none"
        />
      ) : (
        <span className="font-display font-bold text-[#F5D042] tracking-tight text-sm">
          MS
        </span>
      )}
    </div>
  );
};
