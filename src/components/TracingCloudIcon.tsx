import React from 'react';
import { ChineseCloudIcon } from './ChineseCloudIcon';

const CLOUD_TRACE_PATHS = [
  'M 12,85 C 32,83 50,75 64,62 C 74,52 85,45 102,46 C 118,47 128,60 121,76 C 114,90 96,93 86,85 C 79,78 81,67 90,65 C 97,63 103,70 101,75',
  'M 103,46 C 114,30 134,26 150,34 C 168,43 174,62 163,80 C 155,92 140,96 130,90 C 122,84 123,73 133,69 C 141,66 148,73 145,79',
  'M 124,94 C 130,106 145,112 158,106 C 168,101 170,89 162,82 C 156,76 146,78 144,85 C 143,90 148,95 153,93',
  'M 12,85 C 38,98 70,108 106,109 C 118,109 123,101 125,94'
];

interface TracingCloudIconProps {
  size?: number;
  isArchived: boolean;
  className?: string;
}

/**
 * The auspicious cloud with a slow amber outline tracing its paths.
 */
export const TracingCloudIcon: React.FC<TracingCloudIconProps> = ({
  size = 33,
  isArchived,
  className = ''
}) => {
  const height = Math.round(size * 0.58);

  return (
    <span
      className={`relative inline-flex items-center justify-center ${
        isArchived ? 'text-amber-500' : 'text-stone-400 group-hover:text-amber-500'
      } ${className}`}
      style={{ width: size, height }}
    >
      <ChineseCloudIcon size={size} isArchived={isArchived} />
      <svg
        className="cloud-trace pointer-events-none absolute inset-0 h-full w-full text-amber-600 dark:text-amber-200"
        viewBox="0 0 200 115"
        fill="none"
        aria-hidden="true"
      >
        {CLOUD_TRACE_PATHS.map((path, index) => (
          <path
            key={index}
            d={path}
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </span>
  );
};
