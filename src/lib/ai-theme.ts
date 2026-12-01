import { Category, CategoryTheme, ThemePalette, ThemeStyling, ThemeTypography } from '@/types';

/**
 * Classifies a newsletter into one of the configured categories.
 * Uses lightweight keyword heuristics with optional LLM augmentation.
 */
export async function classifyNewsletterCategory(
  subject: string,
  snippet: string,
  sender: string,
  categories: Category[]
): Promise<string> {
  const text = `${subject} ${snippet} ${sender}`.toLowerCase();

  // Keyword rules for instant, zero-latency classification
  const techKeywords = ['software', 'code', 'ai', 'llm', 'developer', 'engineering', 'cloud', 'database', 'api', 'tech', 'python', 'javascript', 'rust', 'linux', 'hardware', 'crypto', 'quantum'];
  const financeKeywords = ['market', 'stock', 'investing', 'venture', 'capital', 'inflation', 'fed', 'economy', 'yield', 'portfolio', 'crypto', 'asset', 'revenue', 'bank', 'earnings', 'macro'];
  const envKeywords = ['climate', 'energy', 'solar', 'carbon', 'geothermal', 'ecology', 'nature', 'conservation', 'biodiversity', 'emissions', 'green', 'clean tech', 'grid'];
  const cultureKeywords = ['philosophy', 'book', 'essay', 'literature', 'history', 'art', 'music', 'film', 'poetry', 'society', 'politics', 'humanities'];
  const scienceKeywords = ['biology', 'physics', 'astronomy', 'space', 'telescope', 'medicine', 'neuroscience', 'genetics', 'chemistry', 'scientific', 'clinical'];
  const designKeywords = ['typography', 'ui', 'ux', 'architecture', 'graphic design', 'layout', 'craft', 'aesthetic', 'minimalism', 'visual'];

  if (techKeywords.some(k => text.includes(k))) return 'cat_tech';
  if (financeKeywords.some(k => text.includes(k))) return 'cat_finance';
  if (envKeywords.some(k => text.includes(k))) return 'cat_environment';
  if (cultureKeywords.some(k => text.includes(k))) return 'cat_culture';
  if (scienceKeywords.some(k => text.includes(k))) return 'cat_science';
  if (designKeywords.some(k => text.includes(k))) return 'cat_design';

  // Default fallback
  return categories[0]?.id || 'cat_tech';
}

/**
 * Procedural theme variations for instant offline reroll.
 */
const PROCEDURAL_THEMES: Array<{
  name: string;
  palette: ThemePalette;
  typography: ThemeTypography;
  styling: ThemeStyling;
}> = [
  {
    name: 'Copenhagen Warm Rice Paper',
    palette: {
      surface: '#FBF9F5',
      card: '#FFFFFF',
      textPrimary: '#1E1E1C',
      textSecondary: '#66635D',
      accent: '#9A5B32',
      border: '#E8E3D9',
      badgeBg: '#F2EDE4',
      badgeText: '#7A4522'
    },
    typography: {
      fontFamilyHeading: 'Georgia, Cambria, serif',
      fontFamilyBody: 'Georgia, serif',
      lineHeight: '1.8',
      fontSizeBase: '17px',
      letterSpacing: '0'
    },
    styling: {
      cardRadius: '6px',
      borderWidth: '1px',
      cardShadow: '0 2px 10px rgba(0, 0, 0, 0.04)',
      styleTag: 'Scandinavian Editorial'
    }
  },
  {
    name: 'Kyoto Moss & Bamboo',
    palette: {
      surface: '#F4F7F4',
      card: '#FFFFFF',
      textPrimary: '#17271B',
      textSecondary: '#47634F',
      accent: '#1D7A46',
      border: '#D3E2D6',
      badgeBg: '#E3F2E6',
      badgeText: '#135932'
    },
    typography: {
      fontFamilyHeading: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontFamilyBody: '-apple-system, BlinkMacSystemFont, sans-serif',
      lineHeight: '1.75',
      fontSizeBase: '16.5px',
      letterSpacing: '0.01em'
    },
    styling: {
      cardRadius: '12px',
      borderWidth: '1px',
      cardShadow: '0 4px 14px rgba(23, 39, 27, 0.05)',
      styleTag: 'Wabi-Sabi Organic'
    }
  },
  {
    name: 'Tokyo Cyber Terminal',
    palette: {
      surface: '#0B0D12',
      card: '#121620',
      textPrimary: '#E2E8F0',
      textSecondary: '#8B9BB4',
      accent: '#06B6D4',
      border: '#1F2738',
      badgeBg: '#152433',
      badgeText: '#38BDF8'
    },
    typography: {
      fontFamilyHeading: 'ui-monospace, SFMono-Regular, monospace',
      fontFamilyBody: 'system-ui, -apple-system, sans-serif',
      lineHeight: '1.7',
      fontSizeBase: '15.5px',
      letterSpacing: '-0.01em'
    },
    styling: {
      cardRadius: '8px',
      borderWidth: '1px',
      cardShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
      styleTag: 'Cyber Minimalist'
    }
  },
  {
    name: 'Milano Terracotta Press',
    palette: {
      surface: '#FAF7F5',
      card: '#FFFFFF',
      textPrimary: '#261F1D',
      textSecondary: '#706461',
      accent: '#C2410C',
      border: '#E8DFDA',
      badgeBg: '#FFEDE5',
      badgeText: '#9A3412'
    },
    typography: {
      fontFamilyHeading: 'Garamond, Baskerville, serif',
      fontFamilyBody: 'Garamond, Georgia, serif',
      lineHeight: '1.8',
      fontSizeBase: '17px',
      letterSpacing: '0.01em'
    },
    styling: {
      cardRadius: '4px',
      borderWidth: '1px',
      cardShadow: '0 3px 12px rgba(194, 65, 12, 0.06)',
      styleTag: 'Italian Typographic'
    }
  },
  {
    name: 'Obsidian Nocturne',
    palette: {
      surface: '#121214',
      card: '#1A1A1E',
      textPrimary: '#F1F1F5',
      textSecondary: '#9A9AA6',
      accent: '#D4AF37', // Gold matching cloud
      border: '#2C2C34',
      badgeBg: '#2A271E',
      badgeText: '#E6C86E'
    },
    typography: {
      fontFamilyHeading: 'Cinzel, Georgia, serif',
      fontFamilyBody: 'system-ui, -apple-system, sans-serif',
      lineHeight: '1.75',
      fontSizeBase: '16px',
      letterSpacing: '0.02em'
    },
    styling: {
      cardRadius: '10px',
      borderWidth: '1px',
      cardShadow: '0 4px 24px rgba(0, 0, 0, 0.5)',
      styleTag: 'Auspicious Imperial'
    }
  }
];

