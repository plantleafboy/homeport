'use client';

import React from 'react';
import { BookOpen, Check, Cloud } from 'lucide-react';
import { ChineseCloudIcon } from './ChineseCloudIcon';

interface NewsletterStatePillProps {
  isRead: boolean;
  isArchived: boolean;
  onToggleRead: () => void;
  onToggleArchive: () => void;
}

/**
 * Read/archive control for an expanded card. The cloud is a static marker and
 * both actions stay visible for the whole time the card is open.
 */
export const NewsletterStatePill: React.FC<NewsletterStatePillProps> = ({
  isRead,
  isArchived,
  onToggleRead,
  onToggleArchive
}) => {
  return (
    <div className="flex items-center">
      <span
        aria-hidden="true"
        className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
          isArchived
            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
            : 'border-stone-200 bg-white text-stone-400 dark:border-stone-700 dark:bg-stone-900'
        }`}
      >
        <ChineseCloudIcon size={28} isArchived={isArchived} />
      </span>

      <div className="flex items-center overflow-hidden rounded-r-full border-y border-r border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900">
        <button
          type="button"
          onClick={onToggleRead}
          aria-pressed={isRead}
          title={isRead ? 'Mark as unread' : 'Mark as read'}
          className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-[11px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
            isRead
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Read
          {isRead && <Check className="h-3 w-3 stroke-[3]" />}
        </button>

        <span className="h-4 w-px bg-stone-200 dark:bg-stone-700" />

        <button
          type="button"
          onClick={onToggleArchive}
          aria-pressed={isArchived}
          title={isArchived ? 'Remove from permanent archive' : 'Keep the full issue forever'}
          className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-[11px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
            isArchived
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
          }`}
        >
          <Cloud className="h-3.5 w-3.5" />
          {isArchived ? 'Archived' : 'Archive'}
          {isArchived && <Check className="h-3 w-3 stroke-[3]" />}
        </button>
      </div>
    </div>
  );
};
