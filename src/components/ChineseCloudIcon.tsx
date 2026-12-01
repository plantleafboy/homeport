import React from 'react';

export interface ChineseCloudIconProps {
  className?: string;
  isArchived?: boolean;
  size?: number | string;
  title?: string;
  style?: React.CSSProperties;
}

/**
 * Chinese Auspicious Cloud (Xiangyun / 祥云) Pure SVG Icon.
 * Safe to render inside any element, including <button>, <div>, or <span>.
 * Never creates nested <button> tags.
 */
export const ChineseCloudIcon: React.FC<ChineseCloudIconProps> = ({
  className = '',
  isArchived = false,
  size = 28,
  title,
  style
}) => {
  const numericSize = typeof size === 'number' ? size : parseInt(String(size), 10) || 28;
  const height = Math.round(numericSize * 0.58);

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 200 115"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={style}
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
      className={`inline-block transition-transform duration-300 ${
        isArchived ? 'text-amber-500 scale-105' : 'text-current'
      } ${className}`}
    >
      {title && <title>{title}</title>}

      {/* Warm Auspicious Gold Fill layer when archived */}
      {isArchived && (
        <path
          d="M 14,84 C 28,82 46,74 58,62 C 68,52 78,44 94,46 C 108,48 116,60 110,74 C 104,86 89,90 80,83 C 74,77 76,66 84,64 C 91,62 96,68 95,72 C 102,54 122,50 136,60 C 148,68 152,84 142,96 C 136,102 126,104 120,100 C 114,94 116,86 124,84 C 130,82 136,88 134,92 C 146,76 168,76 178,92 C 160,108 135,114 110,110 C 80,105 52,94 14,84 Z"
          fill="currentColor"
          fillOpacity="0.88"
        />
      )}

      {/* Traditional Xiangyun Line Art & Inner Spirals */}
      {/* 1. Wispy tail and lower lobe */}
      <path
        d="M 12,85 C 32,83 50,75 64,62 C 74,52 85,45 102,46 C 118,47 128,60 121,76 C 114,90 96,93 86,85 C 79,78 81,67 90,65 C 97,63 103,70 101,75"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2. Center-Right rising spiral */}
      <path
        d="M 103,46 C 114,30 134,26 150,34 C 168,43 174,62 163,80 C 155,92 140,96 130,90 C 122,84 123,73 133,69 C 141,66 148,73 145,79"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 3. Lower right bottom curl */}
      <path
        d="M 124,94 C 130,106 145,112 158,106 C 168,101 170,89 162,82 C 156,76 146,78 144,85 C 143,90 148,95 153,93"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 4. Outer connecting contour */}
      <path
        d="M 12,85 C 38,98 70,108 106,109 C 118,109 123,101 125,94"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export interface ChineseCloudButtonProps {
  isArchived: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  size?: number | string;
  className?: string;
  title?: string;
}

/**
 * Dedicated interactive Button wrapping the Chinese Cloud icon for archiving articles.
 */
export const ChineseCloudButton: React.FC<ChineseCloudButtonProps> = ({
  isArchived,
  onClick,
  size = 30,
  className = '',
  title = isArchived ? 'Archived permanently' : 'Archive to prevent 1-year deletion'
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`group relative inline-flex items-center justify-center p-1.5 rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
        isArchived
          ? 'text-amber-500 bg-amber-500/10 hover:bg-amber-500/20 shadow-xs'
          : 'text-stone-400 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800'
      } ${className}`}
    >
      <ChineseCloudIcon size={size} isArchived={isArchived} />
    </button>
  );
};
