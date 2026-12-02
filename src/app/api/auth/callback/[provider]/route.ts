import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForTokens } from '@/lib/oauth-service';
import { saveOAuthSource } from '@/lib/db';
import { getPublicOrigin } from '@/lib/public-origin';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const origin = getPublicOrigin(request);
  try {
    const { provider } = await context.params;
    if (provider !== 'gmail' && provider !== 'outlook') {
      return NextResponse.redirect(`${origin}/?oauth_error=invalid_provider`);
    }

    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const error = searchParams.get('error');

    if (error) {
      console.error('OAuth error from provider:', error);
      return NextResponse.redirect(`${origin}/?oauth_error=${encodeURIComponent(error)}`);
    }

    if (!code) {
      return NextResponse.redirect(`${origin}/?oauth_error=missing_code`);
    }

    const tokenData = await exchangeCodeForTokens(provider, code, origin);

    saveOAuthSource({
      name: `${provider === 'gmail' ? 'Google' : 'Microsoft'} (${tokenData.email})`,
      provider: provider,
      username: tokenData.email,
      accessToken: tokenData.accessToken,
      refreshToken: tokenData.refreshToken,
      tokenExpiresAt: tokenData.expiresAt
    });

    return NextResponse.redirect(
      `${origin}/?source_added=${provider}&email=${encodeURIComponent(tokenData.email)}`
    );
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('OAuth callback failed:', errorMsg);
    return NextResponse.redirect(`${origin}/?oauth_error=${encodeURIComponent(errorMsg)}`);
  }
}
