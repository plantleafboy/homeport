import { NextResponse } from 'next/server';
import { getCategories, getCategoryThemes } from '@/lib/db';

export async function GET() {
  try {
    const categories = getCategories();
    const themes = getCategoryThemes();
    return NextResponse.json({
      success: true,
      categories,
      themes
    });
  } catch (error) {
    console.error('Error fetching categories:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch categories' },
      { status: 500 }
    );
  }
}
