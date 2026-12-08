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

  return { dedupeKey };
}
