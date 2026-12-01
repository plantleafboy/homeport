import { NextResponse } from 'next/server';
import { getOAuthCredentials } from '@/lib/oauth-service';

export async function GET() {
  try {
    const google = getOAuthCredentials('gmail');
    const microsoft = getOAuthCredentials('outlook');

    return NextResponse.json({
      success: true,
      providers: {
        gmail: {
          name: 'Google (Gmail)',
          isConfigured: google.isConfigured,
          clientIdMasked: google.clientId ? `${google.clientId.substring(0, 8)}...` : ''
        },
        outlook: {
          name: 'Microsoft (Outlook)',
          isConfigured: microsoft.isConfigured,
          clientIdMasked: microsoft.clientId ? `${microsoft.clientId.substring(0, 8)}...` : ''
        }
      }
    });
  } catch (error) {
    console.error('Error fetching auth providers:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch auth providers' },
      { status: 500 }
    );
  }
}
