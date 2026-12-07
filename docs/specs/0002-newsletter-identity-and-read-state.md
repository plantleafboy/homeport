# Newsletter identity hash and read/archive state

- Issue: https://github.com/plantleafboy/homeport/issues/2
- Status: ready-for-agent
- Label: ready-for-agent

This file mirrors the GitHub issue for repository history. The issue remains
the source of truth for triage and implementation.

> **Implementation amendment (2026-12-07).** The cloud control shipped as a
> full-height floating side rail, not a compact bubble: Read on top, Archived
> below, 64px wide, no title or descriptions because the width cannot hold
> them. It closes on pointer leave, blur, Escape and outside pointerdown. This
> supersedes the bubble wording in the spec; the identity, read state and
> tombstone decisions are unchanged. The animation and full-height rail were
> approved after the prototype on commit `6bc582b`.
>
> **Schema note.** SQLite cannot add `NOT NULL` to an existing column without
> rebuilding the table, so `dedupe_key` is nullable at the schema level. The
> migration backfills every row, the application always supplies it, and a
> unique index enforces uniqueness where no legacy duplicates remain.
>
> **Feed amendment (2026-12-08).** Read state now removes a newsletter from the
> main feed. The feed is the unread queue; read and archived newsletters live in
> the "Read & Archived" view, where read-only rows appear as a compact title and
> date list. User story 6 below ("read newsletters remain visible in the feed")
> is superseded by issue #3.

---
## Problem Statement

Newsletters are currently recognised by provider message IDs: Gmail and Outlook use the provider message ID, and IMAP uses the mailbox UID. That works while the ID stays stable, but it does not protect against provider ID changes, IMAP UID resets, or the same publication arriving through another source. It also means the app has no durable way to say "I have already read this" or "I have deliberately archived this" when the provider presents it again.

There is also no read state. The cloud icon only archives. Users want to mark a newsletter as read or archived, keep the feed state, and have future syncs skip the work of downloading and labelling items they have already handled.

## Solution

Give every newsletter a stable identity hash derived from its email provider, published date, sender and subject. Store that key on the newsletter and in a small tombstone registry for read items whose content has expired. Before downloading a full message, the sync computes the key and skips it when it is already read, archived, or tombstoned.

Replace the cloud icon's direct archive click with a hover/focus bubble that offers two independent actions: Read/Unread and Archived/Unarchive. Archived newsletters keep their full content forever. Read newsletters follow the normal one-year retention, but their key is retained as a tombstone so they are not pulled again.

## User Stories

1. As a reader, I want each newsletter to have a stable identity, so that the same publication is recognised even when the provider changes its message ID.
2. As a reader, I want the identity to use the provider and published date, so that the key matches the way I think about a newsletter issue.
3. As a reader, I want sender and subject included in the identity, so that two different newsletters from the same provider on the same day are not treated as one.
4. As a reader, I want a read newsletter to be skipped on future syncs, so that the app does not re-download and re-label something I have already dealt with.
5. As a reader, I want an archived newsletter to be skipped on future syncs, so that it is not duplicated.
6. As a reader, I want read newsletters to remain visible in the feed, so that I can still refer to them until they expire.
7. As a reader, I want archived newsletters to keep their full content permanently, so that the cloud archive remains a real archive.
8. As a reader, I want read newsletters to follow the one-year retention, so that storage does not grow without limit.
9. As a reader, I want a read newsletter that expires to leave a tombstone key, so that it is not pulled again after its content is deleted.
10. As a reader, I want to hover over the cloud icon and see a small bubble, so that I can choose Read or Archived without leaving the feed.
11. As a reader, I want the bubble to show the current state of both flags, so that I know whether the newsletter is read or archived before clicking.
12. As a reader, I want to toggle Read and Unread independently, so that marking something read does not archive it.
13. As a reader, I want to toggle Archived and Unarchive independently, so that I can restore the one-year retention without changing the read state.
14. As a reader, I want the bubble to open on hover and focus, so that I can use it with a mouse or keyboard.
15. As a reader on a phone, I want tapping the cloud icon to open the same bubble, so that touch users can reach both actions.
16. As a reader, I want the bubble to close when I move away or press Escape, so that it does not block the feed.
17. As a reader, I want the card to show a subtle read indicator, so that I can scan the feed for unread items.
18. As a reader, I want read and archived changes to save immediately, so that I do not need a separate save step.
19. As a reader, I want the card to update optimistically and revert on failure, so that the action feels instant and errors are visible.
20. As a reader, I want existing archived newsletters to keep their archived state, so that this feature does not reset my archive.
21. As a reader, I want existing newsletters to receive a backfilled identity, so that the new sync skip logic applies to the existing feed.
22. As a reader, I want duplicate existing rows with the same identity to be resolved sensibly, so that the archive and read state are not lost.
23. As a reader, I want the sync count to exclude skipped read and archived items, so that "new newsletters" means genuinely new work.
24. As a reader, I want sync to avoid downloading full bodies for skipped items, so that sync stays fast and uses less provider quota.
25. As a developer, I want one identity/state service seam, so that hashing, skip decisions and state transitions can be tested without a database, network or browser.
26. As a developer, I want the identity hash to be deterministic across syncs, so that the same message always produces the same key.
27. As a developer, I want normalisation rules for date, sender and subject, so that whitespace and case do not create duplicate keys.
28. As a developer, I want the provider to be part of the key, so that Gmail, Outlook and IMAP copies remain distinct.
29. As a developer, I want tombstones to be a separate table, so that deleting content does not lose the read suppression key.
30. As a developer, I want a single newsletter state endpoint, so that the bubble does not coordinate separate read and archive requests.

