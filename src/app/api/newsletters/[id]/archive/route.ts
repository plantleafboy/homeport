import { NextRequest, NextResponse } from 'next/server';
import { toggleArchive } from '@/lib/db';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = toggleArchive(id);

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Newsletter not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      id,
      isArchived: result.isArchived,
      expiresAt: result.expiresAt
    });
  } catch (error) {
    console.error('Error toggling archive:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to toggle archive' },
      { status: 500 }
    );
  }
}
