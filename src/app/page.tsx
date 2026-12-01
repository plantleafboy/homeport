'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Header } from '@/components/Header';
import { CategoryNav } from '@/components/CategoryNav';
import { NewsletterCard } from '@/components/NewsletterCard';
import { ThemeRerollModal } from '@/components/ThemeRerollModal';
import { SettingsModal } from '@/components/SettingsModal';
import { ChineseCloudIcon } from '@/components/ChineseCloudIcon';
import { HouseOfLettersIcon } from '@/components/HouseOfLettersIcon';
import { Category, CategoryTheme, InboxSource, Newsletter, ViewMode } from '@/types';
import { Inbox, Sparkles, RefreshCw, Filter, RotateCcw } from 'lucide-react';

export default function Home() {
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [themes, setThemes] = useState<Record<string, CategoryTheme>>({});
  
  // Sources & Filtering
  const [sources, setSources] = useState<InboxSource[]>([]);
  const [activeSourceIds, setActiveSourceIds] = useState<string[]>(['sample']);
  const [sourcesLoaded, setSourcesLoaded] = useState<boolean>(false);

  // Category & Reading Mode
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('themed');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [archivedOnly, setArchivedOnly] = useState<boolean>(false);

  // Sync & Notification state
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState<boolean>(false);
  const [isRerolling, setIsRerolling] = useState<boolean>(false);

  // Fetch sources
  const loadSources = useCallback(async () => {
    try {
      const res = await fetch('/api/inboxes');
      const data = await res.json();
      if (data.success) {
        const loadedSources: InboxSource[] = data.sources;
        setSources(loadedSources);
        // On first load, activate all sources + sample
        setActiveSourceIds(prev => {
          if (!sourcesLoaded) {
            return ['sample', ...loadedSources.map(s => s.id)];
          }
          return prev;
        });
        setSourcesLoaded(true);
      }
    } catch (err) {
      console.error('Failed to load sources:', err);
    }
  }, [sourcesLoaded]);

  // Fetch newsletters (filtered by category, archival status, search, and active sources)
  const loadNewsletters = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (activeCategoryId !== 'all') {
        params.set('categoryId', activeCategoryId);
      }
      if (archivedOnly) {
        params.set('isArchived', 'true');
      }
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }
      if (activeSourceIds.length > 0) {
        params.set('sourceIds', activeSourceIds.join(','));
      } else {
        params.set('sourceIds', 'none'); // No sources active
      }

      const res = await fetch(`/api/newsletters?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setNewsletters(data.newsletters);
      }
    } catch (err) {
      console.error('Failed to load newsletters:', err);
    }
  }, [activeCategoryId, archivedOnly, searchQuery, activeSourceIds]);

  const loadCategoriesAndThemes = useCallback(async () => {
    try {
      const res = await fetch('/api/categories');
      const data = await res.json();
      if (data.success) {
        setCategories(data.categories);
        setThemes(data.themes);
      }
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  }, []);

  // Background sync handler
  const triggerInboxSync = async (isLaunch = false) => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/inboxes/sync', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.totalNew > 0) {
        setSyncNotice(`Synced ${data.totalNew} new newsletter${data.totalNew === 1 ? '' : 's'} from your inboxes`);
        setTimeout(() => setSyncNotice(null), 5000);
        loadNewsletters();
      } else if (!isLaunch && data.message) {
        setSyncNotice(data.message);
        setTimeout(() => setSyncNotice(null), 4000);
      }
    } catch (err) {
      console.error('Sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // On mount: Instant local load + background delta-sync + check URL params
  useEffect(() => {
    loadCategoriesAndThemes();
    loadSources();
    loadNewsletters();
    triggerInboxSync(true);

    // Check for OAuth callback notification in URL
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const sourceAdded = urlParams.get('source_added');
      const email = urlParams.get('email');
      const oauthError = urlParams.get('oauth_error');

      if (sourceAdded) {
        setSyncNotice(`Successfully connected ${sourceAdded.toUpperCase()} account (${email || ''}) via OAuth!`);
        setTimeout(() => setSyncNotice(null), 6000);
        // Clean URL without refresh
        window.history.replaceState({}, document.title, window.location.pathname);
        loadSources();
      } else if (oauthError) {
        setSyncNotice(`OAuth connection notice: ${oauthError}`);
        setTimeout(() => setSyncNotice(null), 6000);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  // Reload newsletters when filters change
  useEffect(() => {
    loadNewsletters();
  }, [loadNewsletters]);

  // Source toggle handlers
  const handleToggleSource = (id: string) => {
    setActiveSourceIds(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const handleSelectAllSources = () => {
    setActiveSourceIds(['sample', ...sources.map(s => s.id)]);
  };

  const handleClearAllSources = () => {
    setActiveSourceIds([]);
  };

  // Calculate publication counts per source
  const sourceCounts = useMemo(() => {
    const counts: Record<string, number> = { sample: 0 };
    for (const nl of newsletters) {
      if (!nl.inbox_source_id) {
        counts.sample = (counts.sample || 0) + 1;
      } else {
        counts[nl.inbox_source_id] = (counts[nl.inbox_source_id] || 0) + 1;
      }
    }
    return counts;
  }, [newsletters]);

  // Toggle Cloud Archive (permanent retention)
  const handleToggleArchive = async (id: string) => {
    // Optimistic UI update
    setNewsletters(prev =>
      prev.map(nl => {
        if (nl.id === id) {
          const willArchive = !nl.is_archived;
          return {
            ...nl,
            is_archived: willArchive,
            expires_at: willArchive ? null : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
          };
        }
        return nl;
      })
    );

    try {
      const res = await fetch(`/api/newsletters/${id}/archive`, { method: 'POST' });
      const data = await res.json();
      if (!data.success) {
        loadNewsletters(); // Revert on failure
      }
    } catch {
      loadNewsletters();
    }
  };

  // AI Theme Reroll
  const handleRerollTheme = async (categoryId: string, categoryName: string, prompt?: string) => {
    setIsRerolling(true);
    try {
      const res = await fetch('/api/themes/reroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId, categoryName, userPrompt: prompt })
      });
      const data = await res.json();
      if (data.success && data.theme) {
        setThemes(prev => ({
          ...prev,
          [categoryId]: data.theme
        }));
        setIsThemeModalOpen(false);
      }
    } catch (err) {
      console.error('Failed to reroll theme:', err);
    } finally {
      setIsRerolling(false);
    }
  };

  const activeCategory = categories.find(c => c.id === activeCategoryId);
  const activeTheme = activeCategoryId !== 'all' ? themes[activeCategoryId] : undefined;
  const archivedCount = newsletters.filter(n => n.is_archived).length;
  const totalAvailableSources = sources.length + 1; // +1 for sample
  const isFilteringSources = activeSourceIds.length < totalAvailableSources;

  return (
    <div className="min-h-screen bg-[var(--background)] flex flex-col transition-colors selection:bg-amber-100 selection:text-amber-900">
      
      {/* Top Navigation & App Bar */}
      <Header
        viewMode={viewMode}
        onToggleViewMode={setViewMode}
        onRefreshInbox={() => triggerInboxSync(false)}
        isRefreshing={isSyncing}
        onOpenSettings={() => setIsSettingsOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        archivedOnly={archivedOnly}
        onToggleArchivedOnly={() => setArchivedOnly(!archivedOnly)}
        archivedCount={archivedCount}
        sources={sources}
        activeSourceIds={activeSourceIds}
        onToggleSource={handleToggleSource}
        onSelectAllSources={handleSelectAllSources}
        onClearAllSources={handleClearAllSources}
        sourceCounts={sourceCounts}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6">
        
        {/* Stream / Category Tabs */}
        <CategoryNav
          categories={categories}
          activeCategoryId={activeCategoryId}
          onSelectCategory={setActiveCategoryId}
          activeTheme={activeTheme}
          onOpenThemeModal={() => setIsThemeModalOpen(true)}
          onQuickReroll={() => activeCategory && handleRerollTheme(activeCategory.id, activeCategory.name)}
          isRerolling={isRerolling}
        />

        {/* Sync Toast Notification */}
        {syncNotice && (
          <div className="my-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{syncNotice}</span>
            </div>
            <button
              onClick={() => setSyncNotice(null)}
              className="text-amber-600 hover:text-amber-800 dark:hover:text-amber-200 text-xs"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Source Filter Banner (when specific sources are selected) */}
        {isFilteringSources && (
          <div className="my-3 py-2 px-3.5 rounded-xl bg-stone-100 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2 text-stone-600 dark:text-stone-300">
              <HouseOfLettersIcon size={16} className="text-amber-600 dark:text-amber-400" />
              <span>
                Filtering by <strong>{activeSourceIds.length}</strong> of {totalAvailableSources} mail sources
              </span>
            </div>
            <button
              onClick={handleSelectAllSources}
              className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Show All Sources</span>
            </button>
          </div>
        )}

        {/* Feed Header info */}
        <div className="flex items-center justify-between pt-5 pb-3 text-xs text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-2">
            <span className="font-medium text-stone-800 dark:text-stone-200">
              {archivedOnly ? 'Cloud Archive' : activeCategory ? activeCategory.name : 'All Subscriptions'}
            </span>
            <span>•</span>
            <span>{newsletters.length} {newsletters.length === 1 ? 'publication' : 'publications'}</span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
            <ChineseCloudIcon size={16} isArchived={false} className="!p-0" />
            <span>Click cloud on article to archive past 1 year</span>
          </div>
        </div>

        {/* Newsletters Scrollable Feed */}
        {newsletters.length === 0 ? (
          <div className="py-20 text-center flex flex-col items-center justify-center border border-dashed border-stone-200 dark:border-stone-800 rounded-2xl p-8">
            {activeSourceIds.length === 0 ? (
              <>
                <HouseOfLettersIcon size={48} className="mb-3 text-stone-300 dark:text-stone-700" />
                <h3 className="text-base font-serif font-bold text-stone-800 dark:text-stone-200 mb-1">
                  All mail sources are currently toggled off
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mb-5 leading-relaxed">
                  Click the <strong>House of Letters</strong> icon in the top navbar to activate one or more mail sources.
                </p>
                <button
                  onClick={handleSelectAllSources}
                  className="px-4 py-2 rounded-full bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Activate All Sources
                </button>
              </>
            ) : (
              <>
                <ChineseCloudIcon size={52} isArchived={archivedOnly} className="mb-3 text-stone-300 dark:text-stone-700" />
                <h3 className="text-base font-serif font-bold text-stone-800 dark:text-stone-200 mb-1">
                  {archivedOnly ? 'No archived newsletters yet' : 'No newsletters found'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mb-5 leading-relaxed">
                  {archivedOnly
                    ? 'Click the Chinese Auspicious Cloud icon on any newsletter in your feed to preserve it permanently in your cloud archive.'
                    : 'Connect your Gmail or Outlook account via OAuth in Settings, or select another category stream.'}
                </p>
                {!archivedOnly && (
                  <button
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-4 py-2 rounded-full bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Configure Mail Inboxes
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {newsletters.map(nl => {
              const cardTheme = nl.category_id ? themes[nl.category_id] : undefined;
              return (
                <NewsletterCard
                  key={nl.id}
                  newsletter={nl}
                  globalViewMode={viewMode}
                  theme={cardTheme}
                  onToggleArchive={handleToggleArchive}
                />
              );
            })}
          </div>
        )}

      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          loadSources();
        }}
        onRefreshInbox={() => triggerInboxSync(false)}
      />

      {/* AI Theme Reroll / Prompt Modal */}
      {activeCategory && (
        <ThemeRerollModal
          isOpen={isThemeModalOpen}
          onClose={() => setIsThemeModalOpen(false)}
          category={activeCategory}
          theme={activeTheme || null}
          onReroll={handleRerollTheme}
          isRerolling={isRerolling}
        />
      )}

    </div>
  );
}
