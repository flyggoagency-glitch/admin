import { NextResponse } from 'next/server';
import { 
  getMetaAppId, 
  getMetaAppSecret, 
  getMetaConfigId, 
  saveMetaCredentials, 
  updateEnvLocal 
} from '@/lib/meta-server';
import { getStoredMetaState, saveStoredMetaState } from '@/lib/meta-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await getStoredMetaState();
  const appId = getMetaAppId() || state.appId || '';
  const appSecret = getMetaAppSecret() || state.appSecret || '';
  const configId = getMetaConfigId() || state.configId || '';

  return NextResponse.json({
    configured: Boolean(appId && (appSecret || state.appSecret)),
    appId: appId || '',
    hasSecret: Boolean(appSecret || state.appSecret),
    configId: configId || '',
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { appId, appSecret, configId } = body;

    if (!appId || typeof appId !== 'string' || !appId.trim()) {
      return NextResponse.json({ error: 'Meta App ID is required.' }, { status: 400 });
    }

    const trimmedAppId = appId.trim();
    const trimmedSecret = typeof appSecret === 'string' && appSecret.trim() ? appSecret.trim() : undefined;
    const trimmedConfigId = typeof configId === 'string' && configId.trim() ? configId.trim() : undefined;

    // Persist in Firestore so it works seamlessly across Edge/Cloudflare/Serverless
    await saveStoredMetaState({
      appId: trimmedAppId,
      ...(trimmedSecret ? { appSecret: trimmedSecret } : {}),
      ...(trimmedConfigId !== undefined ? { configId: trimmedConfigId } : {}),
    });

    // Try saving to local file (safely ignored in read-only / unenv runtimes)
    try {
      saveMetaCredentials(trimmedAppId, trimmedSecret, trimmedConfigId);
      updateEnvLocal(trimmedAppId, trimmedSecret, trimmedConfigId);
    } catch {
      // Ignore filesystem errors in unenv / edge
    }

    // Also update current process.env in memory
    process.env.META_APP_ID = trimmedAppId;
    if (trimmedSecret) process.env.META_APP_SECRET = trimmedSecret;
    if (trimmedConfigId !== undefined) process.env.META_CONFIG_ID = trimmedConfigId;

    return NextResponse.json({
      success: true,
      message: 'Meta Developer credentials saved successfully.',
      configured: Boolean(trimmedAppId && (trimmedSecret || getMetaAppSecret())),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to save Meta credentials.' },
      { status: 500 }
    );
  }
}
