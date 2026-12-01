import { NextResponse } from 'next/server';
import { classifyNewsletter } from '@/lib/email-parser';
import { deleteNewsletters, getSyncedNewslettersForCleanup } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Re-runs newsletter identification over already-synced mail and removes the
 * rows that no longer qualify (promotions, job alerts, receipts, ...).
 * Archived rows and demo-source rows are left alone.
 */
export async function POST() {
  try {
    const rows = getSyncedNewslettersForCleanup();
    const keep: string[] = [];
    const drop: string[] = [];

    for (const row of rows) {
      const text = `${row.snippet || ''} ${String(row.clean_html || '').replace(/<[^>]+>/g, ' ')}`;
      const result = classifyNewsletter({
        // These rows were already accepted as bulk mail on the way in; headers
        // were not persisted, so supply the bulk signal the classifier needs.
        headers: new Map([['list-unsubscribe', 'cleanup']]),
        text,
        html: row.clean_html || '',
        from: row.sender_email,
        subject: row.subject
      });

      (result.isNewsletter ? keep : drop).push(row.id);
    }

    const removed = deleteNewsletters(drop);

    return NextResponse.json({
      success: true,
      scanned: rows.length,
      kept: keep.length,
      removed
    });
  } catch (error) {
    console.error('Error cleaning newsletter feed:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to clean the feed' },
      { status: 500 }
    );
  }
}
