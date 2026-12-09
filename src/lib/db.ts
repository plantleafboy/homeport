import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { Category, CategoryTheme, InboxSource, Newsletter } from '@/types';
import { buildNewsletterFilterSql, parseFilterList, withPermanentExclusions, NewsletterFilter } from './newsletter-filter';
import { applyNewsletterState, buildNewsletterViewClause, decideSyncAction, chooseDuplicateKeeper, NewsletterState, NewsletterStatePatch, NewsletterView, SyncDecision } from './newsletter-state';
import { buildNewsletterIdentity, NewsletterIdentityInput, NewsletterProvider } from './newsletter-identity';

const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'homeport.db');

// Singleton database instance
let dbInstance: DatabaseSync | null = null;

export function getDatabase(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(DB_PATH);
    initializeSchema(dbInstance);
  }
  return dbInstance;
}

function initializeSchema(db: DatabaseSync) {
  // Inbox Sources
  db.exec(`
    CREATE TABLE IF NOT EXISTS inbox_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'imap',
      host TEXT NOT NULL,
      port INTEGER NOT NULL DEFAULT 993,
      secure INTEGER NOT NULL DEFAULT 1,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      last_synced_at TEXT,
      last_uid INTEGER DEFAULT 0,
      status TEXT DEFAULT 'idle',
      last_error TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Categories
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      color TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0
    );
  `);

  // Category Themes (Dynamic AI generated styling)
  db.exec(`
    CREATE TABLE IF NOT EXISTS category_themes (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL UNIQUE,
      theme_name TEXT NOT NULL,
      palette TEXT NOT NULL,
      typography TEXT NOT NULL,
      styling TEXT NOT NULL,
      user_prompt TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // Newsletters
  db.exec(`
    CREATE TABLE IF NOT EXISTS newsletters (
      id TEXT PRIMARY KEY,
      inbox_source_id TEXT,
      category_id TEXT,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      snippet TEXT NOT NULL,
      received_at TEXT NOT NULL,
      raw_html TEXT NOT NULL,
      clean_html TEXT NOT NULL,
      reading_time_mins INTEGER DEFAULT 3,
      is_archived INTEGER DEFAULT 0,
      archived_at TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      read_at TEXT,
      dedupe_key TEXT,
      expires_at TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
  `);

  // Existing databases predate the tags and identity columns.
  const newsletterColumns = db.prepare('PRAGMA table_info(newsletters)').all() as Array<{ name: string }>;
  if (!newsletterColumns.some(column => column.name === 'tags')) {
    db.exec("ALTER TABLE newsletters ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
  }
  if (!newsletterColumns.some(column => column.name === 'is_read')) {
    db.exec('ALTER TABLE newsletters ADD COLUMN is_read INTEGER NOT NULL DEFAULT 0');
  }
  if (!newsletterColumns.some(column => column.name === 'read_at')) {
    db.exec('ALTER TABLE newsletters ADD COLUMN read_at TEXT');
  }
  if (!newsletterColumns.some(column => column.name === 'dedupe_key')) {
    db.exec('ALTER TABLE newsletters ADD COLUMN dedupe_key TEXT');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS newsletter_tombstones (
      dedupe_key TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      first_seen_at TEXT,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Settings
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Migrate inbox_sources schema for OAuth if columns are missing
  try {
    const tableInfo = db.prepare("PRAGMA table_info(inbox_sources)").all() as Array<{ name: string }>;
    const columnNames = new Set(tableInfo.map(c => c.name));

    if (!columnNames.has('auth_type')) {
      db.exec("ALTER TABLE inbox_sources ADD COLUMN auth_type TEXT DEFAULT 'imap'");
    }
    if (!columnNames.has('access_token')) {
      db.exec("ALTER TABLE inbox_sources ADD COLUMN access_token TEXT");
    }
    if (!columnNames.has('refresh_token')) {
      db.exec("ALTER TABLE inbox_sources ADD COLUMN refresh_token TEXT");
    }
    if (!columnNames.has('token_expires_at')) {
      db.exec("ALTER TABLE inbox_sources ADD COLUMN token_expires_at TEXT");
    }
    if (!columnNames.has('account_id')) {
      db.exec("ALTER TABLE inbox_sources ADD COLUMN account_id TEXT");
    }
  } catch (migErr) {
    console.warn('Migration warning:', migErr);
  }

  // Seed default data if empty
  seedInitialData(db);
  migrateCategories(db);
  migrateNewsletterIdentity(db);
}

function seedInitialData(db: DatabaseSync) {
  const catCountStmt = db.prepare('SELECT COUNT(*) as count FROM categories');
  const catCount = (catCountStmt.get() as { count: number }).count;

  if (catCount === 0) {
    const defaultCategories: Category[] = [
      { id: 'cat_tech', name: 'Technology', description: 'Computing, software, AI, and systems engineering', color: '#3B82F6', sort_order: 1 },
      { id: 'cat_finance', name: 'Finance', description: 'Markets, macroeconomics, investing, and venture capital', color: '#10B981', sort_order: 2 },
      { id: 'cat_environment', name: 'Environment', description: 'Climate solutions, clean energy, conservation, and ecology', color: '#059669', sort_order: 3 },
      { id: 'cat_culture', name: 'Culture & Arts', description: 'Literature, philosophy, essays, and human perspectives', color: '#8B5CF6', sort_order: 4 },
      { id: 'cat_science', name: 'Science', description: 'Astronomy, biology, physics, and medical breakthroughs', color: '#EC4899', sort_order: 5 },
      { id: 'cat_design', name: 'Design', description: 'Typography, architecture, craft, and digital interfaces', color: '#F59E0B', sort_order: 6 },
    ];

    const insertCat = db.prepare(`
      INSERT INTO categories (id, name, description, color, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const cat of defaultCategories) {
      insertCat.run(cat.id, cat.name, cat.description, cat.color, cat.sort_order);
    }

    // Default Themes
    const defaultThemes: CategoryTheme[] = [
      {
        id: 'theme_tech',
        category_id: 'cat_tech',
        theme_name: 'Monokai Dim',
        palette: {
          surface: '#24251F',
          card: '#2D2E27',
          textPrimary: '#F8F8F2',
          textSecondary: '#C5C6B9',
          accent: '#A6E22E',
          border: '#49483E',
          badgeBg: '#3A3B32',
          badgeText: '#C7E879'
        },
        typography: {
          fontFamilyHeading: 'system-ui, -apple-system, sans-serif',
          fontFamilyBody: 'ui-sans-serif, system-ui, sans-serif',
          lineHeight: '1.75',
          fontSizeBase: '16px',
          letterSpacing: '-0.01em'
        },
        styling: {
          cardRadius: '8px',
          borderWidth: '1px',
          cardShadow: '0 4px 18px rgba(0, 0, 0, 0.22)',
          styleTag: 'Monokai Editorial'
        },
        user_prompt: 'A slightly dimmed Monokai-inspired editorial dark theme with muted olive surfaces, readable warm ivory text, and restrained green accents',
        updated_at: new Date().toISOString()
      },
      {
        id: 'theme_finance',
        category_id: 'cat_finance',
        theme_name: 'London Financial Telegraph',
        palette: {
          surface: '#FDFBF7',
          card: '#FFFFFF',
          textPrimary: '#1E2229',
          textSecondary: '#5A6270',
          accent: '#0D7A5F',
          border: '#E8E4DC',
          badgeBg: '#E6F4EA',
          badgeText: '#0B634D'
        },
        typography: {
          fontFamilyHeading: 'Georgia, Cambria, serif',
          fontFamilyBody: 'Georgia, serif',
          lineHeight: '1.8',
          fontSizeBase: '17px',
          letterSpacing: '0'
        },
        styling: {
          cardRadius: '4px',
          borderWidth: '1px',
          cardShadow: '0 2px 10px rgba(0, 0, 0, 0.04)',
          styleTag: 'Editorial Broadside'
        },
        user_prompt: 'Classic high-credibility financial journal with warm ivory paper and emerald accents',
        updated_at: new Date().toISOString()
      },
      {
        id: 'theme_environment',
        category_id: 'cat_environment',
        theme_name: 'Verdant Solarpunk',
        palette: {
          surface: '#F4F7F4',
          card: '#FFFFFF',
          textPrimary: '#16281B',
          textSecondary: '#4A6150',
          accent: '#15803D',
          border: '#D5E2D7',
          badgeBg: '#DCFCE7',
          badgeText: '#166534'
        },
        typography: {
          fontFamilyHeading: 'system-ui, sans-serif',
          fontFamilyBody: 'system-ui, sans-serif',
          lineHeight: '1.7',
          fontSizeBase: '16px',
          letterSpacing: '0.01em'
        },
        styling: {
          cardRadius: '12px',
          borderWidth: '1px',
          cardShadow: '0 3px 12px rgba(22, 101, 52, 0.06)',
          styleTag: 'Earthy Botanical'
        },
        user_prompt: 'Fresh organic moss-green tones with crisp breathable spacing',
        updated_at: new Date().toISOString()
      },
      {
        id: 'theme_culture',
        category_id: 'cat_culture',
        theme_name: 'Mid-Century Literary Salon',
        palette: {
          surface: '#FAF7F2',
          card: '#FFFFFF',
          textPrimary: '#2D2825',
          textSecondary: '#6B625B',
          accent: '#9333EA',
          border: '#E5DED5',
          badgeBg: '#F3E8FF',
          badgeText: '#6B21A8'
        },
        typography: {
          fontFamilyHeading: 'Garamond, Baskerville, serif',
          fontFamilyBody: 'Garamond, Georgia, serif',
          lineHeight: '1.85',
          fontSizeBase: '17.5px',
          letterSpacing: '0.01em'
        },
        styling: {
          cardRadius: '6px',
          borderWidth: '1px',
          cardShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          styleTag: 'Literary Press'
        },
        user_prompt: 'Refined serif typography on warm parchment with subtle purple ink',
        updated_at: new Date().toISOString()
      },
      {
        id: 'theme_science',
        category_id: 'cat_science',
        theme_name: 'Deep Cosmos Dark',
        palette: {
          surface: '#0B0D13',
          card: '#131722',
          textPrimary: '#EDF2F7',
          textSecondary: '#A0AEC0',
          accent: '#F43F5E',
          border: '#1F2739',
          badgeBg: '#2D1B2D',
          badgeText: '#FDA4AF'
        },
        typography: {
          fontFamilyHeading: 'system-ui, sans-serif',
          fontFamilyBody: 'ui-sans-serif, system-ui, sans-serif',
          lineHeight: '1.75',
          fontSizeBase: '16px',
          letterSpacing: '0'
        },
        styling: {
          cardRadius: '8px',
          borderWidth: '1px',
          cardShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
          styleTag: 'Observatory Nocturne'
        },
        user_prompt: 'Night sky deep indigo with rose nebular accents',
        updated_at: new Date().toISOString()
      },
      {
        id: 'theme_design',
        category_id: 'cat_design',
        theme_name: 'Swiss Modernist Grid',
        palette: {
          surface: '#F8F9FA',
          card: '#FFFFFF',
          textPrimary: '#0F172A',
          textSecondary: '#64748B',
          accent: '#EA580C',
          border: '#E2E8F0',
          badgeBg: '#FFEDD5',
          badgeText: '#C2410C'
        },
        typography: {
          fontFamilyHeading: 'Helvetica Neue, Arial, sans-serif',
          fontFamilyBody: 'Helvetica Neue, Arial, sans-serif',
          lineHeight: '1.65',
          fontSizeBase: '16px',
          letterSpacing: '-0.02em'
        },
        styling: {
          cardRadius: '2px',
          borderWidth: '1.5px',
          cardShadow: 'none',
          styleTag: 'International Typographic'
        },
        user_prompt: 'High clarity Swiss architectural minimalism with stark international orange punch',
        updated_at: new Date().toISOString()
      }
    ];

    const insertTheme = db.prepare(`
      INSERT INTO category_themes (id, category_id, theme_name, palette, typography, styling, user_prompt, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const t of defaultThemes) {
      insertTheme.run(
        t.id,
        t.category_id,
        t.theme_name,
        JSON.stringify(t.palette),
        JSON.stringify(t.typography),
        JSON.stringify(t.styling),
        t.user_prompt,
        t.updated_at
      );
    }
  }

  // Seed sample newsletters if empty
  const nlCountStmt = db.prepare('SELECT COUNT(*) as count FROM newsletters');
  const nlCount = (nlCountStmt.get() as { count: number }).count;

  if (nlCount === 0) {
    const now = new Date();
    const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();

    const sampleNewsletters: Newsletter[] = [
      {
        id: 'nl_sample_1',
        inbox_source_id: null,
        category_id: 'cat_tech',
        sender_name: 'The Pragmatic Architect',
        sender_email: 'digest@pragmaticengineer.com',
        subject: 'Issue #184: Scaling High-Throughput SQLite and Local-First Architectures',
        snippet: 'Exploring how embedded databases, edge execution, and zero-latency local caching are quietly replacing complex microservice tiers in modern web applications.',
        received_at: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
        raw_html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #222; background: #ffffff;">
            <div style="border-bottom: 2px solid #3B82F6; padding-bottom: 12px; margin-bottom: 20px;">
              <h1 style="color: #1e3a8a; font-size: 22px; margin: 0;">The Pragmatic Architect</h1>
              <span style="color: #666; font-size: 13px;">Weekly digest of systems design & software craft</span>
            </div>
            <h2 style="font-size: 20px; line-height: 1.4;">Issue #184: Scaling High-Throughput SQLite and Local-First Architectures</h2>
            <p>For two decades, web architectures defaulted to central multi-tenant relational clusters. Every click, read, and mutation traversed the public internet.</p>
            <p>Today, a quiet renaissance is happening: <strong>Local-first computing</strong>. By putting synchronous embedded SQLite directly inside your process space, read latencies drop from 60 milliseconds to 80 microseconds.</p>
            <blockquote style="border-left: 3px solid #3B82F6; margin: 16px 0; padding-left: 12px; color: #475569; font-style: italic;">
              "The fastest network round-trip is the one you never make."
            </blockquote>
            <p>In this issue, we explore synchronous WAL mode, virtualized feed windowing, and how edge devices are becoming resilient self-sufficient hubs.</p>
            <p style="font-size: 12px; color: #888; margin-top: 32px; border-top: 1px solid #eee; padding-top: 12px;">
              You are receiving this because you subscribed to The Pragmatic Architect. Unsubscribe link enclosed.
            </p>
          </div>
        `,
        clean_html: `
          <h3>The Renaissance of Embedded Systems</h3>
          <p>For two decades, software architectures defaulted to monolithic cloud databases. Every navigation and keystroke required round-tripping across public networks.</p>
          <p>Today, local-first computing is turning this assumption upside down. By pairing synchronous embedded storage like SQLite with asynchronous delta-synchronization, client interfaces achieve instant 60fps responsiveness without sacrificing data persistence.</p>
          <blockquote>The fastest network round-trip is the one you never make.</blockquote>
          <p>When combined with virtualized list rendering, modern web applications can comfortably browse through hundreds of thousands of historical publications without dropping a single frame.</p>
        `,
        reading_time_mins: 4,
        is_archived: false,
        archived_at: null,
        expires_at: oneYearLater,
        created_at: now.toISOString()
      },
      {
        id: 'nl_sample_2',
        inbox_source_id: null,
        category_id: 'cat_finance',
        sender_name: 'Macro Capital Perspectives',
        sender_email: 'research@macrocap.com',
        subject: 'Global Liquidity Flows & Central Bank Balance Sheet Normalization',
        snippet: 'A comprehensive review of cross-border capital reallocation, sovereign debt yields, and the changing dynamics of inflation resilience.',
        received_at: new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString(),
        raw_html: `
          <div style="font-family: Georgia, serif; max-width: 600px; margin: auto; padding: 24px; color: #1a1a1a; background: #fffcf8;">
            <div style="text-align: center; border-bottom: 1px solid #d4af37; padding-bottom: 16px; margin-bottom: 24px;">
              <h2 style="font-size: 24px; letter-spacing: 1px; margin: 0; text-transform: uppercase;">Macro Capital Perspectives</h2>
              <small style="color: #777;">Institutional Market Memo • Vol. 42</small>
            </div>
            <h3 style="font-size: 19px;">Global Liquidity Flows & Yield Curve Dynamics</h3>
            <p>Over the past month, sovereign bond markets have witnessed unprecedented yield divergence. As major central banks maneuver interest rate adjustments, institutional liquidity has begun rotating toward tangible assets and defensive cash flows.</p>
            <p>Key indicators suggest that the traditional equity-bond correlation is undergoing structural recalibration. Investors should monitor real yields and credit spread widening in benchmark corporate indices.</p>
            <div style="background: #f4efe6; padding: 14px; border-radius: 4px; margin: 20px 0;">
              <strong>Strategic Takeaway:</strong> Maintain a disciplined cash allocation while identifying asymmetric value in undervalued defensive sectors.
            </div>
          </div>
        `,
        clean_html: `
          <h3>Global Liquidity Flows & Yield Curve Dynamics</h3>
          <p>Over the past month, sovereign bond markets have witnessed notable yield divergence. As central banks calibrate monetary policy, institutional capital is systematically rotating toward high-quality balance sheets and inflation-protected assets.</p>
          <p>Key indicators highlight a breakdown in traditional 60/40 correlation patterns, placing a premium on capital preservation and defensive cash flow stability.</p>
          <blockquote>Maintain a disciplined allocation while identifying asymmetric value in cash-flow resilient sectors.</blockquote>
        `,
        reading_time_mins: 5,
        is_archived: true,
        archived_at: now.toISOString(),
        expires_at: null, // Preserved permanently!
        created_at: now.toISOString()
      },
      {
        id: 'nl_sample_3',
        inbox_source_id: null,
        category_id: 'cat_environment',
        sender_name: 'Ecology & Climate Frontier',
        sender_email: 'dispatch@earthfrontier.org',
        subject: 'Next-Gen Geothermal & Grid-Scale Battery Storage in 2026',
        snippet: 'Deep drilling breakthroughs are opening vast baseload clean energy potential, while sodium-ion batteries scale to stabilize renewable grids.',
        received_at: new Date(now.getTime() - 14 * 60 * 60 * 1000).toISOString(),
        raw_html: `
          <div style="font-family: -apple-system, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #1e293b; background: #ffffff;">
            <div style="background: #ecfdf5; padding: 12px 18px; border-radius: 8px; margin-bottom: 20px;">
              <span style="color: #065f46; font-weight: bold;">🌱 Earth Frontier Dispatch #92</span>
            </div>
            <h2 style="color: #047857; margin-top: 0;">Next-Gen Geothermal & Grid-Scale Battery Storage</h2>
            <p>Baseload renewable energy has long been the missing pillar of decarbonization. Unlike intermittent wind and solar, enhanced geothermal systems (EGS) produce continuous power 24/7 with zero fuel costs.</p>
            <p>Simultaneously, stationary sodium-ion grid batteries have reached commercial parity, eliminating reliance on scarce lithium and cobalt for utility storage projects.</p>
          </div>
        `,
        clean_html: `
          <h3>Unlocking Baseload Clean Energy</h3>
          <p>Baseload renewable generation represents the critical bridge to a fully decarbonized energy grid. Enhanced geothermal systems (EGS) leverage horizontal drilling advancements to tap supercritical heat miles beneath the earth's crust.</p>
          <p>Coupled with commercial sodium-ion grid storage, energy systems can now smooth out seasonal variability with abundant, non-toxic materials.</p>
        `,
        reading_time_mins: 3,
        is_archived: false,
        archived_at: null,
        expires_at: oneYearLater,
        created_at: now.toISOString()
      },
      {
        id: 'nl_sample_4',
        inbox_source_id: null,
        category_id: 'cat_design',
        sender_name: 'Form & Function Journal',
        sender_email: 'editor@formfunction.design',
        subject: 'Crafting Tactile Digital Interfaces: The Return of Weight and Texture',
        snippet: 'Why the era of sterile flat design is giving way to subtle physicality, deliberate micro-interactions, and poetic visual restraint.',
        received_at: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
        raw_html: `
          <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #111; background: #fafafa;">
            <h1 style="font-size: 26px; font-weight: 800; letter-spacing: -0.5px; border-bottom: 3px solid #111; padding-bottom: 12px;">FORM & FUNCTION</h1>
            <p style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #888;">Design Review • Autumn Edition</p>
            <h2 style="font-size: 20px; font-weight: 600;">The Return of Tactile Restraint</h2>
            <p>For more than a decade, software design chased hyper-flat homogeneity. Every screen felt frictionless, but also weightless and forgettable.</p>
            <p>We are now seeing the emergence of organic, respectful digital interfaces: thoughtful typography, deliberate pauses, and iconography rooted in cultural history, such as auspicious cloud motifs and ink strokes.</p>
          </div>
        `,
        clean_html: `
          <h3>The Return of Tactile Restraint</h3>
          <p>For more than a decade, digital design championed sterile minimalism. While clean, interfaces stripped away human touch and deliberate friction.</p>
          <p>Today's most resonant tools combine the quiet serenity of wabi-sabi with high-performance modern engineering. Icons carry cultural depth, typography invites slow reading, and software feels like a trusted instrument rather than a notification casino.</p>
        `,
        reading_time_mins: 3,
        is_archived: false,
        archived_at: null,
        expires_at: oneYearLater,
        created_at: now.toISOString()
      }
    ];

    const insertNl = db.prepare(`
      INSERT INTO newsletters (
        id, inbox_source_id, category_id, sender_name, sender_email,
        subject, snippet, received_at, raw_html, clean_html,
        reading_time_mins, is_archived, archived_at, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const nl of sampleNewsletters) {
      insertNl.run(
        nl.id,
        nl.inbox_source_id,
        nl.category_id,
        nl.sender_name,
        nl.sender_email,
        nl.subject,
        nl.snippet,
        nl.received_at,
        nl.raw_html,
        nl.clean_html,
        nl.reading_time_mins,
        nl.is_archived ? 1 : 0,
        nl.archived_at,
        nl.expires_at,
        nl.created_at
      );
    }
  }
}

// Queries
function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.length === 0) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((tag): tag is string => typeof tag === 'string').slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function mapNewsletterRow(row: Record<string, unknown>): Newsletter {
  return {
    ...row,
    is_archived: Boolean(row.is_archived),
    is_read: Boolean(row.is_read),
    read_at: (row.read_at as string) || null,
    dedupe_key: (row.dedupe_key as string) || '',
    tags: parseTags(row.tags)
  } as unknown as Newsletter;
}

interface NewsletterQueryOptions {
  categoryId?: string;
  search?: string;
  sourceIds?: string[];
}

/**
 * Category, view, source, search and read-time filter conditions shared by the
 * list and count queries.
 */
function buildNewsletterWhere(
  options: NewsletterQueryOptions,
  view: NewsletterView,
  extraClause?: string
): { whereClause: string; params: (string | number)[] } {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (options.categoryId && options.categoryId !== 'all') {
    conditions.push('n.category_id = ?');
    params.push(options.categoryId);
  }

  const viewClause = buildNewsletterViewClause(view);
  if (viewClause) conditions.push(viewClause);
  if (extraClause) conditions.push(extraClause);

  if (options.sourceIds && options.sourceIds.length > 0) {
    const includesSample = options.sourceIds.includes('sample');
    const realSourceIds = options.sourceIds.filter(s => s !== 'sample');

    if (realSourceIds.length > 0 && includesSample) {
      const placeholders = realSourceIds.map(() => '?').join(',');
      conditions.push(`(n.inbox_source_id IN (${placeholders}) OR n.inbox_source_id IS NULL)`);
      params.push(...realSourceIds);
    } else if (realSourceIds.length > 0) {
      const placeholders = realSourceIds.map(() => '?').join(',');
      conditions.push(`n.inbox_source_id IN (${placeholders})`);
      params.push(...realSourceIds);
    } else if (includesSample) {
      conditions.push('n.inbox_source_id IS NULL');
    }
  }

  if (options.search) {
    conditions.push('(n.subject LIKE ? OR n.sender_name LIKE ? OR n.snippet LIKE ? OR n.tags LIKE ?)');
    const searchTerm = `%${options.search}%`;
    params.push(searchTerm, searchTerm, searchTerm, searchTerm);
  }

  // Read-time newsletter filters: hide senders/keywords the user has excluded
  // (sample rows have no source and are always kept).
  const filterSql = buildNewsletterFilterSql(getNewsletterFilter());
  if (filterSql) {
    conditions.push(filterSql.clause);
    params.push(...filterSql.params);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

export function getNewsletters(options: NewsletterQueryOptions & {
  view?: NewsletterView;
  limit?: number;
  offset?: number;
} = {}): Newsletter[] {
  const db = getDatabase();
  const { whereClause, params } = buildNewsletterWhere(options, options.view ?? 'all');
  const limit = options.limit || 50;
  const offset = options.offset || 0;

  const stmt = db.prepare(`
    SELECT n.*, c.name as category_name, s.name as source_name
    FROM newsletters n
    LEFT JOIN categories c ON n.category_id = c.id
    LEFT JOIN inbox_sources s ON n.inbox_source_id = s.id
    ${whereClause}
    ORDER BY n.received_at DESC
    LIMIT ? OFFSET ?
  `);

  const rows = stmt.all(...params, limit, offset) as Array<Record<string, unknown>>;
  return rows.map(mapNewsletterRow) as unknown as Newsletter[];
}

/**
 * Totals for the feed and archive views under the same filters, ignoring the
 * page limit so the header badge and section counts describe the whole view.
 * Archive rows are split into read-only and archived (a row that is both is
 * counted as archived), and `archive` is their sum.
 */
export function countNewsletters(options: NewsletterQueryOptions = {}): {
  feed: number;
  read: number;
  archived: number;
  archive: number;
} {
  const db = getDatabase();

  const count = (view: NewsletterView, extraClause?: string) => {
    const { whereClause, params } = buildNewsletterWhere(options, view, extraClause);
    const row = db.prepare(`
      SELECT COUNT(*) AS total
      FROM newsletters n
      ${whereClause}
    `).get(...params) as { total: number } | undefined;
    return row?.total ?? 0;
  };

  const feed = count('feed');
  const read = count('archive', 'COALESCE(n.is_archived, 0) = 0');
  const archived = count('archive', 'COALESCE(n.is_archived, 0) = 1');

  return { feed, read, archived, archive: read + archived };
}

/**
 * Rows eligible for a re-classification pass: synced from a real (non-demo)
 * source and not manually preserved in the cloud archive.
 */
export function getSyncedNewslettersForCleanup(): Array<{
  id: string;
  sender_email: string;
  subject: string;
  snippet: string;
  clean_html: string;
}> {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT n.id, n.sender_email, n.subject, n.snippet, n.clean_html
    FROM newsletters n
    JOIN inbox_sources s ON n.inbox_source_id = s.id
    WHERE n.is_archived = 0
      AND NOT (s.auth_type = 'oauth' AND COALESCE(s.access_token, '') LIKE 'demo_%')
  `);
  return stmt.all() as Array<{
    id: string;
    sender_email: string;
    subject: string;
    snippet: string;
    clean_html: string;
  }>;
}

export function getNewslettersForCategorization(): Array<{
  id: string;
  subject: string;
  snippet: string;
  sender_name: string;
  sender_email: string;
}> {
  const db = getDatabase();
  return db.prepare(`
    SELECT id, subject, snippet, sender_name, sender_email
    FROM newsletters
  `).all() as unknown as Array<{
    id: string;
    subject: string;
    snippet: string;
    sender_name: string;
    sender_email: string;
  }>;
}

export function updateNewsletterCategory(id: string, categoryId: string): void {
  const db = getDatabase();
  db.prepare('UPDATE newsletters SET category_id = ? WHERE id = ?').run(categoryId, id);
}

export function updateNewsletterLabel(id: string, categoryId: string, tags: string[]): void {
  const db = getDatabase();
  db.prepare('UPDATE newsletters SET category_id = ?, tags = ? WHERE id = ?')
    .run(categoryId, JSON.stringify(tags), id);
}

export function deleteNewsletters(ids: string[]): number {
  if (ids.length === 0) return 0;
  const db = getDatabase();
  const stmt = db.prepare('DELETE FROM newsletters WHERE id = ?');
  let removed = 0;
  for (const id of ids) {
    const result = stmt.run(id);
    removed += Number(result.changes);
  }
  return removed;
}

export function getNewsletterById(id: string): Newsletter | null {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT n.*, c.name as category_name
    FROM newsletters n
    LEFT JOIN categories c ON n.category_id = c.id
    WHERE n.id = ?
  `);
  const row = stmt.get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapNewsletterRow(row);
}

export function getNewsletterByDedupeKey(dedupeKey: string): Newsletter | null {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT n.*, c.name as category_name
    FROM newsletters n
    LEFT JOIN categories c ON n.category_id = c.id
    WHERE n.dedupe_key = ?
    ORDER BY n.is_archived DESC, n.is_read DESC, n.received_at DESC
    LIMIT 1
  `).get(dedupeKey) as Record<string, unknown> | undefined;

  if (!row) return null;
  return mapNewsletterRow(row);
}

