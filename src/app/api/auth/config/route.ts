import { NextRequest, NextResponse } from 'next/server';
import { setSetting } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { provider, clientId, clientSecret } = body;

    if (!provider || !clientId || !clientSecret) {
      return NextResponse.json(
        { success: false, error: 'Provider, Client ID, and Client Secret are required' },
        { status: 400 }
      );
    }

    if (provider === 'gmail') {
      setSetting('google_client_id', clientId.trim());
      setSetting('google_client_secret', clientSecret.trim());
    } else if (provider === 'outlook') {
      setSetting('microsoft_client_id', clientId.trim());
      setSetting('microsoft_client_secret', clientSecret.trim());
    } else {
      return NextResponse.json({ success: false, error: 'Unsupported provider' }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: `${provider} OAuth credentials saved successfully!` });
  } catch (error) {
    console.error('Error saving OAuth config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to save OAuth credentials' },
      { status: 500 }
    );
  }
}
