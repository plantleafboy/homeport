import { createHash } from 'node:crypto';

export type NewsletterProvider = 'gmail' | 'outlook' | 'imap' | 'sample' | 'unknown';

export interface NewsletterIdentityInput {
  provider: NewsletterProvider;
  publishedAt: string;
  senderEmail: string;
  subject: string;
}

export interface NewsletterIdentity {
  dedupeKey: string;
  normalizedPublishedAt: string;
  normalizedSenderEmail: string;
  normalizedSubject: string;
}

export type SyncDecision = 'insert' | 'update' | 'skip';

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

function normalizeEmail(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] || value).trim().toLowerCase();
}

function normalizeSubject(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.trim() : date.toISOString();
}

/**
 * Stable newsletter identity used to recognise an issue across syncs and
 * provider ID changes. Provider and published date are the core; sender and
 * subject disambiguate same-day mail from the same provider.
 */
export function buildNewsletterIdentity(input: NewsletterIdentityInput): NewsletterIdentity {
  const provider = input.provider.toLowerCase();
  const normalizedPublishedAt = normalizeDate(input.publishedAt);
  const normalizedSenderEmail = normalizeEmail(input.senderEmail);
  const normalizedSubject = normalizeSubject(input.subject);

  const dedupeKey = createHash('sha256')
    .update([provider, normalizedPublishedAt, normalizedSenderEmail, normalizedSubject].join('|'))
    .digest('hex');

  return {
    dedupeKey,
    normalizedPublishedAt,
    normalizedSenderEmail,
    normalizedSubject
  };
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
  patch: { isRead?: boolean; isArchived?: boolean },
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
