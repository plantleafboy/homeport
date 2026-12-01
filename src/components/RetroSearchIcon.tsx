import React from 'react';

interface RetroSearchIconProps {
  size?: number;
  className?: string;
}

/**
 * A small hand-drawn magnifier: ink ring, angled handle, and a red seal mark.
 * Deliberately simple so it reads at 16–18px.
 */
export const RetroSearchIcon: React.FC<RetroSearchIconProps> = ({ size = 18, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <circle cx="9.6" cy="9.6" r="6.3" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="9.6" cy="9.6" r="3.9" stroke="currentColor" strokeWidth="0.7" opacity="0.35" />
    <path
      d="M7.3 9.6a2.3 2.3 0 0 1 2.3-2.3"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      opacity="0.55"
    />
    <path
      d="M14.2 14.2l5.2 5.2"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path
      d="M16.2 17.4l1.6-1.6"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      opacity="0.7"
    />
    <rect
      x="19.2"
      y="19.2"
      width="3.1"
      height="3.1"
      rx="0.5"
      fill="#B91C1C"
      transform="rotate(12 20.75 20.75)"
    />
  </svg>
);
