'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Cloud } from 'lucide-react';
import { Newsletter } from '@/types';
import { NewsletterStatePatch } from '@/lib/newsletter-state';
import { TracingCloudIcon } from './TracingCloudIcon';

interface NewsletterStateRailProps {
  newsletter: Newsletter;
  onUpdateState: (id: string, patch: NewsletterStatePatch) => void;
  children: React.ReactNode;
}

/**
 * Full-height, floating Read/Archived rail beside a newsletter card.
 * The rail is a sibling of the card so it can extend outside the card bounds.
 */
export const NewsletterStateRail: React.FC<NewsletterStateRailProps> = ({
  newsletter,
  onUpdateState,
  children
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const isRead = Boolean(newsletter.is_read);
  const isArchived = newsletter.is_archived;

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', closeOnOutside);
    return () => window.removeEventListener('pointerdown', closeOnOutside);
  }, [open]);

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onMouseLeave={() => setOpen(false)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      {children}

      <button
        type="button"
        aria-expanded={open}
        aria-label="Read and archive options"
        onClick={() => setOpen(value => !value)}
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        className={`group absolute right-5 top-5 z-30 flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
          isArchived
            ? 'bg-amber-500/10 text-amber-500'
            : 'hover:bg-stone-100 dark:hover:bg-stone-800'
        }`}
      >
        <TracingCloudIcon size={33} isArchived={isArchived} />
      </button>

      {/* Invisible bridge so the pointer can cross the gap without closing. */}
      <span
        aria-hidden="true"
        className={`absolute left-full top-0 z-10 h-full w-3 ${open ? 'block' : 'hidden'}`}
      />

      <div
        className={`absolute left-full top-0 z-20 ml-3 h-full overflow-hidden rounded-2xl bg-white shadow-2xl transition-all duration-200 dark:bg-stone-900 max-sm:left-auto max-sm:right-0 max-sm:ml-0 ${
          open ? 'w-16 opacity-100' : 'w-0 opacity-0'
        }`}
      >
        <div className="flex h-full flex-col">
          <button
            type="button"
            onClick={() => onUpdateState(newsletter.id, { isRead: !isRead })}
            aria-label={isRead ? 'Mark unread' : 'Mark read'}
            className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${
              isRead
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                : 'text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-stone-800/60'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Read</span>
            {isRead && <Check className="h-3 w-3 stroke-[3]" />}
          </button>

          <span className="h-px w-full bg-stone-200 dark:bg-stone-700" />

          <button
            type="button"
            onClick={() => onUpdateState(newsletter.id, { isArchived: !isArchived })}
            aria-label={isArchived ? 'Unarchive' : 'Archive'}
            className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${
              isArchived
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                : 'text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-stone-800/60'
            }`}
          >
            <Cloud className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Archived</span>
            {isArchived && <Check className="h-3 w-3 stroke-[3]" />}
          </button>
        </div>
      </div>
    </div>
  );
};
