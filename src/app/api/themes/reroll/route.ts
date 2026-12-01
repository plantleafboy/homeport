import { NextRequest, NextResponse } from 'next/server';
import { generateThemeForCategory } from '@/lib/ai-theme';
import { updateCategoryTheme } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { categoryId, categoryName, userPrompt } = body;

    if (!categoryId || !categoryName) {
      return NextResponse.json(
        { success: false, error: 'categoryId and categoryName are required' },
        { status: 400 }
      );
    }

    const newTheme = await generateThemeForCategory(categoryId, categoryName, userPrompt);

    updateCategoryTheme(categoryId, {
      themeName: newTheme.theme_name,
      palette: newTheme.palette,
      typography: newTheme.typography,
      styling: newTheme.styling,
      userPrompt: newTheme.user_prompt || undefined
    });

    return NextResponse.json({
      success: true,
      categoryId,
      theme: {
        ...newTheme,
        id: `theme_${categoryId}`,
        category_id: categoryId,
        updated_at: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error rerolling theme:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to reroll theme' },
      { status: 500 }
    );
  }
}
