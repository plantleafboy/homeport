'use client';

/**
 * PROTOTYPE - not production code.
 *
 * Three radically different looks for the newsletter read/archive cloud
 * control, switchable with ?variant=A|B|C and the floating bottom bar.
 * State is in-memory only; nothing here persists or calls the API.
 */

import React, { useEffect, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, Cloud, Sparkles } from 'lucide-react';
import { ChineseCloudIcon } from '@/components/ChineseCloudIcon';

type Variant = 'A' | 'B' | 'C';

interface MockNewsletter {
  id: string;
  sender: string;
  stream: string;
  tags: string[];
  date: string;
  readMins: number;
  subject: string;
  snippet: string;
  read: boolean;
  archived: boolean;
}

const INITIAL_ITEMS: MockNewsletter[] = [
  {
    id: '1',
    sender: 'The Pragmatic Architect',
    stream: 'Technology',
    tags: ['SQLite', 'Local-first', 'Architecture'],
    date: 'Dec 7, 2026',
    readMins: 6,
    subject: 'Issue #184: Scaling High-Throughput SQLite and Local-First Architectures',
    snippet:
      'Embedded databases, edge execution, and zero-latency local caching are quietly replacing complex microservice tiers in modern applications.',
    read: false,
    archived: false
  },
  {
    id: '2',
    sender: 'UnderTheRadar',
    stream: 'Culture & Arts',
    tags: ['Gigs', 'Canterbury', 'Live music'],
    date: 'Dec 6, 2026',
    readMins: 2,
    subject: 'Gigs this week in Canterbury',
    snippet:
      'TICKETS: Peter & The Test Tube Babies, Midwave Breaks, Album Release Tour, Post-Punk Xmas Party, UK Indie-Folk.',
    read: true,
    archived: false
  },
  {
    id: '3',
    sender: 'The Drive',
    stream: 'Technology',
    tags: ['Cars', 'EV', 'Porsche'],
    date: 'Dec 5, 2026',
    readMins: 3,
    subject: 'The 718 Boxster EV is so good you would not know it is electric',
    snippet:
      'A quiet, precise sports car that happens to be electric. The steering, the balance, and the way it gathers speed.',
    read: true,
    archived: true
  }
];

const VARIANTS: Array<{ key: Variant; name: string }> = [
  { key: 'A', name: 'Floating card' },
  { key: 'B', name: 'Side rail' },
  { key: 'C', name: 'Split pill' }
];

function StateLine({ item }: { item: MockNewsletter }) {
  return (
    <span className="font-mono text-[10px] text-stone-400 dark:text-stone-500">
      read={String(item.read)} archived={String(item.archived)}
    </span>
  );
}

function ReadRow({
  item,
  onToggle
}: {
  item: MockNewsletter;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors ${
        item.read
          ? 'border-amber-300/70 bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-500/10'
          : 'border-transparent hover:border-stone-200 hover:bg-stone-50 dark:hover:border-stone-700 dark:hover:bg-stone-800/60'
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          item.read
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'
        }`}
      >
        <BookOpen className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold text-stone-800 dark:text-stone-100">
          {item.read ? 'Read' : 'Mark as read'}
        </span>
        <span className="block text-[10px] text-stone-500 dark:text-stone-400">
          {item.read ? 'Skipped on future syncs' : 'Hide from future pulls'}
        </span>
      </span>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          item.read
            ? 'border-amber-500 bg-amber-500 text-white'
            : 'border-stone-300 dark:border-stone-600'
        }`}
      >
        {item.read && <Check className="h-3 w-3 stroke-[3]" />}
      </span>
    </button>
  );
}

