import { getSetting, saveOAuthSource, updateOAuthTokens, getCategories, insertNewsletter } from './db';
import { isSubscriptionEmail, sanitizeOriginalHtml, extractCleanArticleHtml, calculateReadingTime } from './email-parser';
import { classifyNewsletterCategory } from './ai-theme';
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

/**
 * Syncs messages via Gmail REST API for OAuth-connected accounts.
 */
export async function syncGmailOAuthSource(source: InboxSource): Promise<SyncResult> {
  try {
    let accessToken = source.access_token;

    // Check token expiry
    if (!accessToken || (source.token_expires_at && new Date(source.token_expires_at).getTime() < Date.now() + 60000)) {
      accessToken = await refreshAccessToken(source);
    }

    // Query messages
    const listRes = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20&q=category:primary%20OR%20category:promotions%20OR%20unsubscribe',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const listData = await listRes.json();
    if (!listRes.ok) throw new Error(listData.error?.message || 'Failed to list Gmail messages');

    const messages = listData.messages || [];
    let newCount = 0;
    const categories = getCategories();

    for (const msgRef of messages) {
      try {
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
        const isSubscription = isSubscriptionEmail(headersMap, bodyText || msg.snippet, fromHeader);
        if (isSubscription) {
          const rawHtml = sanitizeOriginalHtml(bodyHtml || bodyText);
          const cleanHtml = extractCleanArticleHtml(bodyHtml, bodyText);
          const snippet = (msg.snippet || bodyText || '').replace(/\s+/g, ' ').trim().substring(0, 220);

          const fromMatch = fromHeader.match(/^(.*?)\s*<(.+)>$/);
          const senderName = fromMatch ? fromMatch[1].replace(/["']/g, '').trim() : fromHeader;
          const senderEmail = fromMatch ? fromMatch[2].trim() : fromHeader;

          const categoryId = await classifyNewsletterCategory(subject, snippet, senderName, categories);
          const receivedAt = new Date(dateHeader).toISOString();
          const oneYearLater = new Date(new Date(receivedAt).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const readingTimeMins = calculateReadingTime(bodyText || snippet);

          const newsletterId = `nl_gmail_${msg.id}`;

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
        }
      } catch (err) {
        console.warn('Error processing Gmail message:', err);
      }
    }

    return { sourceId: source.id, sourceName: source.name, newCount };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return { sourceId: source.id, sourceName: source.name, newCount: 0, error: errorMsg };
  }
}

/**
 * Syncs messages via Microsoft Graph API for Outlook OAuth accounts.
 */
export async function syncOutlookOAuthSource(source: InboxSource): Promise<SyncResult> {
  try {
    let accessToken = source.access_token;

    if (!accessToken || (source.token_expires_at && new Date(source.token_expires_at).getTime() < Date.now() + 60000)) {
      accessToken = await refreshAccessToken(source);
    }

    const res = await fetch(
      'https://graph.microsoft.com/v1.0/me/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,body,from,receivedDateTime,bodyPreview',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Failed to fetch Outlook messages');

    const messages = data.value || [];
    let newCount = 0;
    const categories = getCategories();

    for (const msg of messages) {
      try {
        const subject = msg.subject || 'Untitled Newsletter';
        const senderName = msg.from?.emailAddress?.name || 'Publisher';
        const senderEmail = msg.from?.emailAddress?.address || '';
        const bodyContent = msg.body?.content || '';
        const snippet = msg.bodyPreview || '';

        // Check subscription keywords
        const isSubscription = isSubscriptionEmail({}, snippet + ' ' + bodyContent, senderEmail);

        if (isSubscription) {
          const rawHtml = sanitizeOriginalHtml(bodyContent);
          const cleanHtml = extractCleanArticleHtml(bodyContent, snippet);
          const categoryId = await classifyNewsletterCategory(subject, snippet, senderName, categories);
          const receivedAt = new Date(msg.receivedDateTime || Date.now()).toISOString();
          const oneYearLater = new Date(new Date(receivedAt).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
          const readingTimeMins = calculateReadingTime(snippet);

          const newsletterId = `nl_ms_${msg.id}`;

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
        }
      } catch (err) {
        console.warn('Error processing Outlook message:', err);
      }
    }

    return { sourceId: source.id, sourceName: source.name, newCount };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return { sourceId: source.id, sourceName: source.name, newCount: 0, error: errorMsg };
  }
}
