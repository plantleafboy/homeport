export type SyncDecision = 'insert' | 'update' | 'skip';

export type NewsletterView = 'feed' | 'archive' | 'all';

export type NewsletterPlacement = 'feed' | 'read' | 'archived';

export interface NewsletterStatePatch {
  isRead?: boolean;
  isArchived?: boolean;
}

export interface NewsletterState {
  isRead: boolean;
  readAt: string | null;
  isArchived: boolean;
  archivedAt: string | null;
  expiresAt: string | null;
}

export interface NewsletterStateInput extends NewsletterState {
  publishedAt: string;
}

/**
 * Picks the row to keep when a backfill produces the same identity more than
 * once: archived beats read, then read beats unread, then newest wins.
 */
export function chooseDuplicateKeeper<T extends {
  is_archived?: boolean;
  is_read?: boolean;
  received_at: string;
}>(rows: T[]): T | null {
  if (rows.length === 0) return null;
  return [...rows].sort((a, b) => {
    const archived = Number(Boolean(b.is_archived)) - Number(Boolean(a.is_archived));
    if (archived !== 0) return archived;
    const read = Number(Boolean(b.is_read)) - Number(Boolean(a.is_read));
    if (read !== 0) return read;
    return b.received_at.localeCompare(a.received_at);
  })[0];
}

export function decideSyncAction(input: {
  existing?: { is_read?: boolean; is_archived?: boolean } | null;
  tombstone?: boolean;
}): SyncDecision {
  if (input.tombstone) return 'skip';
  if (!input.existing) return 'insert';
  if (input.existing.is_read || input.existing.is_archived) return 'skip';
  return 'update';
}

/**
 * Where a newsletter belongs in the app. Archived wins over read: a newsletter
 * that is both appears once, as an archived card.
 */
export function getNewsletterPlacement(newsletter: {
  is_read?: boolean;
  is_archived?: boolean;
}): NewsletterPlacement {
  if (newsletter.is_archived) return 'archived';
  if (newsletter.is_read) return 'read';
  return 'feed';
}

/**
 * Whether a newsletter is visible in a view. The feed is the unread queue;
 * the archive view holds anything read or permanently archived.
 */
export function newsletterBelongsInView(
  view: NewsletterView,
  newsletter: { is_read?: boolean; is_archived?: boolean }
): boolean {
  if (view === 'all') return true;
  const placement = getNewsletterPlacement(newsletter);
  return view === 'archive' ? placement !== 'feed' : placement === 'feed';
}

/**
 * SQL predicate for a view. The list query and the count query share it so the
 * visible rows and the header badge cannot disagree. COALESCE keeps legacy
 * NULL flags in step with the client placement rules.
 */
export function buildNewsletterViewClause(view: NewsletterView): string | null {
  if (view === 'feed') {
    return '(COALESCE(n.is_read, 0) = 0 AND COALESCE(n.is_archived, 0) = 0)';
  }
  if (view === 'archive') {
    return '(COALESCE(n.is_read, 0) = 1 OR COALESCE(n.is_archived, 0) = 1)';
  }
  return null;
}

/**
 * Applies a read/archive patch without letting the two flags interfere.
 * Unarchiving restores the one-year retention window from the published date.
 */
export function applyNewsletterState(
  current: NewsletterStateInput,
  patch: NewsletterStatePatch,
  now: string
): NewsletterState {
  let isRead = current.isRead;
  let readAt = current.readAt;
  let isArchived = current.isArchived;
  let archivedAt = current.archivedAt;
  let expiresAt = current.expiresAt;

  if (patch.isRead !== undefined) {
    isRead = patch.isRead;
    readAt = patch.isRead ? now : null;
  }

  if (patch.isArchived !== undefined) {
    isArchived = patch.isArchived;

    if (patch.isArchived) {
      archivedAt = now;
      expiresAt = null;
    } else {
      archivedAt = null;
      const published = new Date(current.publishedAt);
      expiresAt = Number.isNaN(published.getTime())
        ? null
        : new Date(published.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  return { isRead, readAt, isArchived, archivedAt, expiresAt };
}
