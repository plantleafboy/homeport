'use client';

import React, { useState } from 'react';
import { RefreshCw, Settings, Search, Sparkles, Mail } from 'lucide-react';
import { InboxSource, ViewMode } from '@/types';
import { ChineseCloudIcon } from './ChineseCloudIcon';
import { HouseOfLettersIcon } from './HouseOfLettersIcon';
import { SourceTogglePopover } from './SourceTogglePopover';

interface HeaderProps {
  viewMode: ViewMode;
  onToggleViewMode: (mode: ViewMode) => void;
  onRefreshInbox: () => void;
  isRefreshing: boolean;
  onOpenSettings: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  archivedOnly: boolean;
  onToggleArchivedOnly: () => void;
  archivedCount: number;
  sources: InboxSource[];
  activeSourceIds: string[];
  onToggleSource: (id: string) => void;
  onSelectAllSources: () => void;
  onClearAllSources: () => void;
  sourceCounts: Record<string, number>;
}

export const Header: React.FC<HeaderProps> = ({
  viewMode,
  onToggleViewMode,
  onRefreshInbox,
  isRefreshing,
  onOpenSettings,
  searchQuery,
  onSearchChange,
  archivedOnly,
  onToggleArchivedOnly,
  archivedCount,
  sources,
  activeSourceIds,
  onToggleSource,
  onSelectAllSources,
  onClearAllSources,
  sourceCounts
}) => {
  const [isSourcePopoverOpen, setIsSourcePopoverOpen] = useState(false);
  const totalAvailableSources = sources.length + 1; // +1 for sample
  const isFilteringSources = activeSourceIds.length < totalAvailableSources;

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[var(--background)]/85 border-b border-stone-200/60 dark:border-stone-800/60 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-amber-600 dark:text-amber-400 font-serif font-bold text-xl tracking-tight">
              Homeport
            </span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 font-serif font-normal">
              云阅
            </span>
          </div>
          <span className="hidden md:inline-block text-xs text-stone-400 font-normal">
            Minimalist Newsletter Hub
          </span>
        </div>

        {/* Search Bar */}
        <div className="flex-1 max-w-md relative hidden sm:block">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search newsletters, topics, authors..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-sm bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/50 dark:border-stone-700/50 rounded-full focus:outline-none focus:border-stone-400 dark:focus:border-stone-500 transition-all text-stone-800 dark:text-stone-200 placeholder:text-stone-400"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
            >
              ✕
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          
          {/* House of Letters Source Toggle Button */}
          <div className="relative">
            <button
              onClick={() => setIsSourcePopoverOpen(!isSourcePopoverOpen)}
              title="Toggle and filter active mail sources"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                isFilteringSources
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-400/50 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200/70 dark:border-stone-700/70'
              }`}
            >
              <HouseOfLettersIcon
                size={17}
                className={isFilteringSources ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500'}
              />
              <span className="hidden md:inline">Sources</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isFilteringSources
                    ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200'
                    : 'bg-stone-200/70 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                }`}
              >
                {activeSourceIds.length}/{totalAvailableSources}
              </span>
            </button>

            {/* Source Popover */}
            <SourceTogglePopover
              isOpen={isSourcePopoverOpen}
              onClose={() => setIsSourcePopoverOpen(false)}
              sources={sources}
              activeSourceIds={activeSourceIds}
              onToggleSource={onToggleSource}
              onSelectAllSources={onSelectAllSources}
              onClearAllSources={onClearAllSources}
              onOpenSettings={onOpenSettings}
              sourceCounts={sourceCounts}
            />
          </div>

          {/* Cloud Archive Filter Button (Pure SVG icon, no nested button) */}
          <button
            onClick={onToggleArchivedOnly}
            title={archivedOnly ? 'Show all newsletters' : 'Show permanent cloud archives'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              archivedOnly
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 ring-1 ring-amber-400/40'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <ChineseCloudIcon size={18} isArchived={archivedOnly} className="!p-0" />
            <span className="hidden md:inline">Archived</span>
            {archivedCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono">
                {archivedCount}
              </span>
            )}
          </button>

          {/* Dual View Mode Toggle */}
          <div className="flex items-center bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-full border border-stone-200/60 dark:border-stone-700/60 text-xs">
            <button
              onClick={() => onToggleViewMode('themed')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-all ${
                viewMode === 'themed'
                  ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs font-medium'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
              title="Display clean articles with dynamic AI themes"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Themed</span>
            </button>

            <button
              onClick={() => onToggleViewMode('original')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition-all ${
                viewMode === 'original'
                  ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs font-medium'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
              title="Display original HTML email from publisher"
            >
              <Mail className="w-3.5 h-3.5 text-stone-500" />
              <span className="hidden sm:inline">Original</span>
            </button>
          </div>

          {/* Refresh Inbox Button */}
          <button
            onClick={onRefreshInbox}
            disabled={isRefreshing}
            title="Scan connected inboxes for new newsletters"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-stone-200/80 dark:border-stone-700/80 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-500' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            title="Manage connected inboxes & settings"
            className="p-1.5 rounded-full text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-all"
          >
            <Settings className="w-4 h-4" />
          </button>

        </div>
      </div>
    </header>
  );
};