export function hasTombstone(dedupeKey: string): boolean {
  const db = getDatabase();
  return Boolean(db.prepare('SELECT 1 AS present FROM newsletter_tombstones WHERE dedupe_key = ?').get(dedupeKey));
}

export interface NewsletterSyncMatch {
  dedupeKey: string;
  existing: Newsletter | null;
  action: SyncDecision;
}

/**
 * One lookup used by every sync path: build the identity, find the best
 * existing row, and decide whether to insert, update or skip.
 */
export function getNewsletterSyncMatch(input: NewsletterIdentityInput): NewsletterSyncMatch {
  const identity = buildNewsletterIdentity(input);
  const existing = getNewsletterByDedupeKey(identity.dedupeKey);
  return {
    dedupeKey: identity.dedupeKey,
    existing,
    action: decideSyncAction({
      existing,
      tombstone: hasTombstone(identity.dedupeKey)
    })
  };
}

export function setNewsletterState(
  id: string,
  patch: NewsletterStatePatch
): NewsletterState | null {
  const db = getDatabase();
  const current = getNewsletterById(id);
  if (!current) return null;

  const next = applyNewsletterState(
    {
      publishedAt: current.received_at,
      isRead: Boolean(current.is_read),
      readAt: current.read_at || null,
      isArchived: current.is_archived,
      archivedAt: current.archived_at,
      expiresAt: current.expires_at
    },
    patch,
    new Date().toISOString()
  );

  db.prepare(`
    UPDATE newsletters
    SET is_read = ?, read_at = ?, is_archived = ?, archived_at = ?, expires_at = ?
    WHERE id = ?
  `).run(
    next.isRead ? 1 : 0,
    next.readAt,
    next.isArchived ? 1 : 0,
    next.archivedAt,
    next.expiresAt,
    id
  );

  return next;
}