## Implementation Decisions

### Identity hash

Add a newsletter identity service with one pure entry point that accepts provider, published date, sender email and subject and returns a deterministic key.

- Provider values: `gmail`, `outlook`, `imap`, and `sample` for curated rows.
- Published date: the stored `received_at` value, normalised to an ISO UTC timestamp. This is the parsed Date header for IMAP, the Gmail Date header, and `receivedDateTime` for Outlook.
- Sender: lowercased, trimmed email address.
- Subject: trimmed, lowercased, with runs of whitespace collapsed.
- Hash: SHA-256 over `provider|normalisedDate|normalisedSender|normalisedSubject`, stored as a 64-character hex string.
- Provider plus date alone is not unique. Sender and subject are included to prevent different newsletters from the same provider and day being skipped as one.

The provider message ID remains the row primary key. The identity hash is a second, stable lookup key, not a replacement for the primary key.

### Schema

- `newsletters.dedupe_key TEXT NOT NULL`, with an index for lookup. A unique index is preferred after the backfill resolves existing duplicates.
- `newsletters.is_read INTEGER NOT NULL DEFAULT 0`.
- `newsletters.read_at TEXT`.
- Existing `is_archived`, `archived_at` and `expires_at` keep their current meaning.
- New `newsletter_tombstones` table: `dedupe_key` primary key, `provider`, `first_seen_at`, `reason`, `created_at`.
- The API returns `is_read`, `read_at` and `dedupe_key` alongside the existing newsletter fields.

### Backfill and migration

- Add the columns and table in the startup migration.
- Backfill `dedupe_key` for every existing newsletter from its source provider, `received_at`, `sender_email` and `subject`. Curated rows with no source use `sample`.
- If existing rows share a key, keep the strongest row in this order: archived, then read, then newest `received_at`. Log the number of duplicates resolved.
- Create the unique index after the backfill.

### Sync behaviour

The sync pipeline uses the identity key before downloading a full body.

1. Fast path: if the provider message ID already exists, skip as today.
2. Fetch the metadata needed for identity: Gmail message metadata headers, Outlook list fields, or the IMAP envelope.
3. Compute the identity key.
4. If a newsletter row with that key is read or archived, or a tombstone exists, skip the message without downloading its body, parsing it, classifying it or calling AI.
5. If an unread, unarchived row exists, update its content and labels rather than inserting a duplicate.
6. Otherwise download the full body and insert a new row with the identity key.

The sync count counts only genuinely inserted or updated rows, never skipped read/archived/tombstoned items.

### Read and archive semantics

- Read and archived are independent flags.
- Marking read sets `is_read = 1` and `read_at = now`. Marking unread clears both.
- Marking archived sets `is_archived = 1`, `archived_at = now` and `expires_at = null`. Unarchiving restores `expires_at` to `received_at + 365 days`.
- Archiving does not automatically mark a newsletter read, and marking read does not archive it.
- Archived rows are never purged.
- Read rows follow normal retention. Before deleting an expired read row, insert a tombstone with the same `dedupe_key` and `reason = 'read'`.
- A tombstone causes future syncs to skip that identity.
- The existing one-year purge continues to delete unread, unarchived rows without creating tombstones.

