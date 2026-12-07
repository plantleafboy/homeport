export interface InboxSource {
  id: string;
  name: string;
  provider: 'gmail' | 'outlook' | 'imap' | 'custom';
  auth_type?: 'oauth' | 'imap';
  host?: string;
  port?: number;
  secure?: boolean;
  username: string;
  password?: string;
  access_token?: string;
  refresh_token?: string;
  token_expires_at?: string;
  account_id?: string;
  last_synced_at: string | null;
  last_uid: number;
  status: 'idle' | 'syncing' | 'error';
  last_error: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  color: string;
  sort_order: number;
}

export interface ThemePalette {
  surface: string;
  card: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  border: string;
  badgeBg: string;
  badgeText: string;
}

export interface ThemeTypography {
  fontFamilyHeading: string;
  fontFamilyBody: string;
  lineHeight: string;
  fontSizeBase: string;
  letterSpacing: string;
}

export interface ThemeStyling {
  cardRadius: string;
  borderWidth: string;
  cardShadow: string;
  styleTag: string; // e.g. 'Zen Minimalist', 'Tokyo Terminal', 'Warm Editorial'
}

export interface CategoryTheme {
  id: string;
  category_id: string;
  theme_name: string;
  palette: ThemePalette;
  typography: ThemeTypography;
  styling: ThemeStyling;
  user_prompt: string | null;
  updated_at: string;
}

export interface Newsletter {
  id: string;
  inbox_source_id: string | null;
  source_name?: string;
  category_id: string | null;
  category_name?: string;
  sender_name: string;
  sender_email: string;
  subject: string;
  snippet: string;
  received_at: string;
  raw_html: string;
  clean_html: string;
  reading_time_mins: number;
  is_archived: boolean;
  archived_at: string | null;
  is_read?: boolean;
  read_at?: string | null;
  dedupe_key?: string;
  expires_at: string | null; // null if archived, or 365 days from received_at
  created_at: string;
  tags?: string[];
}

export type ViewMode = 'themed' | 'original';

export interface SyncResult {
  sourceId: string;
  sourceName: string;
  newCount: number;
  error?: string;
}
