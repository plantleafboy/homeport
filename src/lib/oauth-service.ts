import { getSetting, saveOAuthSource, updateOAuthTokens, getCategories, insertNewsletter, updateInboxSyncStatus, getNewsletterFilter, getSyncPeriodDays, getSyncMaxMessages, hasNewsletter, updateNewsletterLabel, getNewsletterByDedupeKey, hasTombstone } from './db';
import { classifyNewsletter, sanitizeOriginalHtml, extractCleanArticleHtml, calculateReadingTime } from './email-parser';
import { shouldIncludeNewsletter } from './newsletter-filter';
import { classifyNewsletterBatch, classifyNewsletterCategoryLocal, AIProvider } from './ai-theme';
import { buildNewsletterIdentity, decideSyncAction } from './newsletter-identity';
import { InboxSource, SyncResult } from '@/types';

export function getOAuthCredentials(provider: 'gmail' | 'outlook'): { clientId: string; clientSecret: string; isConfigured: boolean } {
  if (provider === 'gmail') {
    const clientId = getSetting('google_client_id') || process.env.GOOGLE_CLIENT_ID || '';
    const clientSecret = getSetting('google_client_secret') || process.env.GOOGLE_CLIENT_SECRET || '';
    return { clientId, clientSecret, isConfigured: Boolean(clientId && clientSecret) };
  } else {
    const clientId = getSetting('microsoft_client_id') || process.env.MICROSOFT_CLIENT_ID || '';
    const clientSecret = getSetting('microsoft_client_secret') || process.env.MICROSOFT_CLIENT_SECRET || '';
    return { clientId, clientSecret, isConfigured: Boolean(clientId && clientSecret) };
  }
}

export function getAuthorizationUrl(provider: 'gmail' | 'outlook', origin: string): string | null {
  const { clientId, isConfigured } = getOAuthCredentials(provider);
  if (!isConfigured) return null;

  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  if (provider === 'gmail') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/gmail.readonly email profile',
      access_type: 'offline',
      prompt: 'consent'
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  } else {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'Mail.Read offline_access User.Read',
      response_mode: 'query',
      prompt: 'select_account'
    });
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
  }
}

export async function exchangeCodeForTokens(
  provider: 'gmail' | 'outlook',
  code: string,
  origin: string
): Promise<{ email: string; name: string; accessToken: string; refreshToken?: string; expiresAt: string }> {
  const { clientId, clientSecret } = getOAuthCredentials(provider);
  const redirectUri = `${origin}/api/auth/callback/${provider}`;

  if (provider === 'gmail') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Google token');
    }

    // Get user profile
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = await profileRes.json();

    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 3600) * 1000).toISOString();

    return {
      email: profile.email,
      name: profile.name || profile.email,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt
    };
  } else {
    // Microsoft Graph
    const tokenRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Microsoft token');
    }

    // Get user profile
    const profileRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = await profileRes.json();
    const email = profile.mail || profile.userPrincipalName;

    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 3600) * 1000).toISOString();

    return {
      email,
      name: profile.displayName || email,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt
    };
  }
}

export async function refreshAccessToken(source: InboxSource): Promise<string> {
  if (!source.refresh_token) {
    throw new Error('No refresh token available');
  }

  const { clientId, clientSecret } = getOAuthCredentials(source.provider as 'gmail' | 'outlook');

  if (source.provider === 'gmail') {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: source.refresh_token,
        grant_type: 'refresh_token'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error_description || 'Failed to refresh Google token');

    const expiresAt = new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString();
    updateOAuthTokens(source.id, data.access_token, undefined, expiresAt);
    return data.access_token;
  } else {
    const res = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: source.refresh_token,
        grant_type: 'refresh_token'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error_description || 'Failed to refresh Microsoft token');

    const expiresAt = new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString();
    updateOAuthTokens(source.id, data.access_token, data.refresh_token, expiresAt);
    return data.access_token;
  }
}

/** Sends newly stored newsletters to the AI endpoint in batches. */
async function applyBatchLabels(
  pending: Array<{ id: string; subject: string; snippet: string; sender: string }>,
  categories: ReturnType<typeof getCategories>,
  provider?: AIProvider
): Promise<void> {
  if (pending.length === 0) return;
  try {
    const labels = await classifyNewsletterBatch(pending, categories, provider);
    for (const [id, label] of labels) {
      updateNewsletterLabel(id, label.stream, label.tags);
    }
  } catch (error) {
    console.warn(
      'Batch stream labelling skipped:',
      error instanceof Error ? error.message : String(error)
    );
  }
}

/**
 * Syncs messages via Gmail REST API for OAuth-connected accounts.
 */