function ArchiveRow({
  item,
  onToggle
}: {
  item: MockNewsletter;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors ${
        item.archived
          ? 'border-amber-300/70 bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-500/10'
          : 'border-transparent hover:border-stone-200 hover:bg-stone-50 dark:hover:border-stone-700 dark:hover:bg-stone-800/60'
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          item.archived
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'
        }`}
      >
        <Cloud className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold text-stone-800 dark:text-stone-100">
          {item.archived ? 'Archived' : 'Archive'}
        </span>
        <span className="block text-[10px] text-stone-500 dark:text-stone-400">
          {item.archived ? 'Preserved forever' : 'Keep the full issue forever'}
        </span>
      </span>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          item.archived
            ? 'border-amber-500 bg-amber-500 text-white'
            : 'border-stone-300 dark:border-stone-600'
        }`}
      >
        {item.archived && <Check className="h-3 w-3 stroke-[3]" />}
      </span>
    </button>
  );
}

function VariantA({
  item,
  onToggleRead,
  onToggleArchive
}: {
  item: MockNewsletter;
  onToggleRead: () => void;
  onToggleArchive: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Read and archive options"
        onClick={() => setOpen(value => !value)}
        className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
          item.archived
            ? 'bg-amber-500/10 text-amber-500'
            : 'text-stone-400 hover:bg-stone-100 hover:text-amber-600 dark:hover:bg-stone-800'
        }`}
      >
        <ChineseCloudIcon size={30} isArchived={item.archived} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Newsletter actions"
          className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-stone-200 bg-white p-2.5 shadow-xl dark:border-stone-700 dark:bg-stone-900"
        >
          <span className="absolute -top-1.5 right-4 h-3 w-3 rotate-45 border-l border-t border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900" />
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
              This issue
            </span>
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <div className="space-y-1">
            <ReadRow item={item} onToggle={onToggleRead} />
            <ArchiveRow item={item} onToggle={onToggleArchive} />
          </div>
          <p className="mt-2 px-1.5 text-[10px] text-stone-400">
            Changes save immediately.
          </p>
        </div>
      )}
    </div>
  );
}

const CLOUD_TRACE_PATHS = [
  'M 12,85 C 32,83 50,75 64,62 C 74,52 85,45 102,46 C 118,47 128,60 121,76 C 114,90 96,93 86,85 C 79,78 81,67 90,65 C 97,63 103,70 101,75',
  'M 103,46 C 114,30 134,26 150,34 C 168,43 174,62 163,80 C 155,92 140,96 130,90 C 122,84 123,73 133,69 C 141,66 148,73 145,79',
  'M 124,94 C 130,106 145,112 158,106 C 168,101 170,89 162,82 C 156,76 146,78 144,85 C 143,90 148,95 153,93',
  'M 12,85 C 38,98 70,108 106,109 C 118,109 123,101 125,94'
];

function TracingCloud({ size = 33, isArchived }: { size?: number; isArchived: boolean }) {
  const height = Math.round(size * 0.58);

  return (
    <span
      className={`relative inline-flex items-center justify-center ${
        isArchived ? 'text-amber-500' : 'text-stone-400 group-hover:text-amber-500'
      }`}
      style={{ width: size, height }}
    >
      <ChineseCloudIcon size={size} isArchived={isArchived} />
      <svg
        className="cloud-trace pointer-events-none absolute inset-0 h-full w-full text-amber-600 dark:text-amber-200"
        viewBox="0 0 200 115"
        fill="none"
        aria-hidden="true"
      >
        {CLOUD_TRACE_PATHS.map((path, index) => (
          <path
            key={index}
            d={path}
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <style>{`
        @keyframes cloud-trace {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -420; }
        }
        .cloud-trace path {
          stroke-dasharray: 88 332;
          animation: cloud-trace 12.3s linear infinite;
        }
        .cloud-trace path:nth-child(2) { animation-delay: -5s; }
        .cloud-trace path:nth-child(3) { animation-delay: -9s; }
        .cloud-trace path:nth-child(4) { animation-delay: -12s; }
        @media (prefers-reduced-motion: reduce) {
          .cloud-trace path { animation: none; }
        }
      `}</style>
    </span>
  );
}

function VariantB({
  item,
  onToggleRead,
  onToggleArchive,
  children
}: {
  item: MockNewsletter;
  onToggleRead: () => void;
  onToggleArchive: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseLeave={() => setOpen(false)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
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
        className={`group absolute right-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
          item.archived
            ? 'bg-amber-500/10 text-amber-500'
            : 'hover:bg-stone-100 dark:hover:bg-stone-800'
        }`}
      >
        <TracingCloud size={33} isArchived={item.archived} />
      </button>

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
            onClick={onToggleRead}
            aria-label={item.read ? 'Mark unread' : 'Mark read'}
            className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${
              item.read
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                : 'text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-stone-800/60'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Read</span>
            {item.read && <Check className="h-3 w-3 stroke-[3]" />}
          </button>

          <span className="h-px w-full bg-stone-200 dark:bg-stone-700" />

          <button
            type="button"
            onClick={onToggleArchive}
            aria-label={item.archived ? 'Unarchive' : 'Archive'}
            className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${
              item.archived
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                : 'text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-stone-800/60'
            }`}
          >
            <Cloud className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Archived</span>
            {item.archived && <Check className="h-3 w-3 stroke-[3]" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function VariantC({
  item,
  onToggleRead,
  onToggleArchive
}: {
  item: MockNewsletter;
  onToggleRead: () => void;
  onToggleArchive: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label="Read and archive options"
        onClick={() => setOpen(value => !value)}
        className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
          item.archived
            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
            : 'border-stone-200 bg-white text-stone-400 hover:border-amber-300 hover:text-amber-600 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800'
        }`}
      >
        <ChineseCloudIcon size={28} isArchived={item.archived} />
      </button>

      <div
        className={`flex items-center overflow-hidden rounded-r-full border-y border-r transition-all duration-200 ${
          open ? 'max-w-[240px] opacity-100' : 'max-w-0 border-transparent opacity-0'
        } border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900`}
      >
        <button
          type="button"
          onClick={onToggleRead}
          className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-[11px] font-semibold transition-colors ${
            item.read
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          {item.read ? 'Read' : 'Read'}
          {item.read && <Check className="h-3 w-3 stroke-[3]" />}
        </button>
        <span className="h-4 w-px bg-stone-200 dark:bg-stone-700" />
        <button
          type="button"
          onClick={onToggleArchive}
          className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-[11px] font-semibold transition-colors ${
            item.archived
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
          }`}
        >
          <Cloud className="h-3.5 w-3.5" />
          {item.archived ? 'Archived' : 'Archive'}
          {item.archived && <Check className="h-3 w-3 stroke-[3]" />}
        </button>
      </div>
    </div>
  );
}

