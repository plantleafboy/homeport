import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { getInboxSourceForSync, insertNewsletter, updateInboxSyncStatus, getCategories, getNewsletterFilter, getSyncPeriodDays, updateNewsletterLabel, getNewsletterByDedupeKey, hasTombstone } from './db';
import { classifyNewsletter, sanitizeOriginalHtml, extractCleanArticleHtml, calculateReadingTime } from './email-parser';
import { shouldIncludeNewsletter } from './newsletter-filter';
import { classifyNewsletterBatch, classifyNewsletterCategoryLocal, AIProvider } from './ai-theme';
import { buildNewsletterIdentity, decideSyncAction } from './newsletter-identity';
import { SyncResult } from '@/types';

/**
 * Syncs a single inbox source via IMAP.
 */
export async function syncInboxSource(sourceId: string, provider?: AIProvider): Promise<SyncResult> {
  const source = getInboxSourceForSync(sourceId);
  if (!source) {
    return { sourceId, sourceName: 'Unknown', newCount: 0, error: 'Source not found' };
  }

  updateInboxSyncStatus(sourceId, 'syncing');

  const client = new ImapFlow({
    host: source.host || 'localhost',
    port: source.port || 993,
    secure: source.secure !== undefined ? source.secure : true,
    auth: {
      user: source.username,
      pass: source.password || ''
    },
    logger: false,
    emitLogs: false
  });

  let newNewslettersCount = 0;
  let highestUid = source.last_uid || 0;

  try {
    await client.connect();

    const categories = getCategories();
    const filter = getNewsletterFilter();
    const pendingLabels: Array<{ id: string; subject: string; snippet: string; sender: string }> = [];

    const lock = await client.getMailboxLock('INBOX');
    try {
      // Determine query: if last_uid > 0, fetch UIDs > last_uid.
      // Otherwise, fetch messages within the configured sync period.
      const searchCriteria: { uid?: string; since?: Date } = {};
      if (source.last_uid > 0) {
        searchCriteria.uid = `${source.last_uid + 1}:*`;
      } else {
        const sinceDate = new Date();
        sinceDate.setDate(sinceDate.getDate() - getSyncPeriodDays());
        searchCriteria.since = sinceDate;
      }

      type Envelope = {
        subject?: string;
        date?: Date;
        from?: Array<{ name?: string; address?: string }>;
      };

      // Pass 1: envelopes only. This is enough to build the identity and skip
      // read/archived/tombstoned messages before downloading their bodies.
      const candidates: Array<{ uid: number; envelope: Envelope }> = [];
      for await (const message of client.fetch(searchCriteria, {
        uid: true,
        envelope: true
      })) {
        if (message.uid > highestUid) {
          highestUid = message.uid;
        }
        if (message.envelope) {
          candidates.push({ uid: message.uid, envelope: message.envelope as Envelope });
        }
      }

      for (const candidate of candidates) {
        const envelope = candidate.envelope;
        const fromEntry = envelope.from?.[0];
        const fromAddress = fromEntry?.address || '';
        const fromName = fromEntry?.name || fromAddress;
        const subject = envelope.subject || 'Untitled Newsletter';
        const publishedAt = envelope.date ? new Date(envelope.date).toISOString() : new Date().toISOString();

        // Sender/subject rules run before the expensive body fetch.
        if (!shouldIncludeNewsletter(filter, { from: fromAddress, subject })) continue;

        const identity = buildNewsletterIdentity({
          provider: 'imap',
          publishedAt,
          senderEmail: fromAddress,
          subject
        });
        const existing = getNewsletterByDedupeKey(identity.dedupeKey);
        const action = decideSyncAction({
          existing,
          tombstone: hasTombstone(identity.dedupeKey)
        });
        if (action === 'skip') continue;

        // Pass 2: fetch the body only for new or updatable newsletters.
        let fullMessage: { source?: Buffer } | null = null;
        for await (const fetched of client.fetch({ uid: `${candidate.uid}` }, {
          source: true,
          bodyStructure: true
        })) {
          fullMessage = fetched;
          break;
        }

        if (!fullMessage?.source) continue;

        try {
          const parsed = await simpleParser(fullMessage.source);
          const fromAddressParsed = parsed.from?.value[0]?.address || fromAddress;
          const fromNameParsed = parsed.from?.value[0]?.name || fromName;
          const parsedSubject = parsed.subject || subject;
          const textContent = parsed.text || '';
          const htmlContent = parsed.html || (parsed.textAsHtml || '');

          // Check if subscription mail
          const isSubscription = classifyNewsletter({
            headers: parsed.headers,
            text: textContent,
            html: htmlContent,
            from: fromAddressParsed,
            subject: parsedSubject
          }).isNewsletter;

          if (isSubscription) {
            const rawHtml = sanitizeOriginalHtml(htmlContent);
            const cleanHtml = extractCleanArticleHtml(htmlContent, textContent);
            const snippet = (textContent || '')
              .replace(/\s+/g, ' ')
              .trim()
              .substring(0, 220);

            // Determine category using AI classification
            const categoryId = classifyNewsletterCategoryLocal(parsedSubject, snippet, `${fromNameParsed} ${fromAddressParsed}`, categories);

            const receivedAt = (parsed.date || new Date(publishedAt)).toISOString();
            const oneYearLater = new Date(new Date(receivedAt).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
            const readingTimeMins = calculateReadingTime(textContent);

            const newsletterId = existing?.id || `nl_${source.id}_${candidate.uid}`;

            insertNewsletter({
              id: newsletterId,
              inbox_source_id: source.id,
              category_id: categoryId,
              sender_name: fromNameParsed,
              sender_email: fromAddressParsed,
              subject: parsedSubject,
              snippet,
              received_at: receivedAt,
              raw_html: rawHtml,
              clean_html: cleanHtml,
              reading_time_mins: readingTimeMins,
              is_archived: false,
              archived_at: null,
              expires_at: oneYearLater
            });

            newNewslettersCount++;
            pendingLabels.push({ id: newsletterId, subject: parsedSubject, snippet, sender: `${fromNameParsed} ${fromAddressParsed}` });
          }
        } catch (msgErr) {
          console.warn(`Failed parsing message UID ${candidate.uid}:`, msgErr);
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();

    if (pendingLabels.length > 0) {
      const aiLabels = await classifyNewsletterBatch(pendingLabels, categories, provider);
      for (const [id, label] of aiLabels) {
        updateNewsletterLabel(id, label.stream, label.tags);
      }
    }

    updateInboxSyncStatus(sourceId, 'idle', null, highestUid);
    return { sourceId, sourceName: source.name, newCount: newNewslettersCount };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`IMAP sync failed for ${source.name}:`, errorMsg);
    updateInboxSyncStatus(sourceId, 'error', errorMsg);
    return { sourceId, sourceName: source.name, newCount: 0, error: errorMsg };
  }
}
