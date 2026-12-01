'use client';

import React, { useState } from 'react';
import { X, Sparkles, Dices, Palette, Type, Check } from 'lucide-react';
import { Category, CategoryTheme } from '@/types';

interface ThemeRerollModalProps {
  isOpen: boolean;
  onClose: () => void;
  category: Category | null;
  theme: CategoryTheme | null;
  onReroll: (categoryId: string, categoryName: string, prompt?: string) => Promise<void>;
  isRerolling: boolean;
}

export const ThemeRerollModal: React.FC<ThemeRerollModalProps> = ({
  isOpen,
  onClose,
  category,
  theme,
  onReroll,
  isRerolling
}) => {
  const [prompt, setPrompt] = useState(theme?.user_prompt || '');

  if (!isOpen || !category) return null;

  const handleSubmitPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    await onReroll(category.id, category.name, prompt);
  };

  const handleRandomReroll = async () => {
    await onReroll(category.id, category.name);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <Sparkles className="w-5 h-5 text-amber-500" />
          <h2 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
            AI Theme Generator
          </h2>
        </div>
        <p className="text-xs text-stone-500 dark:text-stone-400 mb-5">
          Customize the reading layout, typography, and palette for <strong className="text-stone-800 dark:text-stone-200">{category.name}</strong>.
        </p>

        {/* Current Active Theme Preview */}
        {theme && (
          <div className="bg-stone-50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-700/80 rounded-xl p-4 mb-5 text-xs">
            <div className="flex items-center justify-between mb-3">
              <span className="font-semibold text-stone-800 dark:text-stone-200 text-sm">
                {theme.theme_name}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-mono">
                {theme.styling.styleTag}
              </span>
            </div>

            {/* Color Palette Swatches */}
            <div className="flex items-center gap-2 mb-3">
              <Palette className="w-3.5 h-3.5 text-stone-400" />
              <div className="flex items-center gap-1.5">
                <span title="Surface" className="w-4 h-4 rounded-full border border-stone-300" style={{ backgroundColor: theme.palette.surface }} />
                <span title="Card" className="w-4 h-4 rounded-full border border-stone-300" style={{ backgroundColor: theme.palette.card }} />
                <span title="Accent" className="w-4 h-4 rounded-full border border-stone-300" style={{ backgroundColor: theme.palette.accent }} />
                <span title="Text" className="w-4 h-4 rounded-full border border-stone-300" style={{ backgroundColor: theme.palette.textPrimary }} />
                <span title="Badge" className="w-4 h-4 rounded-full border border-stone-300" style={{ backgroundColor: theme.palette.badgeBg }} />
              </div>
            </div>

            {/* Typography info */}
            <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
              <Type className="w-3.5 h-3.5" />
              <span className="truncate">Heading: {theme.typography.fontFamilyHeading.split(',')[0]}</span>
            </div>
          </div>
        )}

        {/* Custom Prompt Form */}
        <form onSubmit={handleSubmitPrompt} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              Describe your desired aesthetic
            </label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., 'Minimalist 1980s Financial Times newspaper with ivory paper and dark green accents' or 'Dark cyber terminal with neon cyan'"
              className="w-full text-xs p-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={isRerolling || !prompt.trim()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <Sparkles className={`w-3.5 h-3.5 text-amber-500 ${isRerolling ? 'animate-spin' : ''}`} />
              <span>{isRerolling ? 'Generating...' : 'Apply Prompt'}</span>
            </button>

            <button
              type="button"
              onClick={handleRandomReroll}
              disabled={isRerolling}
              className="flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors disabled:opacity-50"
            >
              <Dices className={`w-3.5 h-3.5 ${isRerolling ? 'animate-spin text-amber-500' : ''}`} />
              <span>Reroll Aesthetic</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