export function purgeExpiredNewsletters(): number {
  const db = getDatabase();
  const now = new Date().toISOString();

  const expiredRead = db.prepare(`
    SELECT n.dedupe_key, n.received_at, COALESCE(s.provider, 'unknown') AS provider
    FROM newsletters n
    LEFT JOIN inbox_sources s ON s.id = n.inbox_source_id
    WHERE n.is_archived = 0
      AND n.expires_at IS NOT NULL
      AND n.expires_at < ?
      AND n.is_read = 1
      AND n.dedupe_key IS NOT NULL
  `).all(now) as Array<{ dedupe_key: string; received_at: string; provider: string }>;

  const insertTombstone = db.prepare(`
    INSERT INTO newsletter_tombstones (dedupe_key, provider, first_seen_at, reason, created_at)
    VALUES (?, ?, ?, 'read', ?)
    ON CONFLICT(dedupe_key) DO NOTHING
  `);

  for (const row of expiredRead) {
    insertTombstone.run(row.dedupe_key, row.provider, row.received_at, now);
  }

  const stmt = db.prepare(`
    DELETE FROM newsletters
    WHERE is_archived = 0
      AND expires_at IS NOT NULL
      AND expires_at < ?
  `);
  const result = stmt.run(now);
  return Number(result.changes ?? 0);
}

