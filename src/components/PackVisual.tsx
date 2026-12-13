import React from 'react';
import { BrandPackType } from '../types/business';

interface PackVisualProps {
  brandType: BrandPackType;
  packSizeKg: 0.5 | 1;
  customBrandName?: string;
  productName?: string;
  size?: 'sm' | 'lg';
}

export const PACK_STYLE_CONFIG: Record<
  BrandPackType,
  {
    title: string;
    shortTitle: string;
    subtitle: string;
    accentText: string;
    surfaceBg: string;
    surfaceBorder: string;
  }
> = {
  plain: {
    title: 'Plain Packing',
    shortTitle: 'Plain',
    subtitle: 'Clear / Unprinted Pouch',
    accentText: 'text-stone-800',
    surfaceBg: 'bg-[#FAF8F4]',
    surfaceBorder: 'border-[#DCD7CC]',
  },
  named: {
    title: 'Named Pack',
    shortTitle: 'Named',
    subtitle: 'Own Brand Printed Pouch',
    accentText: 'text-amber-800',
    surfaceBg: 'bg-[#FFFBEB]',
    surfaceBorder: 'border-amber-300',
  },
  other_name: {
    title: 'Other Name Pack',
    shortTitle: 'Other Name',
    subtitle: 'Third-Party / Party Label',
    accentText: 'text-stone-900',
    surfaceBg: 'bg-[#F3F1EC]',
    surfaceBorder: 'border-stone-400',
  },
};

export const PackVisual: React.FC<PackVisualProps> = ({
  brandType,
  packSizeKg,
  customBrandName,
  productName,
  size = 'lg',
}) => {
  const isSmall = size === 'sm';
  const w = isSmall ? 56 : 92;
  const h = isSmall ? 70 : 114;

  const displayBrand = customBrandName?.trim()
    ? customBrandName.trim().slice(0, 12)
    : brandType === 'plain'
      ? 'PLAIN'
      : brandType === 'named'
        ? 'NAMED'
        : 'OTHER';

  const palette =
    brandType === 'plain'
      ? {
          body: '#FBF9F4',
          stroke: '#BDB5A6',
          seal: '#E7E1D5',
          band: '#EAE4D8',
          bandText: '#44403C',
          weightBg: '#181614',
          weightText: '#FFFFFF',
          windowFill: '#F3E5C8',
        }
      : brandType === 'named'
        ? {
            body: '#FEF7E0',
            stroke: '#D97706',
            seal: '#FDE68A',
            band: '#D97706',
            bandText: '#FFFFFF',
            weightBg: '#92400E',
            weightText: '#FFFFFF',
            windowFill: '#F59E0B',
          }
        : {
            body: '#221F1D',
            stroke: '#57534E',
            seal: '#38332F',
            band: '#F59E0B',
            bandText: '#181614',
            weightBg: '#FFFFFF',
            weightText: '#181614',
            windowFill: '#44403C',
          };

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 92 114"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none drop-shadow-[0_4px_8px_rgba(24,22,20,0.08)]"
      aria-label={`${PACK_STYLE_CONFIG[brandType].title} ${packSizeKg} kg`}
    >
      {/* Pouch outer silhouette */}
      <path
        d="M12 10C12 6.68629 14.6863 4 18 4H74C77.3137 4 80 6.68629 80 10L84 98C84.2 103.5 79.8 108 74 108H18C12.2 108 7.8 103.5 8 98L12 10Z"
        fill={palette.body}
        stroke={palette.stroke}
        strokeWidth="2"
      />
      {/* Top heat seal strip */}
      <path
        d="M12 10C12 6.68629 14.6863 4 18 4H74C77.3137 4 80 6.68629 80 10V17H12V10Z"
        fill={palette.seal}
      />
      <line x1="12" y1="17" x2="80" y2="17" stroke={palette.stroke} strokeWidth="1.2" strokeDasharray="3 2" />

      {/* Center brand / style band */}
      <rect x="14" y="25" width="64" height="22" rx="4" fill={palette.band} />
      <text
        x="46"
        y="39.5"
        textAnchor="middle"
        fill={palette.bandText}
        fontSize="9.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
        letterSpacing="0.04em"
      >
        {displayBrand.toUpperCase()}
      </text>

      {/* Product window or preview label */}
      <rect
        x="18"
        y="53"
        width="56"
        height="21"
        rx="4"
        fill={palette.windowFill}
        fillOpacity={brandType === 'other_name' ? 0.85 : 0.45}
      />
      <text
        x="46"
        y="66.5"
        textAnchor="middle"
        fill={brandType === 'other_name' ? '#FAF6EE' : '#292524'}
        fontSize="9.5"
        fontWeight="700"
        fontFamily="Bricolage Grotesque, sans-serif"
      >
        {(productName || 'NAMKEEN').slice(0, 10)}
      </text>

      {/* Bold Weight Stamp */}
      <rect x="20" y="80" width="52" height="20" rx="5" fill={palette.weightBg} />
      <text
        x="46"
        y="93.5"
        textAnchor="middle"
        fill={palette.weightText}
        fontSize="11.5"
        fontWeight="800"
        fontFamily="JetBrains Mono, monospace"
      >
        {packSizeKg} KG
      </text>
    </svg>
  );
};
