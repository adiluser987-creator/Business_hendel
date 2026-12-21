import React from 'react';
import { BrandPackType } from '../types/business';

interface PackVisualProps {
  /** Dynamic owner-defined pouch color (hex). Takes priority over legacy brandType. */
  color?: string;
  /** Dynamic owner-defined packet name. */
  packName?: string;
  /** Legacy fallback pack style */
  brandType?: BrandPackType;
  packSizeKg: 0.5 | 1;
  customBrandName?: string;
  productName?: string;
  size?: 'xs' | 'sm' | 'lg';
}

export const MASTER_PACK_COLOR_SWATCHES = [
  { name: 'Royal Plum', hex: '#2B0854' },
  { name: 'Marigold Gold', hex: '#D97706' },
  { name: 'Chili Red', hex: '#DC2626' },
  { name: 'Emerald Green', hex: '#059669' },
  { name: 'Ocean Blue', hex: '#2563EB' },
  { name: 'Saffron Orange', hex: '#EA580C' },
  { name: 'Magenta Pink', hex: '#DB2777' },
  { name: 'Teal', hex: '#0D9488' },
  { name: 'Charcoal Black', hex: '#1F2937' },
  { name: 'Warm Kraft', hex: '#854D0E' },
  { name: 'Clear Silver', hex: '#64748B' },
  { name: 'Lemon Yellow', hex: '#CA8A04' },
];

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

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  return null;
}

function mixWithWhite(hex: string, ratio: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return '#F8FAFC';
  const r = Math.round(rgb.r + (255 - rgb.r) * ratio);
  const g = Math.round(rgb.g + (255 - rgb.g) * ratio);
  const b = Math.round(rgb.b + (255 - rgb.b) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

function isLightColor(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.65;
}

export const PackVisual: React.FC<PackVisualProps> = ({
  color,
  packName,
  brandType = 'named',
  packSizeKg,
  customBrandName,
  productName,
  size = 'lg',
}) => {
  const w = size === 'xs' ? 38 : size === 'sm' ? 54 : 88;
  const h = size === 'xs' ? 48 : size === 'sm' ? 68 : 110;

  const resolvedHex =
    color ||
    (brandType === 'plain' ? '#64748B' : brandType === 'other_name' ? '#2B0854' : '#D97706');

  const displayBrand = (packName || customBrandName || '').trim()
    ? (packName || customBrandName || '').trim().slice(0, 12)
    : brandType === 'plain'
      ? 'PLAIN'
      : brandType === 'named'
        ? 'PACK'
        : 'CUSTOM';

  const bandLight = isLightColor(resolvedHex);
  const palette = {
    body: mixWithWhite(resolvedHex, 0.88),
    stroke: resolvedHex,
    seal: mixWithWhite(resolvedHex, 0.72),
    band: resolvedHex,
    bandText: bandLight ? '#1C1917' : '#FFFFFF',
    weightBg: '#181614',
    weightText: '#FFFFFF',
    windowFill: mixWithWhite(resolvedHex, 0.8),
  };

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 92 114"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none drop-shadow-[0_3px_7px_rgba(24,22,20,0.09)]"
      aria-label={`${displayBrand} ${packSizeKg} kg`}
    >
      {/* Pouch outer silhouette */}
      <path
        d="M12 10C12 6.68629 14.6863 4 18 4H74C77.3137 4 80 6.68629 80 10L84 98C84.2 103.5 79.8 108 74 108H18C12.2 108 7.8 103.5 8 98L12 10Z"
        fill={palette.body}
        stroke={palette.stroke}
        strokeWidth="2.2"
      />
      {/* Top heat seal strip */}
      <path
        d="M12 10C12 6.68629 14.6863 4 18 4H74C77.3137 4 80 6.68629 80 10V17H12V10Z"
        fill={palette.seal}
      />
      <line x1="12" y1="17" x2="80" y2="17" stroke={palette.stroke} strokeWidth="1.2" strokeDasharray="3 2" />

      {/* Center brand / master pack band */}
      <rect x="14" y="25" width="64" height="23" rx="4.5" fill={palette.band} />
      <text
        x="46"
        y="40"
        textAnchor="middle"
        fill={palette.bandText}
        fontSize="9.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
        letterSpacing="0.03em"
      >
        {displayBrand.toUpperCase()}
      </text>

      {/* Product window */}
      <rect
        x="18"
        y="54"
        width="56"
        height="21"
        rx="4"
        fill={palette.windowFill}
      />
      <text
        x="46"
        y="67.5"
        textAnchor="middle"
        fill="#1C1917"
        fontSize="9.5"
        fontWeight="700"
        fontFamily="Bricolage Grotesque, sans-serif"
      >
        {(productName || 'NAMKEEN').slice(0, 10)}
      </text>

      {/* Bold Weight Stamp */}
      <rect x="20" y="81" width="52" height="19" rx="5" fill={palette.weightBg} />
      <text
        x="46"
        y="94"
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