export async function syncGmailOAuthSource(source: InboxSource, provider?: AIProvider): Promise<SyncResult> {
  try {
    updateInboxSyncStatus(source.id, 'syncing');
    let accessToken = source.access_token;

    // Check token expiry
    if (!accessToken || (source.token_expires_at && new Date(source.token_expires_at).getTime() < Date.now() + 60000)) {
      accessToken = await refreshAccessToken(source);
    }

    // Query messages: the period comes from settings, and pagination lifts the
    // old 20-message ceiling.
    const periodDays = getSyncPeriodDays();
    const maxMessages = getSyncMaxMessages();
    const customQuery = getSetting('gmail_query')?.trim() || '';
    const baseQuery = customQuery || '-in:chats category:primary';
    const hasTimeWindow = /\b(newer_than|older_than|after:|before:)\b/i.test(baseQuery);
    const gmailQuery = hasTimeWindow ? baseQuery : `newer_than:${periodDays}d ${baseQuery}`;

    const messageIds: string[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ maxResults: '50', q: gmailQuery });
      if (pageToken) params.set('pageToken', pageToken);

      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const listData = await listRes.json();
      if (!listRes.ok) throw new Error(listData.error?.message || 'Failed to list Gmail messages');

      messageIds.push(...(listData.messages || []).map((message: { id: string }) => message.id));
      pageToken = listData.nextPageToken;
    } while (pageToken && messageIds.length < maxMessages);

    const messages = messageIds.slice(0, maxMessages).map(id => ({ id }));
    let newCount = 0;
    const categories = getCategories();
    const filter = getNewsletterFilter();
    const pendingLabels: Array<{ id: string; subject: string; snippet: string; sender: string }> = [];

    for (const msgRef of messages) {
      try {
        // Fast path: the provider message id is already stored.
        const providerNewsletterId = `nl_gmail_${msgRef.id}`;
        if (hasNewsletter(providerNewsletterId)) continue;

        // Fetch metadata first so a read/archived identity can be skipped before
        // downloading the full body.
        const metaRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msgRef.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!metaRes.ok) continue;
        const meta = await metaRes.json();
        const metaHeaders = new Map<string, string>();
        for (const h of meta.payload?.headers || []) {
          metaHeaders.set(h.name.toLowerCase(), h.value);
        }

        const metaSubject = metaHeaders.get('subject') || 'Untitled Newsletter';
        const metaFrom = metaHeaders.get('from') || '';
        const metaDate = metaHeaders.get('date') || new Date().toISOString();
        const identity = buildNewsletterIdentity({
          provider: 'gmail',
          publishedAt: metaDate,
          senderEmail: metaFrom,
          subject: metaSubject
        });
        const existing = getNewsletterByDedupeKey(identity.dedupeKey);
        const action = decideSyncAction({
          existing,
          tombstone: hasTombstone(identity.dedupeKey)
        });
        if (action === 'skip') continue;

        const newsletterId = existing?.id || providerNewsletterId;

        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msgRef.id}?format=full`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        const msg = await msgRes.json();
        if (!msgRes.ok) continue;

        const headersMap = new Map<string, string>();
        for (const h of msg.payload?.headers || []) {
          headersMap.set(h.name.toLowerCase(), h.value);
        }

        const subject = headersMap.get('subject') || 'Untitled Newsletter';
        const fromHeader = headersMap.get('from') || '';
        const dateHeader = headersMap.get('date') || new Date().toISOString();

        if (!shouldIncludeNewsletter(filter, { from: fromHeader, subject })) continue;

        // Extract body HTML/text
        let bodyHtml = '';
        let bodyText = '';

        const parseParts = (part: { mimeType?: string; body?: { data?: string }; parts?: unknown[] }) => {
          if (part.mimeType === 'text/html' && part.body?.data) {
            bodyHtml = Buffer.from(part.body.data, 'base64url').toString('utf8');
          } else if (part.mimeType === 'text/plain' && part.body?.data) {
            bodyText = Buffer.from(part.body.data, 'base64url').toString('utf8');
          }
          if (part.parts && Array.isArray(part.parts)) {
            for (const p of part.parts) parseParts(p as typeof part);
          }
        };

        if (msg.payload) parseParts(msg.payload);

        // Check if subscription mail
        const isSubscription = classifyNewsletter({
          headers: headersMap,
          text: bodyText || msg.snippet,
          html: bodyHtml,
          from: fromHeader,
          subject
        }).isNewsletter;
        if (isSubscription) {
          const rawHtml = sanitizeOriginalHtml(bodyHtml || bodyText);
          const cleanHtml = extractCleanArticleHtml(bodyHtml, bodyText);
          const snippet = (msg.snippet || bodyText || '').replace(/\s+/g, ' ').trim().substring(0, 220);

          const fromMatch = fromHeader.match(/^(.*?)\s*<(.+)>$/);
          const senderName = fromMatch ? fromMatch[1].replace(/["']/g, '').trim() : fromHeader;
          const senderEmail = fromMatch ? fromMatch[2].trim() : fromHeader;

          const categoryId = classifyNewsletterCategoryLocal(subject, snippet, `${senderName} ${senderEmail}`, categories);
          const receivedAt = new Date(dateHeader).toISOString();
          const oneYearLater = new Date(new Date(receivedAt).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const readingTimeMins = calculateReadingTime(bodyText || snippet);

          insertNewsletter({
            id: newsletterId,
            inbox_source_id: source.id,
            category_id: categoryId,
            sender_name: senderName || 'Newsletter',
            sender_email: senderEmail,
            subject,
            snippet,
            received_at: receivedAt,
            raw_html: rawHtml,
            clean_html: cleanHtml,
            reading_time_mins: readingTimeMins,
            is_archived: false,
            archived_at: null,
            expires_at: oneYearLater
          });

          newCount++;
          pendingLabels.push({ id: newsletterId, subject, snippet, sender: `${senderName} ${senderEmail}` });
        }
      } catch (err) {
        console.warn('Error processing Gmail message:', err);
      }
    }

    await applyBatchLabels(pendingLabels, categories, provider);
    updateInboxSyncStatus(source.id, 'idle');
    return { sourceId: source.id, sourceName: source.name, newCount };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    updateInboxSyncStatus(source.id, 'error', errorMsg);
    return { sourceId: source.id, sourceName: source.name, newCount: 0, error: errorMsg };
  }
}

/**
 * Syncs messages via Microsoft Graph API for Outlook OAuth accounts.
 */
export async function syncOutlookOAuthSource(source: InboxSource, provider?: AIProvider): Promise<SyncResult> {
  try {
    updateInboxSyncStatus(source.id, 'syncing');
    let accessToken = source.access_token;

    if (!accessToken || (source.token_expires_at && new Date(source.token_expires_at).getTime() < Date.now() + 60000)) {
      accessToken = await refreshAccessToken(source);
    }

    const periodDays = getSyncPeriodDays();
    const sinceIso = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000).toISOString();
    const graphParams = new URLSearchParams({
      '$top': String(Math.min(getSyncMaxMessages(), 100)),
      '$filter': `receivedDateTime ge ${sinceIso}`,
      '$orderby': 'receivedDateTime desc',
      '$select': 'id,subject,body,from,receivedDateTime,bodyPreview,internetMessageHeaders'
    });

    const res = await fetch(
      `https://graph.microsoft.com/v1.0/me/messages?${graphParams.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Failed to fetch Outlook messages');

    const messages = data.value || [];
    let newCount = 0;
    const categories = getCategories();
    const filter = getNewsletterFilter();
    const pendingLabels: Array<{ id: string; subject: string; snippet: string; sender: string }> = [];

    for (const msg of messages) {
      try {
        const providerNewsletterId = `nl_ms_${msg.id}`;
        if (hasNewsletter(providerNewsletterId)) continue;

        const subject = msg.subject || 'Untitled Newsletter';
        const senderName = msg.from?.emailAddress?.name || 'Publisher';
        const senderEmail = msg.from?.emailAddress?.address || '';
        const receivedAt = new Date(msg.receivedDateTime || Date.now()).toISOString();

        if (!shouldIncludeNewsletter(filter, { from: senderEmail, subject })) continue;

        const identity = buildNewsletterIdentity({
          provider: 'outlook',
          publishedAt: receivedAt,
          senderEmail,
          subject
        });
        const existing = getNewsletterByDedupeKey(identity.dedupeKey);
        const action = decideSyncAction({
          existing,
          tombstone: hasTombstone(identity.dedupeKey)
        });
        if (action === 'skip') continue;

        const newsletterId = existing?.id || providerNewsletterId;
        const bodyContent = msg.body?.content || '';
        const snippet = msg.bodyPreview || '';

        const headerMap = new Map<string, string>();
        for (const header of msg.internetMessageHeaders || []) {
          headerMap.set(String(header.name).toLowerCase(), String(header.value));
        }

        // Check subscription mail using the same classifier as Gmail/IMAP
        const isSubscription = classifyNewsletter({
          headers: headerMap,
          text: snippet,
          html: bodyContent,
          from: senderEmail,
          subject
        }).isNewsletter;

        if (isSubscription) {
          const rawHtml = sanitizeOriginalHtml(bodyContent);
          const cleanHtml = extractCleanArticleHtml(bodyContent, snippet);
          const categoryId = classifyNewsletterCategoryLocal(subject, snippet, `${senderName} ${senderEmail}`, categories);
          const oneYearLater = new Date(new Date(receivedAt).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const readingTimeMins = calculateReadingTime(snippet);

          insertNewsletter({
            id: newsletterId,
            inbox_source_id: source.id,
            category_id: categoryId,
            sender_name: senderName,
            sender_email: senderEmail,
            subject,
            snippet,
            received_at: receivedAt,
            raw_html: rawHtml,
            clean_html: cleanHtml,
            reading_time_mins: readingTimeMins,
            is_archived: false,
            archived_at: null,
            expires_at: oneYearLater
          });

          newCount++;
          pendingLabels.push({ id: newsletterId, subject, snippet, sender: `${senderName} ${senderEmail}` });
        }
      } catch (err) {
        console.warn('Error processing Outlook message:', err);
      }
    }

    await applyBatchLabels(pendingLabels, categories, provider);
    updateInboxSyncStatus(source.id, 'idle');
    return { sourceId: source.id, sourceName: source.name, newCount };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    updateInboxSyncStatus(source.id, 'error', errorMsg);
    return { sourceId: source.id, sourceName: source.name, newCount: 0, error: errorMsg };
  }
}
