import { NextRequest, NextResponse } from 'next/server';
import { getSetting, setSetting } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Only non-secret newsletter-refinement settings are readable/writable here.
const FILTER_KEYS = [
  'newsletter_include_senders',
  'newsletter_exclude_senders',
  'newsletter_include_keywords',
  'newsletter_exclude_keywords',
  'gmail_query',
  'sync_period_days',
  'sync_max_messages'
] as const;

const MAX_VALUE_LENGTH = 4000;

export async function GET() {
  const settings: Record<string, string> = {};
  for (const key of FILTER_KEYS) {
    settings[key] = getSetting(key) || '';
  }
  return NextResponse.json({ success: true, settings });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    for (const key of FILTER_KEYS) {
      const value = payload[key];
      if (typeof value === 'string') {
        setSetting(key, value.slice(0, MAX_VALUE_LENGTH));
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error saving settings:', error);
    return NextResponse.json({ success: false, error: 'Failed to save settings' }, { status: 500 });
  }
}
