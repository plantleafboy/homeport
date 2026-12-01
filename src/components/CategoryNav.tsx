'use client';

import React from 'react';
import { Sparkles, Dices } from 'lucide-react';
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
  return (
    <div className="py-4 border-b border-stone-200/40 dark:border-stone-800/40">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">

        {/* Search — left of the streams */}
        <div className="relative w-full lg:w-64 shrink-0">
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
        <div className="flex items-center gap-2 min-w-0 w-full lg:w-auto lg:justify-end">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full lg:w-auto pb-1 sm:pb-0 no-scrollbar">
            <button
              onClick={() => onSelectCategory('all')}
              className={`px-3 py-1 text-xs rounded-full font-medium transition-all whitespace-nowrap ${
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
                  className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded-full font-medium transition-all whitespace-nowrap ${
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

          {/* AI Theme Pill for Active Category */}
          {activeCategoryId !== 'all' && activeTheme && (
            <div className="flex items-center gap-2 text-xs shrink-0 bg-stone-100/80 dark:bg-stone-800/60 px-3 py-1 rounded-full border border-stone-200/60 dark:border-stone-700/60">
              <span className="text-stone-400 font-normal">Theme:</span>
              <span className="font-medium text-stone-800 dark:text-stone-200 truncate max-w-[140px]">
                {activeTheme.theme_name}
              </span>

              {/* Quick Reroll Dice */}
              <button
                onClick={onQuickReroll}
                disabled={isRerolling}
                title="Quick reroll theme"
                className="p-1 hover:text-amber-600 dark:hover:text-amber-400 transition-transform active:rotate-180 duration-300 disabled:opacity-50"
              >
                <Dices className={`w-3.5 h-3.5 ${isRerolling ? 'animate-spin text-amber-500' : ''}`} />
              </button>

              {/* Prompt modal trigger */}
              <button
                onClick={onOpenThemeModal}
                title="Describe custom theme style"
                className="text-stone-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors flex items-center gap-0.5 font-medium ml-1"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Prompt</span>
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
