import { NextRequest, NextResponse } from 'next/server';
import { setNewsletterState } from '@/lib/db';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const hasRead = body?.isRead !== undefined;
    const hasArchived = body?.isArchived !== undefined;

    if (!hasRead && !hasArchived) {
      return NextResponse.json(
        { success: false, error: 'isRead or isArchived is required' },
        { status: 400 }
      );
    }
    if (hasRead && typeof body.isRead !== 'boolean') {
      return NextResponse.json({ success: false, error: 'isRead must be boolean' }, { status: 400 });
    }
    if (hasArchived && typeof body.isArchived !== 'boolean') {
      return NextResponse.json({ success: false, error: 'isArchived must be boolean' }, { status: 400 });
    }

    const state = setNewsletterState(id, {
      ...(hasRead ? { isRead: body.isRead } : {}),
      ...(hasArchived ? { isArchived: body.isArchived } : {})
    });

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
