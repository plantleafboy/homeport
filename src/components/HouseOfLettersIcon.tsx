import React from 'react';

interface HouseOfLettersIconProps {
  className?: string;
  size?: number | string;
  style?: React.CSSProperties;
}

/**
 * House of Letters Icon (Mail House / Homeport)
 * Designed with 3 mail letters (envelopes):
 * - Two envelopes horizontal side-by-side forming the house base.
 * - One envelope centered and raised slightly above forming the second-story / roof ridge.
 */
export const HouseOfLettersIcon: React.FC<HouseOfLettersIconProps> = ({
  className = '',
  size = 20,
  style
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      style={style}
      className={`inline-block transition-transform duration-200 ${className}`}
    >
      {/* --- Top / Raised Center Letter (Roof Level) --- */}
      {/* Envelope 3 outer body */}
      <rect x="6" y="3.5" width="12" height="7.5" rx="1" />
      {/* Envelope 3 V-flap fold */}
      <path d="M 6.5,4.5 L 12,8.5 L 17.5,4.5" />

      {/* --- Bottom Left Horizontal Letter --- */}
      {/* Envelope 1 outer body */}
      <rect x="2" y="13" width="9.5" height="7.5" rx="1" />
      {/* Envelope 1 V-flap fold */}
      <path d="M 2.5,13.8 L 6.75,16.8 L 11,13.8" />

      {/* --- Bottom Right Horizontal Letter --- */}
      {/* Envelope 2 outer body */}
      <rect x="12.5" y="13" width="9.5" height="7.5" rx="1" />
      {/* Envelope 2 V-flap fold */}
      <path d="M 13,13.8 L 17.25,16.8 L 21.5,13.8" />
    </svg>
  );
};