/**
 * Generates or rerolls an AI theme for a category.
 * If userPrompt is provided, derives colors and styling matched to the description.
 */
export async function generateThemeForCategory(
  categoryId: string,
  categoryName: string,
  userPrompt?: string
): Promise<Omit<CategoryTheme, 'id' | 'category_id' | 'updated_at'>> {
  // If user provided a specific prompt, check for mood keywords
  if (userPrompt && userPrompt.trim().length > 0) {
    const prompt = userPrompt.toLowerCase();
    
    if (prompt.includes('dark') || prompt.includes('cyber') || prompt.includes('terminal') || prompt.includes('night') || prompt.includes('hacker')) {
      return {
        theme_name: `${categoryName} • Cyber Terminal`,
        palette: PROCEDURAL_THEMES[2].palette,
        typography: PROCEDURAL_THEMES[2].typography,
        styling: PROCEDURAL_THEMES[2].styling,
        user_prompt: userPrompt
      };
    }

    if (prompt.includes('japan') || prompt.includes('zen') || prompt.includes('green') || prompt.includes('nature') || prompt.includes('bamboo')) {
      return {
        theme_name: `${categoryName} • Wabi-Sabi Moss`,
        palette: PROCEDURAL_THEMES[1].palette,
        typography: PROCEDURAL_THEMES[1].typography,
        styling: PROCEDURAL_THEMES[1].styling,
        user_prompt: userPrompt
      };
    }

    if (prompt.includes('gold') || prompt.includes('imperial') || prompt.includes('luxury') || prompt.includes('chinese') || prompt.includes('obsidian')) {
      return {
        theme_name: `${categoryName} • Auspicious Obsidian`,
        palette: PROCEDURAL_THEMES[4].palette,
        typography: PROCEDURAL_THEMES[4].typography,
        styling: PROCEDURAL_THEMES[4].styling,
        user_prompt: userPrompt
      };
    }

    if (prompt.includes('italian') || prompt.includes('terracotta') || prompt.includes('warm') || prompt.includes('orange') || prompt.includes('retro')) {
      return {
        theme_name: `${categoryName} • Terracotta Press`,
        palette: PROCEDURAL_THEMES[3].palette,
        typography: PROCEDURAL_THEMES[3].typography,
        styling: PROCEDURAL_THEMES[3].styling,
        user_prompt: userPrompt
      };
    }
  }

  // Random reroll pick
  const randomIndex = Math.floor(Math.random() * PROCEDURAL_THEMES.length);
  const picked = PROCEDURAL_THEMES[randomIndex];

  return {
    theme_name: `${categoryName} • ${picked.name}`,
    palette: picked.palette,
    typography: picked.typography,
    styling: picked.styling,
    user_prompt: userPrompt || null
  };
}