### API

Replace the direct archive-only mutation with one state endpoint:

`POST /api/newsletters/:id/state`

Request: `{ isRead?: boolean, isArchived?: boolean }`.

Response: `{ success, id, isRead, readAt, isArchived, expiresAt }`.

The existing archive route can remain as a compatibility alias that delegates to the same state logic. The bubble uses the state endpoint.

### UI: cloud bubble

Replace the cloud button's direct archive click with a small popover anchored to the cloud icon.

- Opens on hover and on keyboard focus; click or tap also opens it for touch users.
- Shows the current newsletter title context and two rows: Read/Unread and Archived/Unarchive.
- Each row shows its current state with a check or filled indicator and a short description.
- Selecting a row calls the state endpoint and updates the card optimistically, reverting on error.
- Closes on pointer leave, blur, Escape, or a click outside.
- Uses a small pointer/arrow and the existing auspicious cloud icon; visually a compact bubble, not a full modal.
- The card shows a subtle read state, for example a small "Read" pill or reduced emphasis on the title, without hiding the item.
- The bubble must remain usable at phone width and with keyboard focus.

### Events and interactions

- No automatic read marking on scroll or expand; read is explicit.
- No bulk mark-read in this feature.
- The read and archived state survives reloads and syncs because it is stored on the row.

## Testing Decisions

A good test asserts external behaviour: the key produced for an input, the sync decision for a key, and the next state after a read/archive transition. Tests do not assert private helper structure or SQL strings.

Add Vitest as the test runner with a `test` script. There is no existing suite; this establishes the prior art: pure unit tests around the identity/state service, with no network, database or browser.

The service seam covers:

1. The same provider, date, sender and subject always produce the same key.
2. Case and whitespace differences in sender or subject produce the same normalised key.
3. Different providers produce different keys for otherwise identical metadata.
4. Different subjects on the same provider and day produce different keys.
5. A read row produces a skip decision.
6. An archived row produces a skip decision.
7. A tombstone produces a skip decision.
8. An unread, unarchived existing row produces an update decision, not insert or skip.
9. No existing row produces an insert decision.
10. Marking read sets `is_read` and `read_at`; unread clears them.
11. Archiving sets `is_archived`, `archived_at` and a null expiry; unarchiving restores the one-year expiry.
12. Read and archive transitions do not accidentally change each other.
13. The purge decision creates a tombstone for read rows and does not purge archived rows.
14. Backfill produces a key for sample rows and provider rows.
15. Duplicate backfill resolution prefers archived over read over newest.

The state API and the cloud bubble are verified manually: toggle read, toggle archive, reload, sync, confirm the item is skipped and the state persists. The sync metadata-before-body path is verified against Gmail/Outlook/IMAP with a read and an archived item.

## Out of Scope

- Cross-provider deduplication. The provider is part of the key, so the same publication in Gmail and Outlook remains two rows.
- Automatic read marking on scroll, expand or time.
- Read/unread filtering, bulk actions, or a separate unread inbox.
- Re-pulling or restoring a tombstoned newsletter from the UI.
- Changing the provider message ID primary key.
- IMAP UIDVALIDITY migration beyond the identity key.
- Changes to stream classification, tags, search, sync period or AI providers.
- Encrypting the database or credentials.
- Push notifications for new newsletters.

## Further Notes

- The identity key is a safety net, not a content hash. It intentionally does not read the body, so it can be computed before downloading a message.
- Two legitimate newsletters with identical provider, date, sender and subject would collide. That is rare; the unique index makes the collision visible instead of silently duplicating.
- The backfill must run before the unique index; otherwise existing duplicates block startup.
- Tombstones are tiny and should be kept indefinitely; they are the only reason a purged read newsletter stays suppressed.
- The archive path already stores raw and clean HTML forever by setting `expires_at` to null. This feature must not weaken that.
- The existing cloud icon component can be wrapped or replaced, but the new bubble must not nest buttons.
- Manual verification should include the phone layout and keyboard-only use.

