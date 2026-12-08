import { describe, expect, it } from 'vitest';
import { buildNewsletterIdentity } from './newsletter-identity';
import { applyNewsletterState, buildNewsletterViewClause, chooseDuplicateKeeper, decideSyncAction, getNewsletterPlacement, newsletterBelongsInView } from './newsletter-state';

describe('buildNewsletterIdentity', () => {
  it('is deterministic and normalises case and whitespace', () => {
    const first = buildNewsletterIdentity({
      provider: 'gmail',
      publishedAt: '2026-12-07T10:00:00.000Z',
      senderEmail: 'Digest@Example.com',
      subject: '  Issue   #184  '
    });
    const second = buildNewsletterIdentity({
      provider: 'gmail',
      publishedAt: '2026-12-07T10:00:00Z',
      senderEmail: ' digest@example.com ',
      subject: 'issue #184'
    });

    expect(first.dedupeKey).toBe(second.dedupeKey);
    expect(first.dedupeKey).toMatch(/^[a-f0-9]{64}$/);
  });

  it('separates providers and subjects', () => {
    const base = {
      publishedAt: '2026-12-07T10:00:00.000Z',
      senderEmail: 'digest@example.com',
      subject: 'Issue #184'
    };

    const gmail = buildNewsletterIdentity({ ...base, provider: 'gmail' });
    const outlook = buildNewsletterIdentity({ ...base, provider: 'outlook' });
    const different = buildNewsletterIdentity({ ...base, provider: 'gmail', subject: 'Issue #185' });

    expect(gmail.dedupeKey).not.toBe(outlook.dedupeKey);
    expect(gmail.dedupeKey).not.toBe(different.dedupeKey);
  });
});

describe('decideSyncAction', () => {
  it('inserts when nothing matches', () => {
    expect(decideSyncAction({ existing: null, tombstone: false })).toBe('insert');
  });

  it('skips read, archived and tombstoned newsletters', () => {
    expect(decideSyncAction({ existing: { is_read: true, is_archived: false }, tombstone: false })).toBe('skip');
    expect(decideSyncAction({ existing: { is_read: false, is_archived: true }, tombstone: false })).toBe('skip');
    expect(decideSyncAction({ existing: null, tombstone: true })).toBe('skip');
  });

  it('updates an unread, unarchived existing newsletter', () => {
    expect(decideSyncAction({ existing: { is_read: false, is_archived: false }, tombstone: false })).toBe('update');
  });
});

describe('chooseDuplicateKeeper', () => {
  it('prefers archived, then read, then newest', () => {
    const rows = [
      { id: 'new', is_archived: false, is_read: false, received_at: '2026-12-07' },
      { id: 'read', is_archived: false, is_read: true, received_at: '2026-12-06' },
      { id: 'archived', is_archived: true, is_read: false, received_at: '2026-12-05' }
    ];

    expect(chooseDuplicateKeeper(rows)?.id).toBe('archived');
    expect(chooseDuplicateKeeper(rows.filter(row => !row.is_archived))?.id).toBe('read');
    expect(chooseDuplicateKeeper(rows.filter(row => !row.is_archived && !row.is_read))?.id).toBe('new');
  });
});

describe('getNewsletterPlacement', () => {
  it('puts unread, unarchived newsletters in the feed', () => {
    expect(getNewsletterPlacement({ is_read: false, is_archived: false })).toBe('feed');
  });

  it('treats read-only newsletters as read', () => {
    expect(getNewsletterPlacement({ is_read: true, is_archived: false })).toBe('read');
  });

  it('lets archived win over read', () => {
    expect(getNewsletterPlacement({ is_read: false, is_archived: true })).toBe('archived');
    expect(getNewsletterPlacement({ is_read: true, is_archived: true })).toBe('archived');
  });
});

describe('newsletterBelongsInView', () => {
  const rows = {
    feed: { is_read: false, is_archived: false },
    read: { is_read: true, is_archived: false },
    archived: { is_read: false, is_archived: true }
  };

  it('keeps only unread, unarchived rows in the feed', () => {
    expect(newsletterBelongsInView('feed', rows.feed)).toBe(true);
    expect(newsletterBelongsInView('feed', rows.read)).toBe(false);
    expect(newsletterBelongsInView('feed', rows.archived)).toBe(false);
  });

  it('keeps read and archived rows in the archive view', () => {
    expect(newsletterBelongsInView('archive', rows.feed)).toBe(false);
    expect(newsletterBelongsInView('archive', rows.read)).toBe(true);
    expect(newsletterBelongsInView('archive', rows.archived)).toBe(true);
  });

  it('keeps every row in the all view', () => {
    expect(newsletterBelongsInView('all', rows.feed)).toBe(true);
    expect(newsletterBelongsInView('all', rows.read)).toBe(true);
    expect(newsletterBelongsInView('all', rows.archived)).toBe(true);
  });
});

describe('buildNewsletterViewClause', () => {
  it('excludes read and archived rows from the feed', () => {
    expect(buildNewsletterViewClause('feed')).toBe(
      '(COALESCE(n.is_read, 0) = 0 AND COALESCE(n.is_archived, 0) = 0)'
    );
  });

  it('includes read or archived rows in the archive view', () => {
    expect(buildNewsletterViewClause('archive')).toBe(
      '(COALESCE(n.is_read, 0) = 1 OR COALESCE(n.is_archived, 0) = 1)'
    );
  });

  it('adds no predicate for the all view', () => {
    expect(buildNewsletterViewClause('all')).toBeNull();
  });
});

describe('applyNewsletterState', () => {
  const base = {
    publishedAt: '2026-12-07T10:00:00.000Z',
    isRead: false,
    readAt: null,
    isArchived: false,
    archivedAt: null,
    expiresAt: '2027-12-07T10:00:00.000Z'
  };
  const now = '2026-12-08T09:00:00.000Z';

  it('toggles read without changing archive state', () => {
    const read = applyNewsletterState(base, { isRead: true }, now);
    expect(read.isRead).toBe(true);
    expect(read.readAt).toBe(now);
    expect(read.isArchived).toBe(false);
    expect(read.expiresAt).toBe(base.expiresAt);

    const unread = applyNewsletterState(
      { ...read, publishedAt: base.publishedAt },
      { isRead: false },
      now
    );
    expect(unread.isRead).toBe(false);
    expect(unread.readAt).toBeNull();
  });

  it('archives without expiring and restores expiry on unarchive', () => {
    const archived = applyNewsletterState(base, { isArchived: true }, now);
    expect(archived.isArchived).toBe(true);
    expect(archived.archivedAt).toBe(now);
    expect(archived.expiresAt).toBeNull();
    expect(archived.isRead).toBe(false);

    const unarchived = applyNewsletterState(
      { ...archived, publishedAt: base.publishedAt },
      { isArchived: false },
      now
    );
    expect(unarchived.isArchived).toBe(false);
    expect(unarchived.archivedAt).toBeNull();
    expect(unarchived.expiresAt).toBe('2027-12-07T10:00:00.000Z');
  });
});
