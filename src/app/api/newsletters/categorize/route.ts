import { NextRequest, NextResponse } from 'next/server';
import { getCategories, getNewslettersForCategorization, updateNewsletterLabel } from '@/lib/db';
import { classifyNewsletterBatch, classifyNewsletterCategoryLocal } from '@/lib/ai-theme';

export const dynamic = 'force-dynamic';

/**
 * Re-runs stream classification over every stored newsletter.
 * Uses the configured AI endpoint when available, keyword scoring otherwise.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const provider = body?.provider === 'gemini' || body?.provider === 'ollama'
      ? body.provider
      : undefined;

    const categories = getCategories();
    const newsletters = getNewslettersForCategorization();
    const counts: Record<string, number> = {};

    const items = newsletters.map(newsletter => ({
      id: newsletter.id,
      subject: newsletter.subject,
      snippet: newsletter.snippet,
      sender: `${newsletter.sender_name} ${newsletter.sender_email}`
    }));

    const labels = await classifyNewsletterBatch(items, categories, provider);

    for (const item of items) {
      const label = labels.get(item.id);
      const categoryId = label?.stream
        || classifyNewsletterCategoryLocal(item.subject, item.snippet, item.sender, categories);
      updateNewsletterLabel(item.id, categoryId, label?.tags || []);
      counts[categoryId] = (counts[categoryId] || 0) + 1;
    }

    return NextResponse.json({
      success: true,
      categorized: newsletters.length,
      counts
    });
  } catch (error) {
    console.error('Error re-categorizing newsletters:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to re-categorize newsletters' },
      { status: 500 }
    );
  }
}
