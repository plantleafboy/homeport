import { NextRequest, NextResponse } from 'next/server';
import { getAuthorizationUrl } from '@/lib/oauth-service';
import { getPublicOrigin } from '@/lib/public-origin';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider } = await context.params;
    if (provider !== 'gmail' && provider !== 'outlook') {
      return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 });
    }

    const origin = getPublicOrigin(request);
    const authUrl = getAuthorizationUrl(provider, origin);

    if (!authUrl) {
      return NextResponse.redirect(`${origin}/?oauth_error=not_configured&provider=${provider}`);
    }

    return NextResponse.redirect(authUrl);
  } catch (error) {
    console.error('Error starting OAuth login:', error);
    return NextResponse.json({ error: 'Failed to initiate login' }, { status: 500 });
  }
}
