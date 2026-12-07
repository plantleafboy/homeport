'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from '@/components/Header';
import { CategoryNav } from '@/components/CategoryNav';
import { NewsletterCard } from '@/components/NewsletterCard';
import { ThemeRerollModal } from '@/components/ThemeRerollModal';
import { SettingsModal } from '@/components/SettingsModal';
import { ChineseCloudIcon } from '@/components/ChineseCloudIcon';
import { HouseOfLettersIcon } from '@/components/HouseOfLettersIcon';
import { Category, CategoryTheme, InboxSource, Newsletter, SyncResult, ViewMode } from '@/types';
import { applyNewsletterState, getNewsletterPlacement, newsletterBelongsInView, NewsletterStatePatch, NewsletterView } from '@/lib/newsletter-state';
import { formatNewsletterDate } from '@/lib/format-date';
import { Inbox, Sparkles, RefreshCw, Filter, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';

export default function Home() {
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [themes, setThemes] = useState<Record<string, CategoryTheme>>({});
  
  // Sources & Filtering
  const [sources, setSources] = useState<InboxSource[]>([]);
  // Start with no sources selected: the curated Homeport demo stream is opt-in,
  // and the real inboxes are switched on once they load.
  const [activeSourceIds, setActiveSourceIds] = useState<string[]>([]);
  // Whether the initial source list has been hydrated. Later reloads merge in
  // newly connected sources without clobbering the user's manual toggles.
  const sourcesLoadedRef = useRef<boolean>(false);
  // Latest active sources, readable from stale closures (e.g. a sync that was
  // started before the source list finished loading).
  const activeSourceIdsRef = useRef<string[]>(activeSourceIds);
  // Ignore slow responses from an older filter state.
  const newsletterRequestId = useRef<number>(0);

  // Category & Reading Mode
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('themed');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [archiveView, setArchiveView] = useState<boolean>(false);
  const [counts, setCounts] = useState<{
    feed: number;
    read: number;
    archived: number;
    archive: number;
  }>({ feed: 0, read: 0, archived: 0, archive: 0 });
  const [expandedReadId, setExpandedReadId] = useState<string | null>(null);

  // Sync & Notification state
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [refreshProvider, setRefreshProvider] = useState<'ollama' | 'gemini'>('ollama');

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
        const loadedIds = loadedSources.map(s => s.id);

        setActiveSourceIds(prev => {
          if (!sourcesLoadedRef.current) {
            sourcesLoadedRef.current = true;
            // Real inboxes only; the curated sample stays off until toggled on.
            return [...loadedIds];
          }

          // Keep manual toggles, drop sources that were removed, and switch on
          // any source connected after the first load — otherwise its mail
          // stays filtered out of the feed.
          const valid = new Set(['sample', ...loadedIds]);
          const next = prev.filter(id => valid.has(id));
          const additions = loadedIds.filter(id => !next.includes(id));
          return additions.length > 0 ? [...next, ...additions] : next;
        });
      }
    } catch (err) {
      console.error('Failed to load sources:', err);
    }
  }, []);

  // Fetch newsletters (filtered by category, archival status, search, and active sources)
  const loadNewsletters = useCallback(async () => {
    if (!sourcesLoadedRef.current) return;
    const requestId = ++newsletterRequestId.current;
    try {
      const params = new URLSearchParams();
      if (activeCategoryId !== 'all') {
        params.set('categoryId', activeCategoryId);
      }
      params.set('view', archiveView ? 'archive' : 'feed');
      // The archive is a review surface: show the whole read list rather than
      // hiding entries past the feed's first page.
      params.set('limit', archiveView ? '200' : '50');
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }
      const sourceIds = activeSourceIdsRef.current;
      if (sourceIds.length > 0) {
        params.set('sourceIds', sourceIds.join(','));
      } else {
        params.set('sourceIds', 'none'); // No sources active
      }

      const res = await fetch(`/api/newsletters?${params.toString()}`);
      const data = await res.json();
      if (requestId !== newsletterRequestId.current) return;
      if (data.success) {
        setNewsletters(data.newsletters);
        if (data.counts) setCounts(data.counts);
      }
    } catch (err) {
      console.error('Failed to load newsletters:', err);
    }
  }, [activeCategoryId, archiveView, searchQuery]);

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

  const loadAiConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/config');
      const data = await res.json();
      if (data.success) {
        setRefreshProvider(data.config?.provider === 'gemini' ? 'gemini' : 'ollama');
      }
    } catch (err) {
      console.error('Failed to load AI config:', err);
    }
  }, []);

  // Background sync handler
  const triggerInboxSync = async (isLaunch = false, providerOverride?: 'ollama' | 'gemini') => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/inboxes/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(providerOverride ? { provider: providerOverride } : {})
      });
      const data = await res.json();
      const failures: SyncResult[] = Array.isArray(data.results)
        ? data.results.filter((r: SyncResult) => r.error)
        : [];

      if (data.totalNew > 0) {
        setSyncNotice(`Synced ${data.totalNew} new newsletter${data.totalNew === 1 ? '' : 's'} from your inboxes`);
        setTimeout(() => setSyncNotice(null), 5000);
      } else if (failures.length > 0) {
        const detail = failures[0].error || 'Unknown error';
        const shortDetail = detail.length > 220 ? `${detail.slice(0, 217)}…` : detail;
        setSyncNotice(`Sync issue — ${failures[0].sourceName}: ${shortDetail}`);
        setTimeout(() => setSyncNotice(null), 10000);
      } else if (!isLaunch) {
        setSyncNotice(data.message || (data.success ? 'Inbox is up to date' : data.error || 'Sync failed'));
        setTimeout(() => setSyncNotice(null), 4000);
      }

      // Always refresh the feed after an attempt: existing rows may have been
      // updated even when the provider reported nothing new.
      loadNewsletters();
    } catch (err) {
      console.error('Sync error:', err);
      if (!isLaunch) {
        setSyncNotice('Could not reach the sync service. Check the server logs.');
        setTimeout(() => setSyncNotice(null), 6000);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // On mount: Instant local load + background delta-sync + check URL params
  useEffect(() => {
    loadCategoriesAndThemes();
    loadSources();
    loadNewsletters();
    loadAiConfig();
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

  // Reload newsletters when the active sources or filters change
  useEffect(() => {
    activeSourceIdsRef.current = activeSourceIds;
    loadNewsletters();
  }, [activeSourceIds, loadNewsletters]);

  // Refresh with a chosen labelling route (hold-to-choose on the Refresh button)
  const handleRefreshWithProvider = (provider: 'ollama' | 'gemini') => {
    setRefreshProvider(provider);
    fetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider })
    }).catch(err => console.error('Failed to save default AI route:', err));
    triggerInboxSync(false, provider);
  };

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

  // Update read/archived state for a newsletter
  const handleUpdateNewsletterState = async (
    id: string,
    patch: NewsletterStatePatch
  ) => {
    const now = new Date().toISOString();
    const current = newsletters.find(nl => nl.id === id);
    if (!current) return;

    const view: NewsletterView = archiveView ? 'archive' : 'feed';
    const next = applyNewsletterState(
      {
        publishedAt: current.received_at,
        isRead: Boolean(current.is_read),
        readAt: current.read_at || null,
        isArchived: current.is_archived,
        archivedAt: current.archived_at,
        expiresAt: current.expires_at
      },
      patch,
      now
    );
    const before = getNewsletterPlacement(current);
    const after = getNewsletterPlacement({
      is_read: next.isRead,
      is_archived: next.isArchived
    });
    const afterBelongs = newsletterBelongsInView(view, {
      is_read: next.isRead,
      is_archived: next.isArchived
    });

    // Optimistic UI update: patch the row, or drop it when it no longer
    // belongs in the active view (read and archived rows leave the feed).
    setNewsletters(prev =>
      prev.flatMap(nl => {
        if (nl.id !== id) return [nl];
        const updated = {
          ...nl,
          is_read: next.isRead,
          read_at: next.readAt,
          is_archived: next.isArchived,
          archived_at: next.archivedAt,
          expires_at: next.expiresAt
        };
        return afterBelongs ? [updated] : [];
      })
    );

    if (!afterBelongs) {
      setExpandedReadId(prev => (prev === id ? null : prev));
    }

    if (before !== after) {
      setCounts(prev => ({
        feed: prev.feed + Number(after === 'feed') - Number(before === 'feed'),
        read: prev.read + Number(after === 'read') - Number(before === 'read'),
        archived: prev.archived + Number(after === 'archived') - Number(before === 'archived'),
        archive: prev.archive + Number(after !== 'feed') - Number(before !== 'feed')
      }));
    }

    try {
      const res = await fetch(`/api/newsletters/${id}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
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
  const archivedCards = newsletters.filter(nl => getNewsletterPlacement(nl) === 'archived');
  const readNewsletters = newsletters.filter(nl => getNewsletterPlacement(nl) === 'read');
  const visibleCount = archiveView ? counts.archive : counts.feed;
  const totalAvailableSources = sources.length + 1; // +1 for sample
  const isFilteringSources = activeSourceIds.length < totalAvailableSources;

  return (
    <div className="min-h-screen bg-[var(--background)] flex flex-col transition-colors selection:bg-amber-100 selection:text-amber-900">
      
      {/* Top Navigation & App Bar */}
      <Header
        viewMode={viewMode}
        onToggleViewMode={setViewMode}
        onRefreshInbox={() => triggerInboxSync(false)}
        onRefreshWithProvider={handleRefreshWithProvider}
        refreshProvider={refreshProvider}
        isRefreshing={isSyncing}
        onOpenSettings={() => setIsSettingsOpen(true)}
        archiveView={archiveView}
        onToggleArchiveView={() => {
          setArchiveView(value => !value);
          setExpandedReadId(null);
        }}
        archiveCount={counts.archive}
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
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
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
              {archiveView ? 'Read & Archived' : activeCategory ? activeCategory.name : 'All Subscriptions'}
            </span>
            <span>•</span>
            <span>{visibleCount} {visibleCount === 1 ? 'publication' : 'publications'}</span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
            <ChineseCloudIcon size={16} isArchived={false} className="!p-0" />
            <span>{archiveView ? 'Read items expire after 1 year; archived items stay forever' : 'Click the cloud on an article to read or archive it'}</span>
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
                <ChineseCloudIcon size={52} isArchived={archiveView} className="mb-3 text-stone-300 dark:text-stone-700" />
                <h3 className="text-base font-serif font-bold text-stone-800 dark:text-stone-200 mb-1">
                  {archiveView ? 'Nothing read or archived yet' : 'No newsletters found'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mb-5 leading-relaxed">
                  {archiveView
                    ? 'Mark a newsletter as read to move it here, or archive it to keep the full issue forever. Read items expire after one year.'
                    : 'Connect your Gmail or Outlook account via OAuth in Settings, or select another category stream.'}
                </p>
                {!archiveView && (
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
        ) : archiveView ? (
          <div className="space-y-4">
            {archivedCards.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                  <span>Archived</span>
                  <span className="font-mono">{counts.archived}</span>
                </div>
                {archivedCards.map(nl => {
                  const cardTheme = nl.category_id ? themes[nl.category_id] : undefined;
                  return (
                    <NewsletterCard
                      key={nl.id}
                      newsletter={nl}
                      globalViewMode={viewMode}
                      theme={cardTheme}
                      onUpdateState={handleUpdateNewsletterState}
                    />
                  );
                })}
              </section>
            )}

            {readNewsletters.length > 0 && (
              <section className="pt-2">
                <div className="flex items-center justify-between px-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                  <span>Read</span>
                  <span className="font-mono">{counts.read}</span>
                </div>
                <div className="divide-y divide-stone-100 dark:divide-stone-800 rounded-xl border border-stone-200/70 dark:border-stone-800/80 bg-white dark:bg-stone-900">
                  {readNewsletters.map(nl => {
                    const expanded = expandedReadId === nl.id;
                    const cardTheme = nl.category_id ? themes[nl.category_id] : undefined;
                    return (
                      <div key={nl.id}>
                        <button
                          type="button"
                          onClick={() => setExpandedReadId(expanded ? null : nl.id)}
                          aria-expanded={expanded}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/50"
                        >
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-stone-800 dark:text-stone-100">
                            {nl.subject}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-stone-400">
                            {formatNewsletterDate(nl.received_at)}
                          </span>
                          {expanded ? (
                            <ChevronUp className="h-4 w-4 shrink-0 text-stone-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
                          )}
                        </button>
                        {expanded && (
                          <div className="px-2 pb-2 sm:px-4">
                            <NewsletterCard
                              newsletter={nl}
                              globalViewMode={viewMode}
                              theme={cardTheme}
                              onUpdateState={handleUpdateNewsletterState}
                              defaultExpanded
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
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
                  onUpdateState={handleUpdateNewsletterState}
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
          loadNewsletters();
          loadAiConfig();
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
