import { NextRequest, NextResponse } from 'next/server';
import { getSetting, setSetting } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    success: true,
    config: {
      provider: getSetting('ai_provider') === 'gemini' ? 'gemini' : 'ollama',
      baseUrl: getSetting('ai_base_url') || '',
      model: getSetting('ai_model') || '',
      webModel: getSetting('ai_web_model') || 'gemini-flash-lite-latest',
      hasApiKey: Boolean(getSetting('ai_api_key'))
    }
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;

    if (payload.provider === 'ollama' || payload.provider === 'gemini') {
      setSetting('ai_provider', payload.provider);
    }
    if (typeof payload.baseUrl === 'string') {
      setSetting('ai_base_url', payload.baseUrl.trim().slice(0, 500));
    }
    if (typeof payload.model === 'string') {
      setSetting('ai_model', payload.model.trim().slice(0, 200));
    }
    if (typeof payload.webModel === 'string') {
      setSetting('ai_web_model', payload.webModel.trim().slice(0, 200));
    }
    if (typeof payload.apiKey === 'string' && payload.apiKey.trim()) {
      setSetting('ai_api_key', payload.apiKey.trim().slice(0, 500));
    }
    if (payload.clearKey === true) {
      setSetting('ai_api_key', '');
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error saving AI config:', error);
    return NextResponse.json({ success: false, error: 'Failed to save AI config' }, { status: 500 });
  }
}
