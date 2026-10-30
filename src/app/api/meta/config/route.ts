import { NextResponse } from 'next/server';
import { 
  getMetaAppId, 
  getMetaAppSecret, 
  getMetaConfigId, 
  saveMetaCredentials, 
  updateEnvLocal 
} from '@/lib/meta-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const appId = getMetaAppId();
  const appSecret = getMetaAppSecret();
  const configId = getMetaConfigId();

  return NextResponse.json({
    configured: Boolean(appId && appSecret),
    appId: appId || '',
    hasSecret: Boolean(appSecret),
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

    saveMetaCredentials(appId, appSecret, configId);
    updateEnvLocal(appId, appSecret, configId);

    // Also update current process.env in memory
    process.env.META_APP_ID = appId.trim();
    if (appSecret) process.env.META_APP_SECRET = appSecret.trim();
    if (configId !== undefined) process.env.META_CONFIG_ID = configId.trim();

    return NextResponse.json({
      success: true,
      message: 'Meta Developer credentials saved successfully.',
      configured: Boolean(appId && (appSecret || getMetaAppSecret())),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to save Meta credentials.' },
      { status: 500 }
    );
  }
}
