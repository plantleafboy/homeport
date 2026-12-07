export type SyncDecision = 'insert' | 'update' | 'skip';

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
