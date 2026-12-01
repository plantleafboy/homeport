'use client';

import React, { useState } from 'react';
import { Sparkles, Dices, Palette } from 'lucide-react';
import { Category, CategoryTheme } from '@/types';
import { RetroSearchIcon } from './RetroSearchIcon';

interface CategoryNavProps {
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (id: string) => void;
  activeTheme?: CategoryTheme;
  onOpenThemeModal: () => void;
  onQuickReroll: () => void;
  isRerolling: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

export const CategoryNav: React.FC<CategoryNavProps> = ({
  categories,
  activeCategoryId,
  onSelectCategory,
  activeTheme,
  onOpenThemeModal,
  onQuickReroll,
  isRerolling,
  searchQuery,
  onSearchChange
}) => {
  const [isThemePreviewOpen, setIsThemePreviewOpen] = useState(false);

  return (
    <div className="py-4 border-b border-stone-200/40 dark:border-stone-800/40">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">

        {/* Search — left of the streams */}
        <div className="relative w-full lg:w-48 shrink-0">
          <RetroSearchIcon
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-700 dark:text-amber-400 pointer-events-none"
          />
          <input
            type="text"
            aria-label="Search newsletters and tags"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-10 pr-8 py-1.5 text-xs bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/60 dark:border-stone-700/60 rounded-full focus:outline-none focus:border-amber-400/70 dark:focus:border-amber-500/50 focus:ring-2 focus:ring-amber-400/15 transition-all text-stone-800 dark:text-stone-200"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              ✕
            </button>
          )}
        </div>

        {/* Streams — pushed to the right */}
        <div className="flex items-center gap-2 min-w-0 w-full lg:flex-1 lg:justify-end">
          <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 overflow-x-auto w-full pb-1 sm:pb-0 no-scrollbar">
            <button
              onClick={() => onSelectCategory('all')}
              className={`px-2.5 py-1 text-xs rounded-full font-medium transition-all whitespace-nowrap ${
                activeCategoryId === 'all'
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              All Streams
            </button>

            {categories.map((cat) => {
              const isActive = activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.name}
                </button>
              );
            })}
          </div>
          </div>

          {/* Compact theme control; its preview floats over the row on hover. */}
          {activeCategoryId !== 'all' && activeTheme && (
            <div
              className="group relative shrink-0"
              onMouseEnter={() => setIsThemePreviewOpen(true)}
              onMouseLeave={() => setIsThemePreviewOpen(false)}
              onFocusCapture={() => setIsThemePreviewOpen(true)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsThemePreviewOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={() => setIsThemePreviewOpen(open => !open)}
                aria-label={`Current theme: ${activeTheme.theme_name}. Hover or focus to view theme options.`}
                aria-expanded={isThemePreviewOpen}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200/70 bg-stone-100/80 text-stone-600 transition-colors hover:border-amber-400/60 hover:text-amber-700 dark:border-stone-700/70 dark:bg-stone-800/70 dark:text-stone-300 dark:hover:text-amber-300"
              >
                <Palette className="h-4 w-4" />
              </button>

              <div
                className={`absolute right-0 top-full z-40 w-64 pt-2 transition-all duration-150 ${
                  isThemePreviewOpen
                    ? 'visible translate-y-0 opacity-100'
                    : 'invisible -translate-y-1 opacity-0 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100'
                }`}
              >
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-white p-3 shadow-xl dark:border-stone-700 dark:bg-stone-900">
                  <div className="mb-3 flex items-start gap-3">
                    <div
                      className="mt-0.5 h-9 w-9 shrink-0 rounded-lg border"
                      style={{
                        background: `linear-gradient(135deg, ${activeTheme.palette.card} 0 52%, ${activeTheme.palette.accent} 52% 72%, ${activeTheme.palette.badgeBg} 72%)`,
                        borderColor: activeTheme.palette.border
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-stone-400">
                        Current display
                      </div>
                      <div className="truncate text-xs font-semibold text-stone-800 dark:text-stone-100">
                        {activeTheme.theme_name}
                      </div>
                      <div className="truncate text-[10px] text-stone-500 dark:text-stone-400">
                        {activeTheme.styling.styleTag}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-stone-100 pt-2 dark:border-stone-800">
                    <button
                      onClick={onQuickReroll}
                      disabled={isRerolling}
                      title="Reroll theme"
                      className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-amber-700 disabled:opacity-50 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-amber-300"
                    >
                      <Dices className={`h-3.5 w-3.5 ${isRerolling ? 'animate-spin text-amber-500' : ''}`} />
                      Reroll
                    </button>
                    <button
                      onClick={onOpenThemeModal}
                      title="Prompt a custom theme"
                      className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-amber-700 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-amber-300"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      Describe theme
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
