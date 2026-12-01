import { NextRequest, NextResponse } from 'next/server';
import { getInboxSources, getInboxSourceForSync } from '@/lib/db';
import { syncInboxSource } from '@/lib/imap-fetcher';
import { syncGmailOAuthSource, syncOutlookOAuthSource } from '@/lib/oauth-service';
import { SyncResult } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { sourceId } = body;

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

      let res: SyncResult;
      if (fullSource.auth_type === 'oauth') {
        if (fullSource.provider === 'gmail') {
          res = await syncGmailOAuthSource(fullSource);
        } else if (fullSource.provider === 'outlook') {
          res = await syncOutlookOAuthSource(fullSource);
        } else {
          res = await syncInboxSource(fullSource.id);
        }
      } else {
        res = await syncInboxSource(fullSource.id);
      }

      results.push(res);
      totalNew += res.newCount;
    }

    return NextResponse.json({
      success: true,
      totalNew,
      results
    });
  } catch (error) {
    console.error('Error during inbox sync:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to synchronize inboxes' },
      { status: 500 }
    );
  }
}