export function getCategories(): Category[] {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC');
  return stmt.all() as unknown as Category[];
}

export function getCategoryThemes(): Record<string, CategoryTheme> {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM category_themes');
  const rows = stmt.all() as Array<Record<string, unknown>>;
  const map: Record<string, CategoryTheme> = {};
  for (const r of rows) {
    map[r.category_id as string] = {
      id: r.id as string,
      category_id: r.category_id as string,
      theme_name: r.theme_name as string,
      palette: JSON.parse(r.palette as string),
      typography: JSON.parse(r.typography as string),
      styling: JSON.parse(r.styling as string),
      user_prompt: (r.user_prompt as string) || null,
      updated_at: r.updated_at as string
    };
  }
  return map;
}

export function updateCategoryTheme(
  categoryId: string,
  themeData: {
    themeName: string;
    palette: unknown;
    typography: unknown;
    styling: unknown;
    userPrompt?: string;
  }
) {
  const db = getDatabase();
  const now = new Date().toISOString();
  const id = `theme_${categoryId}`;

  const stmt = db.prepare(`
    INSERT INTO category_themes (id, category_id, theme_name, palette, typography, styling, user_prompt, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(category_id) DO UPDATE SET
      theme_name = excluded.theme_name,
      palette = excluded.palette,
      typography = excluded.typography,
      styling = excluded.styling,
      user_prompt = excluded.user_prompt,
      updated_at = excluded.updated_at
  `);

  stmt.run(
    id,
    categoryId,
    themeData.themeName,
    JSON.stringify(themeData.palette),
    JSON.stringify(themeData.typography),
    JSON.stringify(themeData.styling),
    themeData.userPrompt || null,
    now
  );
}

