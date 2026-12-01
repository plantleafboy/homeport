import { NextRequest, NextResponse } from 'next/server';
import { getInboxSources, getInboxSourceForSync } from '@/lib/db';
import { syncInboxSource } from '@/lib/imap-fetcher';
import { syncGmailOAuthSource, syncOutlookOAuthSource } from '@/lib/oauth-service';
import { SyncResult } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { sourceId, provider } = body;
    const aiProvider = provider === 'ollama' || provider === 'gemini' ? provider : undefined;

    let sources = getInboxSources();

    if (sourceId) {
      sources = sources.filter(s => s.id === sourceId);
    } else {
      sources = sources.filter(s => s.is_active);
    }

    if (sources.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No active inbox sources configured. Add Gmail, Outlook, or IMAP in Settings.',
        totalNew: 0,
        results: []
      });
    }

    const results: SyncResult[] = [];
    let totalNew = 0;

    for (const s of sources) {
      const fullSource = getInboxSourceForSync(s.id);
      if (!fullSource) continue;

      // Demo sources carry synthetic tokens and have no real mailbox behind
      // them, so never send them to a provider API.
      if (fullSource.auth_type === 'oauth' && (fullSource.access_token || '').startsWith('demo_')) {
        results.push({ sourceId: fullSource.id, sourceName: fullSource.name, newCount: 0 });
        continue;
      }

      let res: SyncResult;
      if (fullSource.auth_type === 'oauth') {
        if (fullSource.provider === 'gmail') {
          res = await syncGmailOAuthSource(fullSource, aiProvider);
        } else if (fullSource.provider === 'outlook') {
          res = await syncOutlookOAuthSource(fullSource, aiProvider);
        } else {
          res = await syncInboxSource(fullSource.id, aiProvider);
        }
      } else {
        res = await syncInboxSource(fullSource.id, aiProvider);
      }

      results.push(res);
      totalNew += res.newCount;
    }

    const failures = results.filter(r => r.error);

    return NextResponse.json({
      success: failures.length === 0,
      totalNew,
      results,
      ...(failures.length > 0
        ? {
            error: failures.length === results.length
              ? `Sync failed: ${failures[0].error}`
              : `${failures.length} of ${results.length} sources failed: ${failures[0].error}`
          }
        : {}),
      ...(failures.length === 0 && totalNew === 0
        ? { message: 'Inbox is up to date — no new newsletters found.' }
        : {})
    });
  } catch (error) {
    console.error('Error during inbox sync:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to synchronize inboxes' },
      { status: 500 }
    );
  }
}