function PrototypeCard({
  item,
  variant,
  onChange
}: {
  item: MockNewsletter;
  variant: Variant;
  onChange: (patch: Partial<Pick<MockNewsletter, 'read' | 'archived'>>) => void;
}) {
  const control =
    variant === 'A' ? (
      <VariantA item={item} onToggleRead={() => onChange({ read: !item.read })} onToggleArchive={() => onChange({ archived: !item.archived })} />
    ) : variant === 'C' ? (
      <VariantC item={item} onToggleRead={() => onChange({ read: !item.read })} onToggleArchive={() => onChange({ archived: !item.archived })} />
    ) : null;

  const card = (
    <article
      className={`rounded-2xl border border-stone-200/80 bg-white p-5 transition-opacity dark:border-stone-800 dark:bg-stone-900 ${
        item.read ? 'opacity-80' : ''
      }`}
    >
      <div className={`flex items-start justify-between gap-3 ${variant === 'B' ? 'pr-14' : ''}`}>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-semibold text-stone-900 dark:text-stone-100">{item.sender}</span>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
            {item.stream}
          </span>
          {item.read && (
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
              Read
            </span>
          )}
          {item.tags.map(tag => (
            <span
              key={tag}
              className="rounded-full border border-stone-200/70 bg-stone-50 px-1.5 py-0.5 text-[10px] text-stone-500 dark:border-stone-700/60 dark:bg-stone-800/60 dark:text-stone-400"
            >
              {tag}
            </span>
          ))}
          <span className="text-stone-400">•</span>
          <span className="text-stone-400">{item.date}</span>
          <span className="text-stone-400">• {item.readMins}m read</span>
        </div>
        {control}
      </div>

      <h2 className="mt-4 font-serif text-lg font-bold leading-snug text-stone-900 dark:text-stone-100">
        {item.subject}
      </h2>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
        {item.snippet}
      </p>

      <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 dark:border-stone-800">
        <StateLine item={item} />
        <span className="text-[10px] text-stone-400">
          {item.archived ? 'Preserved forever' : 'Expires in 365d'}
        </span>
      </div>
    </article>
  );

  if (variant === 'B') {
    return (
      <VariantB
        item={item}
        onToggleRead={() => onChange({ read: !item.read })}
        onToggleArchive={() => onChange({ archived: !item.archived })}
      >
        {card}
      </VariantB>
    );
  }

  return card;
}