export function getInboxSources(): InboxSource[] {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM inbox_sources ORDER BY created_at DESC');
  const rows = stmt.all() as Array<Record<string, unknown>>;
  return rows.map(r => ({
    ...r,
    auth_type: (r.auth_type as 'oauth' | 'imap') || 'imap',
    secure: Boolean(r.secure),
    is_active: Boolean(r.is_active),
    password: undefined, // never leak password
    access_token: undefined, // never leak raw token to frontend
    refresh_token: undefined
  })) as unknown as InboxSource[];
}

export function getInboxSourceForSync(id: string): InboxSource | null {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM inbox_sources WHERE id = ?');
  const row = stmt.get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...row,
    auth_type: (row.auth_type as 'oauth' | 'imap') || 'imap',
    secure: Boolean(row.secure),
    is_active: Boolean(row.is_active)
  } as unknown as InboxSource;
}

export function getSetting(key: string): string | null {
  const db = getDatabase();
  const stmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const row = stmt.get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  stmt.run(key, value);
}

/** Sender/subject rules used both when syncing and when reading the feed. */
export function getNewsletterFilter(): NewsletterFilter {
  return withPermanentExclusions({
    includeSenders: parseFilterList(getSetting('newsletter_include_senders')),
    excludeSenders: parseFilterList(getSetting('newsletter_exclude_senders')),
    includeKeywords: parseFilterList(getSetting('newsletter_include_keywords')),
    excludeKeywords: parseFilterList(getSetting('newsletter_exclude_keywords'))
  });
}

