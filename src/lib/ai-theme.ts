import { Category, CategoryTheme, ThemePalette, ThemeStyling, ThemeTypography } from '@/types';
import { getSetting } from './db';

/**
 * Streams are intentionally narrow. Each newsletter is routed to exactly one.
 */
const STREAM_GUIDES: Record<string, string> = {
  cat_tech: 'Technology: software, hardware, AI, engineering, cybersecurity, developer tools, startups, space, science',
  cat_social: 'Social: society, politics, community, education, media, law, civic life, local events',
  cat_finance: 'Finance: markets, macroeconomics, investing, business, venture capital, personal finance',
  cat_culture: 'Culture & Arts: arts, books, music, film, design, food, travel, lifestyle',
  cat_environment: 'Environment: climate, energy, nature, conservation, sustainability, ecology'
};

const KEYWORDS: Record<string, string[]> = {
  cat_tech: ['software', 'code', 'coding', 'developer', 'programming', 'ai', 'llm', 'engineering', 'cloud', 'database', 'api', 'tech', 'python', 'javascript', 'typescript', 'rust', 'linux', 'hardware', 'cybersecurity', 'security', 'startup', 'quantum', 'robotics', 'space', 'astronomy', 'science', 'physics', 'biology', 'vehicle', 'vehicles', 'car', 'cars', 'truck', 'trucks', 'auto', 'automotive', 'ev', 'css', 'html', 'frontend', 'web'],
  cat_social: ['society', 'social', 'politics', 'political', 'community', 'education', 'school', 'university', 'alumni', 'media', 'journalism', 'government', 'policy', 'law', 'legal', 'labour', 'labor', 'ethics', 'civic', 'activism', 'sport', 'sports', 'local', 'events', 'charity', 'health', 'library', 'council', 'volunteer', 'learning', 'language'],
  cat_finance: ['market', 'markets', 'stock', 'stocks', 'investing', 'investor', 'venture', 'capital', 'inflation', 'fed', 'economy', 'economic', 'yield', 'portfolio', 'asset', 'revenue', 'bank', 'banking', 'earnings', 'macro', 'finance', 'financial', 'business', 'tax'],
  cat_culture: ['philosophy', 'book', 'books', 'essay', 'literature', 'history', 'art', 'arts', 'music', 'film', 'cinema', 'poetry', 'design', 'typography', 'architecture', 'craft', 'food', 'travel', 'lifestyle', 'fashion', 'culture', 'theatre', 'theater'],
  cat_environment: ['climate', 'energy', 'solar', 'carbon', 'geothermal', 'ecology', 'nature', 'conservation', 'biodiversity', 'emissions', 'green', 'sustainability', 'grid', 'renewable', 'environment', 'environmental', 'wildlife']
};

export type AIProvider = 'ollama' | 'gemini';

export interface AIConfig {
  provider: AIProvider;
  baseUrl: string;
  model: string;
  apiKey: string;
  webModel: string;
  configured: boolean;
}

export function getAIConfig(): AIConfig {
  const provider: AIProvider = getSetting('ai_provider') === 'gemini' ? 'gemini' : 'ollama';
  const baseUrl = (getSetting('ai_base_url') || '').trim();
  const model = (getSetting('ai_model') || '').trim();
  const apiKey = (getSetting('ai_api_key') || '').trim();
  const webModel = (getSetting('ai_web_model') || 'gemini-flash-lite-latest').trim();
  const configured = provider === 'gemini'
    ? Boolean(apiKey)
    : Boolean(baseUrl && model);

  return { provider, baseUrl, model, apiKey, webModel, configured };
}