function Switcher({
  variant,
  onChange
}: {
  variant: Variant;
  onChange: (next: Variant) => void;
}) {
  if (process.env.NODE_ENV === 'production') return null;

  const current = VARIANTS.find(entry => entry.key === variant) ?? VARIANTS[0];
  const cycle = (direction: number) => {
    const index = VARIANTS.findIndex(entry => entry.key === variant);
    const next = VARIANTS[(index + direction + VARIANTS.length) % VARIANTS.length];
    onChange(next.key);
  };

  return (
    <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-stone-700 bg-stone-900 px-2 py-1.5 text-stone-100 shadow-xl">
      <button
        type="button"
        onClick={() => cycle(-1)}
        aria-label="Previous variant"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-stone-800"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-[132px] text-center text-[11px] font-semibold tracking-wide">
        {current.key} ({current.name})
      </span>
      <button
        type="button"
        onClick={() => cycle(1)}
        aria-label="Next variant"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-stone-800"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function CloudBubblePrototypePage() {
  const [variant, setVariant] = useState<Variant>('A');
  const [items, setItems] = useState<MockNewsletter[]>(INITIAL_ITEMS);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('variant');
    if (fromUrl === 'A' || fromUrl === 'B' || fromUrl === 'C') {
      setVariant(fromUrl);
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const index = VARIANTS.findIndex(entry => entry.key === variant);
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const next = VARIANTS[(index + direction + VARIANTS.length) % VARIANTS.length];
      setVariant(next.key);
      const url = new URL(window.location.href);
      url.searchParams.set('variant', next.key);
      window.history.replaceState({}, '', url);
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant]);

  const changeVariant = (next: Variant) => {
    setVariant(next);
    const url = new URL(window.location.href);
    url.searchParams.set('variant', next);
    window.history.replaceState({}, '', url);
  };

  const updateItem = (id: string, patch: Partial<Pick<MockNewsletter, 'read' | 'archived'>>) => {
    setItems(previous => previous.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-8 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center gap-2">
          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
            Prototype
          </span>
          <span className="text-[11px] text-stone-400">Not production code</span>
        </div>

        <h1 className="font-serif text-2xl font-bold">Read and archive cloud control</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-500 dark:text-stone-400">
          Three different structures for the same action. Hover the cloud icon. Switch with the
          bottom bar or the left/right arrow keys. Nothing here is saved.
        </p>

        <div className="mt-6 space-y-4">
          {items.map(item => (
            <PrototypeCard
              key={item.id}
              item={item}
              variant={variant}
              onChange={patch => updateItem(item.id, patch)}
            />
          ))}
        </div>

        <p className="mt-6 text-center text-[10px] text-stone-400">
          PROTOTYPE - {variant} ({VARIANTS.find(entry => entry.key === variant)?.name})
        </p>
      </div>

      <Switcher variant={variant} onChange={changeVariant} />
    </main>
  );
}