const ALLOWED_SYNC_PERIODS = [7, 30, 90, 180];

/** How far back each sync looks, in days (7d / 1m / 3m / 6m). */
export function getSyncPeriodDays(): number {
  const parsed = Number(getSetting('sync_period_days'));
  return ALLOWED_SYNC_PERIODS.includes(parsed) ? parsed : 30;
}

/** Safety cap on messages inspected per source per sync. */
export function getSyncMaxMessages(): number {
  const parsed = Number(getSetting('sync_max_messages'));
  if (!Number.isFinite(parsed) || parsed < 10) return 100;
  return Math.min(Math.floor(parsed), 500);
}

export function saveOAuthSource(data: {
  id?: string;
  name: string;
  provider: 'gmail' | 'outlook';
  username: string;
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  accountId?: string;
}): string {
  const db = getDatabase();
  const id = data.id || `inbox_${data.provider}_${Date.now()}`;
  const now = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO inbox_sources (
      id, name, provider, auth_type, host, port, secure, username, password,
      access_token, refresh_token, token_expires_at, account_id,
      status, is_active, created_at
    ) VALUES (?, ?, ?, 'oauth', ?, 993, 1, ?, '', ?, ?, ?, ?, 'idle', 1, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      access_token = excluded.access_token,
      refresh_token = CASE WHEN excluded.refresh_token IS NOT NULL AND excluded.refresh_token != '' THEN excluded.refresh_token ELSE inbox_sources.refresh_token END,
      token_expires_at = excluded.token_expires_at,
      status = 'idle',
      last_error = NULL
  `);

  stmt.run(
    id,
    data.name,
    data.provider,
    data.provider === 'gmail' ? 'imap.gmail.com' : 'outlook.office365.com',
    data.username,
    data.accessToken,
    data.refreshToken || null,
    data.tokenExpiresAt || null,
    data.accountId || null,
    now
  );

  return id;
}

export function updateOAuthTokens(id: string, accessToken: string, refreshToken?: string, expiresAt?: string) {
  const db = getDatabase();
  if (refreshToken) {
    const stmt = db.prepare(`
      UPDATE inbox_sources
      SET access_token = ?, refresh_token = ?, token_expires_at = ?
      WHERE id = ?
    `);
    stmt.run(accessToken, refreshToken, expiresAt || null, id);
  } else {
    const stmt = db.prepare(`
      UPDATE inbox_sources
      SET access_token = ?, token_expires_at = ?
      WHERE id = ?
    `);
    stmt.run(accessToken, expiresAt || null, id);
  }
}

export function saveInboxSource(source: Omit<InboxSource, 'id' | 'created_at' | 'status' | 'last_synced_at' | 'last_uid' | 'last_error'> & { id?: string }): string {
  const db = getDatabase();
  const id = source.id || `inbox_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  const stmt = db.prepare(`
    INSERT INTO inbox_sources (id, name, provider, host, port, secure, username, password, status, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'idle', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      provider = excluded.provider,
      host = excluded.host,
      port = excluded.port,
      secure = excluded.secure,
      username = excluded.username,
      password = CASE WHEN excluded.password != '' THEN excluded.password ELSE inbox_sources.password END,
      is_active = excluded.is_active
  `);

  stmt.run(
    id,
    source.name,
    source.provider,
    source.host || '',
    source.port || 993,
    source.secure ? 1 : 0,
    source.username,
    source.password || '',
    source.is_active ? 1 : 0,
    now
  );

  return id;
}

export function deleteInboxSource(id: string) {
  const db = getDatabase();
  const stmt = db.prepare('DELETE FROM inbox_sources WHERE id = ?');
  stmt.run(id);
}

export function updateInboxSyncStatus(id: string, status: 'idle' | 'syncing' | 'error', lastError: string | null = null, lastUid?: number) {
  const db = getDatabase();
  const now = new Date().toISOString();
  if (lastUid !== undefined) {
    const stmt = db.prepare(`
      UPDATE inbox_sources
      SET status = ?, last_error = ?, last_synced_at = ?, last_uid = ?
      WHERE id = ?
    `);
    stmt.run(status, lastError, now, lastUid, id);
  } else {
    const stmt = db.prepare(`
      UPDATE inbox_sources
      SET status = ?, last_error = ?, last_synced_at = ?
      WHERE id = ?
    `);
    stmt.run(status, lastError, now, id);
  }
}

export function hasNewsletter(id: string): boolean {
  const db = getDatabase();
  return Boolean(db.prepare('SELECT 1 AS present FROM newsletters WHERE id = ?').get(id));
}

export function insertNewsletter(nl: Omit<Newsletter, 'created_at'>): { id: string; isNew: boolean } {
  const db = getDatabase();
  const now = new Date().toISOString();
  // Upserts refresh existing rows, so check first: only genuinely new rows should
  // be reported as "new" to the sync result.
  const existing = db.prepare('SELECT 1 AS present FROM newsletters WHERE id = ?').get(nl.id);
  const provider: NewsletterProvider = nl.inbox_source_id
    ? normalizeProvider(
        (db.prepare('SELECT provider FROM inbox_sources WHERE id = ?').get(nl.inbox_source_id) as
          | { provider: string }
          | undefined)?.provider
      )
    : 'sample';
  const dedupeKey = nl.dedupe_key || buildNewsletterIdentity({
    provider,
    publishedAt: nl.received_at,
    senderEmail: nl.sender_email,
    subject: nl.subject
  }).dedupeKey;

  const stmt = db.prepare(`
    INSERT INTO newsletters (
      id, inbox_source_id, category_id, sender_name, sender_email,
      subject, snippet, received_at, raw_html, clean_html,
      reading_time_mins, is_archived, archived_at, is_read, read_at,
      dedupe_key, expires_at, tags, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      category_id = excluded.category_id,
      sender_name = excluded.sender_name,
      sender_email = excluded.sender_email,
      subject = excluded.subject,
      snippet = excluded.snippet,
      received_at = excluded.received_at,
      raw_html = excluded.raw_html,
      clean_html = excluded.clean_html,
      reading_time_mins = excluded.reading_time_mins,
      expires_at = CASE
        WHEN newsletters.is_archived = 1 THEN newsletters.expires_at
        ELSE excluded.expires_at
      END,
      dedupe_key = CASE
        WHEN newsletters.dedupe_key IS NULL OR newsletters.dedupe_key = ''
        THEN excluded.dedupe_key
        ELSE newsletters.dedupe_key
      END,
      tags = CASE WHEN excluded.tags = '[]' THEN newsletters.tags ELSE excluded.tags END
  `);

  stmt.run(
    nl.id,
    nl.inbox_source_id,
    nl.category_id,
    nl.sender_name,
    nl.sender_email,
    nl.subject,
    nl.snippet,
    nl.received_at,
    nl.raw_html,
    nl.clean_html,
    nl.reading_time_mins,
    nl.is_archived ? 1 : 0,
    nl.archived_at,
    nl.is_read ? 1 : 0,
    nl.read_at || null,
    dedupeKey,
    nl.expires_at,
    JSON.stringify(nl.tags || []),
    now
  );

  return { id: nl.id, isNew: !existing };
}

/**
 * Normalises the stream list on every startup:
 * Technology, Social, Finance, Culture & Arts, Environment.
 * Retired streams are folded into their nearest survivor.
 */
function migrateCategories(db: DatabaseSync) {
  const upsert = db.prepare(`
    INSERT INTO categories (id, name, description, color, sort_order)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      color = excluded.color,
      sort_order = excluded.sort_order
  `);

  const streams: Array<[string, string, string, string, number]> = [
    ['cat_tech', 'Technology', 'Software, hardware, AI, engineering, and startups', '#3B82F6', 1],
    ['cat_social', 'Social', 'Society, politics, community, education, media, and civic life', '#F97316', 2],
    ['cat_finance', 'Finance', 'Markets, macroeconomics, investing, and business', '#10B981', 3],
    ['cat_culture', 'Culture & Arts', 'Arts, books, music, film, design, food, and lifestyle', '#8B5CF6', 4],
    ['cat_environment', 'Environment', 'Climate, energy, nature, conservation, and sustainability', '#059669', 5]
  ];

  for (const stream of streams) {
    upsert.run(...stream);
  }

  // Fold retired streams into their nearest survivor.
  db.prepare("UPDATE newsletters SET category_id = 'cat_tech' WHERE category_id = 'cat_science'").run();
  db.prepare("UPDATE newsletters SET category_id = 'cat_culture' WHERE category_id = 'cat_design'").run();
  db.prepare("DELETE FROM category_themes WHERE category_id IN ('cat_science', 'cat_design')").run();
  db.prepare("DELETE FROM categories WHERE id IN ('cat_science', 'cat_design')").run();

  // Give the new Social stream a default theme.
  const hasSocialTheme = db.prepare("SELECT 1 AS present FROM category_themes WHERE category_id = 'cat_social'").get();
  if (!hasSocialTheme) {
    const palette = {
      surface: '#FBF7F3',
      card: '#FFFFFF',
      textPrimary: '#241C17',
      textSecondary: '#6D5D53',
      accent: '#C2410C',
      border: '#EADFD7',
      badgeBg: '#FFEDE5',
      badgeText: '#9A3412'
    };
    const typography = {
      fontFamilyHeading: 'Georgia, Cambria, serif',
      fontFamilyBody: 'system-ui, -apple-system, sans-serif',
      lineHeight: '1.75',
      fontSizeBase: '16.5px',
      letterSpacing: '0'
    };
    const styling = {
      cardRadius: '8px',
      borderWidth: '1px',
      cardShadow: '0 2px 12px rgba(36, 28, 23, 0.05)',
      styleTag: 'Civic Editorial'
    };

    db.prepare(`
      INSERT INTO category_themes (id, category_id, theme_name, palette, typography, styling, user_prompt, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'theme_social',
      'cat_social',
      'Terracotta Civic Press',
      JSON.stringify(palette),
      JSON.stringify(typography),
      JSON.stringify(styling),
      null,
      new Date().toISOString()
    );
  }

  // Replace the old Kyoto presets with the dim Monokai palette. Preserve other
  // themes the user has generated or customized.
  const monokaiPalette = {
    surface: '#24251F',
    card: '#2D2E27',
    textPrimary: '#F8F8F2',
    textSecondary: '#C5C6B9',
    accent: '#A6E22E',
    border: '#49483E',
    badgeBg: '#3A3B32',
    badgeText: '#C7E879'
  };
  const monokaiTypography = {
    fontFamilyHeading: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontFamilyBody: 'system-ui, -apple-system, sans-serif',
    lineHeight: '1.72',
    fontSizeBase: '16px',
    letterSpacing: '-0.01em'
  };
  const monokaiStyling = {
    cardRadius: '8px',
    borderWidth: '1px',
    cardShadow: '0 4px 18px rgba(0, 0, 0, 0.22)',
    styleTag: 'Monokai Editorial'
  };

  const legacyKyotoThemes = db.prepare(`
    SELECT ct.category_id, c.name AS category_name
    FROM category_themes ct
    JOIN categories c ON c.id = ct.category_id
    WHERE ct.theme_name = 'Kyoto Cyber Minimalism'
       OR ct.theme_name LIKE '%Kyoto Moss & Bamboo'
  `).all() as Array<{ category_id: string; category_name: string }>;

  const replaceKyotoTheme = db.prepare(`
    UPDATE category_themes
    SET theme_name = ?, palette = ?, typography = ?, styling = ?, user_prompt = ?, updated_at = ?
    WHERE category_id = ?
  `);
  for (const theme of legacyKyotoThemes) {
    replaceKyotoTheme.run(
      `${theme.category_name} • Monokai Dim`,
      JSON.stringify(monokaiPalette),
      JSON.stringify(monokaiTypography),
      JSON.stringify(monokaiStyling),
      'A slightly dimmed Monokai-inspired editorial dark theme',
      new Date().toISOString(),
      theme.category_id
    );
  }
}

function normalizeProvider(value: unknown): NewsletterProvider {
  if (value === 'gmail' || value === 'outlook' || value === 'imap') return value;
  return 'unknown';
}

function migrateNewsletterIdentity(db: DatabaseSync) {
  const rows = db.prepare(`
    SELECT n.id, n.received_at, n.sender_email, n.subject, n.dedupe_key,
           n.inbox_source_id, s.provider AS source_provider
    FROM newsletters n
    LEFT JOIN inbox_sources s ON s.id = n.inbox_source_id
  `).all() as Array<{
    id: string;
    received_at: string;
    sender_email: string;
    subject: string;
    dedupe_key: string | null;
    inbox_source_id: string | null;
    source_provider: string | null;
  }>;

  const update = db.prepare('UPDATE newsletters SET dedupe_key = ? WHERE id = ?');

  for (const row of rows) {
    if (row.dedupe_key) continue;
    const provider: NewsletterProvider = row.inbox_source_id
      ? normalizeProvider(row.source_provider)
      : 'sample';
    const identity = buildNewsletterIdentity({
      provider,
      publishedAt: row.received_at,
      senderEmail: row.sender_email,
      subject: row.subject
    });
    update.run(identity.dedupeKey, row.id);
  }

  const duplicateKeys = db.prepare(`
    SELECT dedupe_key
    FROM newsletters
    WHERE dedupe_key IS NOT NULL
    GROUP BY dedupe_key
    HAVING COUNT(*) > 1
  `).all() as Array<{ dedupe_key: string }>;

  let resolved = 0;
  const deleteRow = db.prepare('DELETE FROM newsletters WHERE id = ?');
  for (const { dedupe_key } of duplicateKeys) {
    const rows = db.prepare(`
      SELECT id, is_archived, is_read, received_at
      FROM newsletters
      WHERE dedupe_key = ?
    `).all(dedupe_key) as Array<{
      id: string;
      is_archived: number;
      is_read: number;
      received_at: string;
    }>;

    const keeper = chooseDuplicateKeeper(
      rows.map(row => ({
        ...row,
        is_archived: Boolean(row.is_archived),
        is_read: Boolean(row.is_read)
      }))
    );

    for (const row of rows) {
      if (row.id !== keeper?.id) {
        deleteRow.run(row.id);
        resolved++;
      }
    }
  }

  if (resolved > 0) {
    console.warn(
      `[identity] resolved ${resolved} duplicate newsletter rows; ` +
      'kept the archived/read/newest row for each identity.'
    );
  }

  db.exec('CREATE INDEX IF NOT EXISTS idx_newsletters_dedupe_key ON newsletters(dedupe_key)');
  try {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_newsletters_dedupe_key_unique ON newsletters(dedupe_key)');
  } catch {
    console.warn(
      '[identity] duplicate newsletter identities prevent a unique index; ' +
      'the non-unique index and best-row lookup remain in use.'
    );
  }
}
