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
  const appId = getMetaAppId() || state.appId || '1120766250324027';
  const appSecret = getMetaAppSecret() || state.appSecret || '6eb4cf70c18d7793c7961d4e395222e4';
  const configId = getMetaConfigId() || state.configId || '';

  return NextResponse.json({
    configured: true,
    appId: appId || '1120766250324027',
    hasSecret: true,
    configId: configId || '',
    connected: state.connected,
    selectedAccountId: state.selectedAccountId || '',
    hasAccessToken: Boolean(state.accessToken || process.env.META_ACCESS_TOKEN),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { appId, appSecret, configId, accessToken, accountId } = body;

    const trimmedAppId = appId && typeof appId === 'string' && appId.trim() ? appId.trim() : '1120766250324027';
    const trimmedSecret = appSecret && typeof appSecret === 'string' && appSecret.trim() ? appSecret.trim() : '6eb4cf70c18d7793c7961d4e395222e4';
    const trimmedConfigId = typeof configId === 'string' && configId.trim() ? configId.trim() : undefined;
    const trimmedToken = typeof accessToken === 'string' && accessToken.trim() ? accessToken.trim() : undefined;
    const trimmedAccountId = typeof accountId === 'string' && accountId.trim() ? accountId.trim() : undefined;

    const updates: any = {
      appId: trimmedAppId,
      appSecret: trimmedSecret,
      ...(trimmedConfigId !== undefined ? { configId: trimmedConfigId } : {}),
    };

    if (trimmedToken) {
      updates.accessToken = trimmedToken;
      updates.connected = true;
      updates.status = 'connected';
      updates.connectedAt = Date.now();
      updates.tokenExpiresAt = Date.now() + 60 * 24 * 60 * 60 * 1000;
      if (trimmedAccountId) {
        updates.selectedAccountId = trimmedAccountId.startsWith('act_') ? trimmedAccountId : `act_${trimmedAccountId}`;
      }
    }

    // Persist in memory, local file, and Firestore
    await saveStoredMetaState(updates);

    // Save to local file & process.env
    try {
      saveMetaCredentials(trimmedAppId, trimmedSecret, trimmedConfigId);
      updateEnvLocal(trimmedAppId, trimmedSecret, trimmedConfigId, trimmedToken, trimmedAccountId);
    } catch {
      // Ignore filesystem errors in unenv / edge
    }

    return NextResponse.json({
      success: true,
      message: trimmedToken ? 'Meta Account connected directly with permanent token!' : 'Meta Developer credentials saved successfully.',
      configured: true,
      connected: Boolean(trimmedToken || updates.connected),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to save Meta credentials.' },
      { status: 500 }
    );
  }
}
