'use client';

import React, { useRef, useEffect } from 'react';
import { InboxSource } from '@/types';
import { HouseOfLettersIcon } from './HouseOfLettersIcon';
import { Check, Plus, Settings, Sparkles } from 'lucide-react';

interface SourceTogglePopoverProps {
  isOpen: boolean;
  onClose: () => void;
  sources: InboxSource[];
  activeSourceIds: string[];
  onToggleSource: (id: string) => void;
  onSelectAllSources: () => void;
  onClearAllSources: () => void;
  onOpenSettings: () => void;
  sourceCounts: Record<string, number>;
}

export const SourceTogglePopover: React.FC<SourceTogglePopoverProps> = ({
  isOpen,
  onClose,
  sources,
  activeSourceIds,
  onToggleSource,
  onSelectAllSources,
  onClearAllSources,
  onOpenSettings,
  sourceCounts
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalSourcesCount = sources.length + 1; // +1 for sample curated stream
  const activeCount = activeSourceIds.length;

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-12 z-50 w-80 sm:w-88 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl p-4 animate-in fade-in zoom-in-95 duration-150 text-xs"
    >
      {/* Popover Header */}
      <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <HouseOfLettersIcon size={18} />
          </div>
          <div>
            <div className="font-bold font-serif text-stone-900 dark:text-stone-100 text-sm">
              Mail Sources
            </div>
            <div className="text-[11px] text-stone-400">
              {activeCount} of {totalSourcesCount} activated
            </div>
          </div>
        </div>

        {/* Quick select/clear */}
        <div className="flex items-center gap-2">
          <button
            onClick={onSelectAllSources}
            className="text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
          >
            All
          </button>
          <span className="text-stone-300 dark:text-stone-700">|</span>
          <button
            onClick={onClearAllSources}
            className="text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Sources List */}
      <div className="py-2 space-y-1.5 max-h-64 overflow-y-auto no-scrollbar">
        
        {/* Built-in Curated Sample Stream */}
        <div
          onClick={() => onToggleSource('sample')}
          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-colors ${
            activeSourceIds.includes('sample')
              ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'hover:bg-stone-100 dark:hover:bg-stone-800/60 text-stone-500'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                activeSourceIds.includes('sample')
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'border-stone-300 dark:border-stone-600'
              }`}
            >
              {activeSourceIds.includes('sample') && <Check className="w-3 h-3 stroke-[3]" />}
            </div>
            <div>
              <div className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <span>Homeport Curated</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  Demo
                </span>
              </div>
              <div className="text-[10px] text-stone-400">
                Pre-seeded tech, finance & climate digests
              </div>
            </div>
          </div>

          <span className="text-[11px] font-mono text-stone-400">
            {sourceCounts['sample'] || 4}
          </span>
        </div>

        {/* User Attached Inboxes */}
        {sources.map((source) => {
          const isActive = activeSourceIds.includes(source.id);
          const count = sourceCounts[source.id] || 0;

          return (
            <div
              key={source.id}
              onClick={() => onToggleSource(source.id)}
              className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-colors ${
                isActive
                  ? 'bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                  : 'hover:bg-stone-50 dark:hover:bg-stone-800/40 text-stone-500'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                    isActive
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                      : 'border-stone-300 dark:border-stone-600'
                  }`}
                >
                  {isActive && <Check className="w-3 h-3 stroke-[3]" />}
                </div>

                <div>
                  <div className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <span className="truncate max-w-[140px]">{source.name}</span>
                    <span className="text-[9px] uppercase px-1 rounded bg-stone-200 dark:bg-stone-700 font-mono">
                      {source.auth_type === 'oauth' ? 'OAuth' : 'IMAP'}
                    </span>
                  </div>
                  <div className="text-[10px] text-stone-400 truncate max-w-[170px] font-mono">
                    {source.username}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-stone-400">
                  {count}
                </span>
                <span
                  title={source.status === 'error' ? source.last_error || 'Error' : 'Active'}
                  className={`w-1.5 h-1.5 rounded-full ${
                    source.status === 'syncing'
                      ? 'bg-amber-500 animate-pulse'
                      : source.status === 'error'
                      ? 'bg-red-500'
                      : 'bg-emerald-500'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Popover Footer */}
      <div className="pt-3 mt-1 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
        <button
          onClick={() => {
            onClose();
            onOpenSettings();
          }}
          className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors font-medium"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Manage / Add Accounts</span>
        </button>

        <span className="text-[10px] text-stone-400">
          Filters content area
        </span>
      </div>
    </div>
  );
};
