import { NextRequest, NextResponse } from 'next/server';
import { getNewsletters, purgeExpiredNewsletters } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId') || undefined;
    const isArchivedParam = searchParams.get('isArchived');
    const search = searchParams.get('search') || undefined;
    const sourceIdsParam = searchParams.get('sourceIds');
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const isArchived = isArchivedParam === 'true' ? true : isArchivedParam === 'false' ? false : undefined;
    const sourceIds = sourceIdsParam ? sourceIdsParam.split(',').filter(Boolean) : undefined;

    // Purge expired newsletters automatically (1-year retention check)
    purgeExpiredNewsletters();

    const newsletters = getNewsletters({
      categoryId,
      isArchived,
      search,
      sourceIds,
      limit,
      offset
    });

    return NextResponse.json({
      success: true,
      newsletters,
      count: newsletters.length
    });
  } catch (error) {
    console.error('Error fetching newsletters:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch newsletters' },
      { status: 500 }
    );
  }
}
