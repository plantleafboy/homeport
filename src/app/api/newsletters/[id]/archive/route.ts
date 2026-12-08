import { NextRequest, NextResponse } from 'next/server';
import { getNewsletterById, setNewsletterState } from '@/lib/db';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const current = getNewsletterById(id);

    if (!current) {
      return NextResponse.json(
        { success: false, error: 'Newsletter not found' },
        { status: 404 }
      );
    }

    const state = setNewsletterState(id, { isArchived: !current.is_archived });
    if (!state) {
      return NextResponse.json(
        { success: false, error: 'Newsletter not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      id,
      isArchived: state.isArchived,
      expiresAt: state.expiresAt
    });
  } catch (error) {
    console.error('Error toggling archive:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to toggle archive' },
      { status: 500 }
    );
  }
}
