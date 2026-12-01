import { NextRequest, NextResponse } from 'next/server';
import { saveOAuthSource, insertNewsletter } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const provider = body.provider === 'outlook' ? 'outlook' : 'gmail';
    const email = body.email || (provider === 'gmail' ? 'demo.reader@gmail.com' : 'demo.reader@outlook.com');

    const sourceId = saveOAuthSource({
      name: `${provider === 'gmail' ? 'Google' : 'Microsoft'} (${email})`,
      provider: provider,
      username: email,
      accessToken: 'demo_oauth_token_' + Date.now(),
      refreshToken: 'demo_refresh_token_' + Date.now(),
      tokenExpiresAt: new Date(Date.now() + 3600 * 1000).toISOString()
    });

    // Add a demonstration newsletter tied to this new OAuth source
    const now = new Date();
    const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();

    insertNewsletter({
      id: `nl_oauth_${Date.now()}`,
      inbox_source_id: sourceId,
      category_id: provider === 'gmail' ? 'cat_tech' : 'cat_finance',
      sender_name: provider === 'gmail' ? 'Google Tech Dispatch' : 'Executive Outlook Brief',
      sender_email: provider === 'gmail' ? 'dispatch@google-news.com' : 'brief@microsoft-news.com',
      subject: provider === 'gmail' 
        ? 'Connected via Google OAuth: Exploring Autonomous Agent Swarms' 
        : 'Connected via Microsoft OAuth: Enterprise AI Integration in 2026',
      snippet: 'This subscription was successfully pulled via authenticated OAuth source into Homeport.',
      received_at: now.toISOString(),
      raw_html: `
        <div style="font-family: -apple-system, sans-serif; padding: 24px; color: #1e293b;">
          <h2>Authenticated Mail Stream</h2>
          <p>This newsletter stream was synced via your verified OAuth connection (${email}).</p>
          <p>Homeport isolates original email styles while enabling dynamic AI typography in reader mode.</p>
        </div>
      `,
      clean_html: `
        <h3>Authenticated Mail Stream</h3>
        <p>This newsletter stream was successfully synchronized via your verified OAuth account (${email}).</p>
        <p>Homeport isolates sender email styles while enabling dynamic AI typography in reader mode.</p>
      `,
      reading_time_mins: 2,
      is_archived: false,
      archived_at: null,
      expires_at: oneYearLater
    });

    return NextResponse.json({
      success: true,
      sourceId,
      message: `Successfully connected ${provider.toUpperCase()} OAuth source!`
    });
  } catch (error) {
    console.error('Error connecting demo OAuth:', error);
    return NextResponse.json({ success: false, error: 'Failed to connect account' }, { status: 500 });
  }
}
