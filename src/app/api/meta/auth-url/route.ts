import { NextResponse } from 'next/server';
import { buildMetaOAuthUrl } from '@/lib/meta';
import { getMetaAppId, getMetaConfigId } from '@/lib/meta-server';
import { getStoredMetaState } from '@/lib/meta-store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const metaState = await getStoredMetaState();
    const appId = getMetaAppId() || metaState.appId;
    const configId = getMetaConfigId() || metaState.configId;

    if (!appId) {
      return NextResponse.json(
        { 
          error: 'Meta App ID is not configured. Please set META_APP_ID in your environment variables (.env.local) or enter your Meta App ID in Ad Management Settings.',
          configured: false
        },
        { status: 400 }
      );
    }

    const host = request.headers.get('host') || 'localhost:3000';
    const proto = request.headers.get('x-forwarded-proto') || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
    const base = `${proto}://${host}`;
    
    // Valid OAuth Redirect URI registered in Meta Developer Dashboard
    const redirectUri = `${base}/api/meta/callback`;
    const oauthState = Math.random().toString(36).substring(2, 15) + Date.now().toString(36);

    const authUrl = buildMetaOAuthUrl(redirectUri, oauthState, appId, configId);

    return NextResponse.json({ url: authUrl, redirectUri });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to generate OAuth URL' },
      { status: 500 }
    );
  }
}
