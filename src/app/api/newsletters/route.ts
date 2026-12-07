import { NextRequest, NextResponse } from 'next/server';
import { countNewsletters, getNewsletters, purgeExpiredNewsletters } from '@/lib/db';
import { NewsletterView } from '@/lib/newsletter-state';

function parseView(value: string | null): NewsletterView {
  return value === 'archive' ? 'archive' : 'feed';
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId') || undefined;
    const view = parseView(searchParams.get('view'));
    const search = searchParams.get('search') || undefined;
    const sourceIdsParam = searchParams.get('sourceIds');
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const sourceIds = sourceIdsParam ? sourceIdsParam.split(',').filter(Boolean) : undefined;
    const filters = { categoryId, search, sourceIds };

    // Purge expired newsletters automatically (1-year retention check)
    purgeExpiredNewsletters();

    const newsletters = getNewsletters({
      ...filters,
      view,
      limit,
      offset
    });
    const counts = countNewsletters(filters);

    return NextResponse.json({
      success: true,
      newsletters,
      count: newsletters.length,
      counts
    });
  } catch (error) {
    console.error('Error fetching newsletters:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch newsletters' },
      { status: 500 }
    );
  }
}
