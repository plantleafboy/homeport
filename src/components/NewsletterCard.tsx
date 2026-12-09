'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Calendar, ExternalLink, Sparkles, Mail } from 'lucide-react';
import { CategoryTheme, Newsletter, ViewMode } from '@/types';
import { ensureContrast } from '@/lib/color-contrast';
import { NewsletterStatePatch } from '@/lib/newsletter-state';
import { formatNewsletterDate } from '@/lib/format-date';
import { NewsletterStateRail } from './NewsletterStateRail';
import { NewsletterStatePill } from './NewsletterStatePill';

interface NewsletterCardProps {
  newsletter: Newsletter;
  globalViewMode: ViewMode;
  theme?: CategoryTheme;
  onUpdateState: (id: string, patch: NewsletterStatePatch) => void;
  defaultExpanded?: boolean;
}

export const NewsletterCard: React.FC<NewsletterCardProps> = ({
  newsletter,
  globalViewMode,
  theme,
  onUpdateState,
  defaultExpanded = false
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [cardViewMode, setCardViewMode] = useState<ViewMode | null>(null);

  // Active view mode: either card-specific override or global default
  const activeMode = cardViewMode || globalViewMode;

  // Generated palettes can pair light text with a light card (or dark on dark).
  // Nudge the text colours until they clear WCAG AA against the card surface.
  const themedColors = (activeMode === 'themed' && theme) ? {
    heading: ensureContrast(theme.palette.textPrimary, theme.palette.card),
    body: ensureContrast(theme.palette.textSecondary, theme.palette.card),
    badge: ensureContrast(theme.palette.badgeText, theme.palette.badgeBg)
  } : null;

  // Compute days left until 1-year expiry
  const getExpiryLabel = () => {
    if (newsletter.is_archived) {
      return 'Preserved forever';
    }
    if (!newsletter.expires_at) {
      return '1 year retention';
    }
    const daysLeft = Math.max(0, Math.ceil((new Date(newsletter.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
    return `Expires in ${daysLeft}d`;
  };

  // Dynamic theme inline styling for Themed View
  const themedCardStyle: React.CSSProperties = (activeMode === 'themed' && theme) ? {
    backgroundColor: theme.palette.card,
    color: themedColors?.heading || theme.palette.textPrimary,
    borderColor: theme.palette.border,
    borderRadius: theme.styling.cardRadius || '8px',
    boxShadow: theme.styling.cardShadow || 'none'
  } : {};

  return (
    <NewsletterStateRail newsletter={newsletter} onUpdateState={onUpdateState}>
    <article
      style={themedCardStyle}
      className={`group transition-all duration-300 border mb-6 bg-white dark:bg-stone-900 border-stone-200/70 dark:border-stone-800/80 rounded-xl overflow-hidden hover:border-stone-300 dark:hover:border-stone-700 ${
        newsletter.is_archived ? 'ring-1 ring-amber-400/30' : ''
      } ${newsletter.is_read ? 'opacity-90' : ''}`}
    >
      {/* Card Header & Metadata */}
      <div className="p-5 sm:p-6 pb-4">
        <div className="flex items-center justify-between gap-3 mb-3 pr-14">
          
          {/* Sender & Category */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span
              className="font-semibold text-stone-900 dark:text-stone-100"
              style={themedColors ? { color: themedColors.heading } : undefined}
            >
              {newsletter.sender_name}
            </span>
            <span className="text-stone-400">•</span>
            {newsletter.category_name && (
              <span
                style={theme && activeMode === 'themed' ? {
                  backgroundColor: theme.palette.badgeBg,
                  color: themedColors?.badge || theme.palette.badgeText
                } : {}}
                className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300"
              >
                {newsletter.category_name}
              </span>
            )}
            {newsletter.is_read && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                Read
              </span>
            )}
            {newsletter.tags && newsletter.tags.length > 0 && (
              <span className="flex items-center gap-1 flex-wrap">
                {newsletter.tags.slice(0, 4).map(tag => (
                  <span
                    key={tag}
                    style={theme && activeMode === 'themed' ? {
                      backgroundColor: theme.palette.badgeBg,
                      color: themedColors?.body || theme.palette.textSecondary,
                      borderColor: theme.palette.border
                    } : undefined}
                    className="px-1.5 py-0.5 rounded-full text-[10px] bg-stone-50 dark:bg-stone-800/60 text-stone-500 dark:text-stone-400 border border-stone-200/70 dark:border-stone-700/60"
                  >
                    {tag}
                  </span>
                ))}
              </span>
            )}
            <span className="text-stone-400 hidden sm:inline">•</span>
            <span
              className="text-stone-400 flex items-center gap-1 text-[11px] hidden sm:flex"
              style={themedColors ? { color: themedColors.body } : undefined}
            >
              <Calendar className="w-3 h-3" />
              {formatNewsletterDate(newsletter.received_at)}
            </span>
            <span
              className="text-stone-400 flex items-center gap-1 text-[11px]"
              style={themedColors ? { color: themedColors.body } : undefined}
            >
              <Clock className="w-3 h-3" />
              {newsletter.reading_time_mins}m read
            </span>
          </div>

          {/* Expiry Status */}
          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-mono transition-colors hidden md:inline ${
                newsletter.is_archived
                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                  : 'text-stone-400'
              }`}
              style={themedColors && !newsletter.is_archived ? { color: themedColors.body } : undefined}
            >
              {getExpiryLabel()}
            </span>
          </div>

        </div>

        {/* Newsletter Headline */}
        <h2
          style={theme && activeMode === 'themed' ? {
            fontFamily: theme.typography.fontFamilyHeading,
            letterSpacing: theme.typography.letterSpacing,
            color: themedColors?.heading || theme.palette.textPrimary
          } : {}}
          className="text-lg sm:text-xl font-bold font-serif leading-snug text-stone-900 dark:text-stone-100 mb-2.5 cursor-pointer hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {newsletter.subject}
        </h2>

        {/* Snippet preview */}
        <p
          className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3"
          style={themedColors ? { color: themedColors.body } : undefined}
        >
          {newsletter.snippet}
        </p>
      </div>

      {/* Expanded Reader View */}
      {isExpanded && (
        <div className="border-t border-stone-100 dark:border-stone-800/60 p-5 sm:p-7 pt-4">
          
          {/* Card Reader Toolbar */}
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-stone-100 dark:border-stone-800 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-stone-400">Display:</span>
              <button
                onClick={() => setCardViewMode('themed')}
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-all ${
                  activeMode === 'themed'
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-medium'
                    : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>AI Theme ({theme?.styling?.styleTag || 'Themed'})</span>
              </button>

              <button
                onClick={() => setCardViewMode('original')}
                className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-all ${
                  activeMode === 'original'
                    ? 'bg-stone-200/70 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-medium'
                    : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <Mail className="w-3 h-3" />
                <span>Original Email</span>
              </button>
            </div>

            <span className="text-stone-400 text-[11px] font-mono">
              From: {newsletter.sender_email}
            </span>
          </div>

          {/* Reader Content Body */}
          {activeMode === 'themed' ? (
            <div
              style={theme ? {
                fontFamily: theme.typography.fontFamilyBody,
                lineHeight: theme.typography.lineHeight,
                fontSize: theme.typography.fontSizeBase,
                color: themedColors?.body
              } : {}}
              className="reader-content max-w-none text-stone-800 dark:text-stone-200 prose dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: newsletter.clean_html || newsletter.raw_html }}
            />
          ) : (
            <div className="w-full bg-white rounded-lg border border-stone-200 overflow-hidden shadow-inner">
              <iframe
                title={`Original Email: ${newsletter.subject}`}
                srcDoc={`<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:16px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;}img{max-width:100%;height:auto;}</style></head><body>${newsletter.raw_html}</body></html>`}
                sandbox="allow-same-origin allow-popups"
                className="w-full min-h-[500px] border-0"
              />
            </div>
          )}
        </div>
      )}

      {/* Card Footer Read/Archive and Collapse Controls */}
      <div
        className="px-5 py-3 border-t border-stone-100 dark:border-stone-800/40 bg-stone-50/50 dark:bg-stone-800/20 flex items-center justify-between text-xs text-stone-500"
        style={themedColors ? { color: themedColors.body } : undefined}
      >
        {isExpanded ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsExpanded(false)}
              aria-label="Collapse article"
              title="Collapse article"
              className="flex items-center justify-center rounded-full p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-800 dark:hover:bg-stone-800 dark:hover:text-stone-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <NewsletterStatePill
              isRead={Boolean(newsletter.is_read)}
              isArchived={newsletter.is_archived}
              onToggleRead={() => onUpdateState(newsletter.id, { isRead: !newsletter.is_read })}
              onToggleArchive={() => onUpdateState(newsletter.id, { isArchived: !newsletter.is_archived })}
            />
          </div>
        ) : (
          <button
            onClick={() => setIsExpanded(true)}
            className="flex items-center gap-1 hover:text-stone-900 dark:hover:text-stone-100 font-medium transition-colors"
          >
            <ChevronDown className="w-4 h-4" />
            <span>Read Full Article</span>
          </button>
        )}

        <span className="text-[11px] text-stone-400 font-mono">
          ID: {newsletter.id.substring(0, 16)}
        </span>
      </div>
    </article>
    </NewsletterStateRail>
  );
};