async function classifyWithAI(
  subject: string,
  snippet: string,
  sender: string,
  categories: Category[]
): Promise<string | null> {
  const config = getAIConfig();
  if (!config.configured) return null;

  const root = config.baseUrl.replace(/\/+$/, '');
  const endpoint = `${/\/v\d+$/.test(root) ? root : `${root}/v1`}/chat/completions`;

  const streams = categories
    .map(category => `- ${category.id} (${category.name}): ${STREAM_GUIDES[category.id] || category.description}`)
    .join('\n');

  const prompt = [
    'You route newsletter emails into exactly one stream.',
    `Streams:\n${streams}`,
    'Pick the single best stream. If the email genuinely spans several, choose the one closest to its main subject. If unsure, use cat_social.',
    'Respond with JSON only, no prose: {"category_id":"cat_..."}',
    '',
    `From: ${sender}`,
    `Subject: ${subject}`,
    `Preview: ${snippet.slice(0, 700)}`
  ].join('\n');

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: 40,
        messages: [
          { role: 'system', content: 'You are a precise newsletter classifier. Reply with JSON only.' },
          { role: 'user', content: prompt }
        ]
      }),
      signal: AbortSignal.timeout(12_000)
    });

    if (!response.ok) {
      throw new Error(`AI endpoint returned ${response.status}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    const match = typeof content === 'string' ? content.match(/\{[\s\S]*\}/) : null;
    if (!match) return null;

    const parsed = JSON.parse(match[0]) as { category_id?: string };
    const id = parsed.category_id;
    return id && categories.some(category => category.id === id) ? id : null;
  } catch (error) {
    console.warn(
      'AI stream classification failed, using keyword fallback:',
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}

/**
 * Classifies a newsletter into one of the configured streams.
 * Uses an OpenAI-compatible model when configured, otherwise keyword scoring.
 */
export async function classifyNewsletterCategory(
  subject: string,
  snippet: string,
  sender: string,
  categories: Category[]
): Promise<string> {
  if (categories.length === 0) return 'cat_social';

  const aiCategory = await classifyWithAI(subject, snippet, sender, categories);
  if (aiCategory) return aiCategory;

  return classifyNewsletterCategoryLocal(subject, snippet, sender, categories);
}

/**
 * Instant, offline classification. Used as the provisional label during a
 * sync and as the fallback when the AI endpoint is unavailable.
 */
export function classifyNewsletterCategoryLocal(
  subject: string,
  snippet: string,
  sender: string,
  categories: Category[]
): string {
  if (categories.length === 0) return 'cat_social';

  const text = `${subject} ${snippet} ${sender}`.toLowerCase();
  let bestId = categories.some(category => category.id === 'cat_social') ? 'cat_social' : categories[0].id;
  let bestScore = 0;

  for (const category of categories) {
    const words = KEYWORDS[category.id];
    if (!words) continue;
    const score = words.reduce((total, word) => {
      // Short words need word boundaries ("ai" must not match "daily"), but
      // longer words may live inside domains ("softwareleadweekly.com").
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = word.length >= 5
        ? text.includes(word)
        : new RegExp(`\\b${escaped}\\b`, 'i').test(text);
      return matches ? total + 1 : total;
    }, 0);
    if (score > bestScore) {
      bestScore = score;
      bestId = category.id;
    }
  }

  return bestId;
}

export interface NewsletterLabelItem {
  id: string;
  subject: string;
  snippet: string;
  sender: string;
}

export interface NewsletterLabel {
  stream: string;
  tags: string[];
}

function sanitizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const tag = value.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= 4) break;
  }

  return tags;
}

/**
 * Labels a batch of newsletters in one (or a few) model calls and returns
 * id → stream. Missing ids are left to the local fallback.
 */
export async function classifyNewsletterBatch(
  items: NewsletterLabelItem[],
  categories: Category[],
  providerOverride?: AIProvider
): Promise<Map<string, NewsletterLabel>> {
  const config = getAIConfig();
  const provider = providerOverride || config.provider;
  const labels = new Map<string, NewsletterLabel>();
  if (items.length === 0 || categories.length === 0) return labels;

  const configured = provider === 'gemini'
    ? Boolean(config.apiKey)
    : Boolean(config.baseUrl && config.model);
  if (!configured) return labels;

  const CHUNK_SIZE = 8;
  for (let index = 0; index < items.length; index += CHUNK_SIZE) {
    const chunk = items.slice(index, index + CHUNK_SIZE);
    try {
      const chunkLabels = await labelBatchChunk(chunk, categories, config, provider);
      for (const [id, label] of chunkLabels) labels.set(id, label);
    } catch (error) {
      console.warn(
        'Batch stream labelling failed:',
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  return labels;
}

function buildBatchPrompt(items: NewsletterLabelItem[], categories: Category[]): string {
  const streams = categories
    .map(category => `- ${category.id} (${category.name}): ${STREAM_GUIDES[category.id] || category.description}`)
    .join('\n');

  const payload = items.map(item => ({
    id: item.id,
    from: item.sender.slice(0, 80),
    subject: item.subject.slice(0, 160),
    preview: item.snippet.slice(0, 400)
  }));

  return [
    'You label newsletter emails with exactly one stream id each.',
    `Streams:\n${streams}`,
    'Examples:',
    '- "Issue #184: Scaling SQLite for local-first apps" → cat_tech',
    '- "Space Weekly Newsletter: new telescope images" → cat_tech',
    '- "Parkrun weekly news and volunteer updates" → cat_social',
    '- "Markets wrap: inflation and rate expectations" → cat_finance',
    '- "Album reviews and gig listings this week" → cat_culture',
    '- "How grid-scale batteries are changing clean energy" → cat_environment',
    'Rules: choose the single best stream for each item; do not invent ids; one result per item.',
    'Space, astronomy and science publications always belong to cat_tech, never cat_culture.',
    'Cars, vehicles and engineering belong to cat_tech. Arts, books, music, design and lifestyle belong to cat_culture.',
    'For each item add up to 4 short search tags (1-2 words): specific topics, places, companies, technologies or formats. Examples: Cars, EV, Canterbury, Database, AI. Do not repeat the stream name and do not duplicate tags.',
    'Return JSON only, in this shape: {"results":[{"id":"<item id>","stream":"cat_...","tags":["Tag","Tag"]}]}',
    '',
    `Items:\n${JSON.stringify(payload)}`
  ].join('\n');
}

async function labelBatchChunk(
  items: NewsletterLabelItem[],
  categories: Category[],
  config: AIConfig,
  provider: AIProvider
): Promise<Map<string, NewsletterLabel>> {
  const prompt = buildBatchPrompt(items, categories);
  const validStreams = new Set(categories.map(category => category.id));
  const validIds = new Set(items.map(item => item.id));

  const content = provider === 'gemini'
    ? await callGemini(prompt, validStreams, config)
    : await callOllama(prompt, validStreams, config);

  const labels = new Map<string, NewsletterLabel>();
  if (typeof content !== 'string') return labels;

  const match = content.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
  if (!match) return labels;

  const parsed = JSON.parse(match[0]) as
    | { results?: Array<{ id?: string; stream?: string; tags?: unknown }> }
    | Array<{ id?: string; stream?: string; tags?: unknown }>;
  const rows = Array.isArray(parsed) ? parsed : parsed.results || [];

  for (const row of rows) {
    if (typeof row.id === 'string' && typeof row.stream === 'string'
      && validIds.has(row.id) && validStreams.has(row.stream)) {
      labels.set(row.id, {
        stream: row.stream,
        tags: sanitizeTags(row.tags)
      });
    }
  }

  return labels;
}

async function callOllama(
  prompt: string,
  validStreams: Set<string>,
  config: AIConfig
): Promise<string | undefined> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const schema = {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            stream: { type: 'string', enum: Array.from(validStreams) },
            tags: { type: 'array', items: { type: 'string' }, maxItems: 4 }
          },
          required: ['id', 'stream']
        }
      }
    },
    required: ['results']
  };

  const response = await fetch(`${base.replace(/\/v1$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model,
      stream: false,
      format: schema,
      keep_alive: '10m',
      options: { temperature: 0, num_ctx: 8192 },
      messages: [
        { role: 'system', content: 'You are a precise newsletter classifier. Reply with JSON only.' },
        { role: 'user', content: prompt }
      ]
    }),
    signal: AbortSignal.timeout(120_000)
  });

  if (!response.ok) throw new Error(`Ollama returned ${response.status}`);
  const data = await response.json();
  return data?.message?.content;
}

async function callGemini(
  prompt: string,
  validStreams: Set<string>,
  config: AIConfig
): Promise<string | undefined> {
  const model = config.webModel || 'gemini-flash-lite-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      results: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            stream: { type: 'STRING', enum: Array.from(validStreams) },
            tags: { type: 'ARRAY', items: { type: 'STRING' } }
          },
          required: ['id', 'stream']
        }
      }
    },
    required: ['results']
  };

  const init: RequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.apiKey
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema
      }
    }),
    signal: AbortSignal.timeout(60_000)
  };

  let response = await fetch(url, init);
  // Free-tier quotas occasionally return 429/503; one short retry is enough.
  if (response.status === 429 || response.status === 503) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    response = await fetch(url, init);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Gemini returned ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`);
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return undefined;
  return parts.map((part: { text?: string }) => part.text || '').join('');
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
