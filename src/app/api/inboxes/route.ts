import { NextRequest, NextResponse } from 'next/server';
import { getInboxSources, saveInboxSource, deleteInboxSource } from '@/lib/db';

export async function GET() {
  try {
    const sources = getInboxSources();
    return NextResponse.json({ success: true, sources });
  } catch (error) {
    console.error('Error getting inbox sources:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve inbox sources' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, provider, host, port, secure, username, password, isActive, id } = body;

    if (!name || !host || !username) {
      return NextResponse.json(
        { success: false, error: 'Name, host, and username are required' },
        { status: 400 }
      );
    }

    const savedId = saveInboxSource({
      id,
      name,
      provider: provider || 'imap',
      auth_type: 'imap',
      host,
      port: parseInt(port || '993', 10),
      secure: secure !== undefined ? Boolean(secure) : true,
      username,
      password: password || '',
      is_active: isActive !== undefined ? Boolean(isActive) : true
    });

    return NextResponse.json({ success: true, id: savedId });
  } catch (error) {
    console.error('Error saving inbox source:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to save inbox source' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'ID parameter is required' },
        { status: 400 }
      );
    }

    deleteInboxSource(id);
    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error('Error deleting inbox source:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete inbox source' },
      { status: 500 }
    );
  }
}
