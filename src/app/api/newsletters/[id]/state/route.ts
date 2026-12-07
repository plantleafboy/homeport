import { NextRequest, NextResponse } from 'next/server';
import { setNewsletterState } from '@/lib/db';
import { NewsletterStatePatch } from '@/lib/newsletter-state';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const patch: NewsletterStatePatch = {};

    if (body?.isRead !== undefined) {
      if (typeof body.isRead !== 'boolean') {
        return NextResponse.json({ success: false, error: 'isRead must be boolean' }, { status: 400 });
      }
      patch.isRead = body.isRead;
    }

    if (body?.isArchived !== undefined) {
      if (typeof body.isArchived !== 'boolean') {
        return NextResponse.json({ success: false, error: 'isArchived must be boolean' }, { status: 400 });
      }
      patch.isArchived = body.isArchived;
    }

    if (patch.isRead === undefined && patch.isArchived === undefined) {
      return NextResponse.json(
        { success: false, error: 'isRead or isArchived is required' },
        { status: 400 }
      );
    }

    const state = setNewsletterState(id, patch);

    if (!state) {
      return NextResponse.json({ success: false, error: 'Newsletter not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      id,
      isRead: state.isRead,
      readAt: state.readAt,
      isArchived: state.isArchived,
      expiresAt: state.expiresAt
    });
  } catch (error) {
    console.error('Error updating newsletter state:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update newsletter state' },
      { status: 500 }
    );
  }
}
