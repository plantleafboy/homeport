/**
 * Sender/subject rules that decide which messages are treated as newsletters.
 *
 * Patterns are case-insensitive substrings. A sender pattern like
 * `substack.com` or `digest@` matches anywhere in the From address, so both
 * full addresses and domains work.
 */
export interface NewsletterFilter {
  includeSenders: string[];
  excludeSenders: string[];
  includeKeywords: string[];
  excludeKeywords: string[];
}

export const EMPTY_NEWSLETTER_FILTER: NewsletterFilter = {
  includeSenders: [],
  excludeSenders: [],
  includeKeywords: [],
  excludeKeywords: []
};

/**
 * Account and job-alert boilerplate that should never reach the feed.
 * These are applied on top of the user's saved exclusions and cannot be
 * removed from Settings.
 */
export const PERMANENT_EXCLUDE_KEYWORDS = [
  'confirm your email',
  'finish setting',
  'new login',
  'new sign-in',
  'thanks for subscribing',
  'jobs from'
] as const;

/** Merges the permanent exclusions into a user filter without duplicates. */
export function withPermanentExclusions(filter: NewsletterFilter): NewsletterFilter {
  return {
    ...filter,
    excludeKeywords: [
      ...new Set([...PERMANENT_EXCLUDE_KEYWORDS, ...filter.excludeKeywords])
    ]
  };
}

export function parseFilterList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,]+/)
    .map(entry => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function shouldIncludeNewsletter(
  filter: NewsletterFilter,
  input: { from?: string | null; subject?: string | null }
): boolean {
  const from = (input.from || '').toLowerCase();
  const subject = (input.subject || '').toLowerCase();

  if (filter.excludeSenders.some(pattern => from.includes(pattern))) return false;
  if (filter.includeSenders.length > 0 && !filter.includeSenders.some(pattern => from.includes(pattern))) {
    return false;
  }

  if (filter.excludeKeywords.some(pattern => subject.includes(pattern))) return false;
  if (filter.includeKeywords.length > 0 && !filter.includeKeywords.some(pattern => subject.includes(pattern))) {
    return false;
  }

  return true;
}

/**
 * SQL equivalent of `shouldIncludeNewsletter` for read-time filtering.
 * Sample newsletters (no inbox source) are always kept.
 */
export function buildNewsletterFilterSql(
  filter: NewsletterFilter,
  alias = 'n'
): { clause: string; params: string[] } | null {
  const clauses: string[] = [];
  const params: string[] = [];
  const like = (pattern: string) => `%${pattern}%`;

  if (filter.includeSenders.length > 0) {
    clauses.push(
      `(${filter.includeSenders.map(() => `LOWER(${alias}.sender_email) LIKE ?`).join(' OR ')})`
    );
    params.push(...filter.includeSenders.map(like));
  }

  for (const pattern of filter.excludeSenders) {
    clauses.push(`LOWER(${alias}.sender_email) NOT LIKE ?`);
    params.push(like(pattern));
  }

  if (filter.includeKeywords.length > 0) {
    clauses.push(
      `(${filter.includeKeywords.map(() => `LOWER(${alias}.subject) LIKE ?`).join(' OR ')})`
    );
    params.push(...filter.includeKeywords.map(like));
  }

  for (const pattern of filter.excludeKeywords) {
    clauses.push(`LOWER(${alias}.subject) NOT LIKE ?`);
    params.push(like(pattern));
  }

  if (clauses.length === 0) return null;

  return {
    clause: `(${alias}.inbox_source_id IS NULL OR (${clauses.join(' AND ')}))`,
    params
  };
}
