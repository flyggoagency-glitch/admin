import { NextResponse } from 'next/server';
import { 
  exchangeCodeForLongLivedToken, 
  fetchAccessibleAdAccounts, 
  fetchCampaignsWithInsights, 
  fetchAccountOverallInsights,
  fetchDailyPerformanceTrends 
} from '@/lib/meta';
import { getMetaAppId, getMetaAppSecret, updateEnvLocal } from '@/lib/meta-server';
import { getStoredMetaState, saveStoredMetaState } from '@/lib/meta-store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  const host = request.headers.get('host') || 'localhost:3000';
  const proto = request.headers.get('x-forwarded-proto') || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
  const base = `${proto}://${host}`;
  const redirectUri = `${base}/api/meta/callback`;

  // If user canceled or Meta returned an error
  if (error || !code) {
    const reason = encodeURIComponent(errorDescription || error || 'Authorization canceled');
    return NextResponse.redirect(`${base}/founder/ads/accounts?error=${reason}`);
  }

  try {
    const state = await getStoredMetaState();
    const appId = getMetaAppId() || state.appId || '';
    const appSecret = getMetaAppSecret() || state.appSecret || '';

    // 1. Exchange code for long-lived 60-day token
    const { accessToken, expiresIn } = await exchangeCodeForLongLivedToken(
      code, 
      redirectUri, 
      appId, 
      appSecret
    );
    const tokenExpiresAt = Date.now() + (expiresIn * 1000);

    // 2. Fetch accessible ad accounts
    const adAccounts = await fetchAccessibleAdAccounts(accessToken);

    if (adAccounts.length === 0) {
      await saveStoredMetaState({
        connected: true,
        connectedAt: Date.now(),
        accessToken,
        tokenExpiresAt,
        status: 'error',
        lastError: 'No accessible Meta Ad Accounts found for this user. Ensure your user has ad account access.',
        adAccounts: [],
      });
      return NextResponse.redirect(`${base}/founder/ads/accounts?warning=no_ad_accounts`);
    }

    // Default to the first active account, or the first account in the list
    const selectedAccount = adAccounts.find(a => a.account_status === 1) || adAccounts[0];

    // 3. Save initial integration state
    await saveStoredMetaState({
      connected: true,
      connectedAt: Date.now(),
      accessToken,
      tokenExpiresAt,
      status: 'connected',
      lastError: null,
      adAccounts,
      selectedAccountId: selectedAccount.id,
      accountName: selectedAccount.name,
      currency: selectedAccount.currency || 'INR',
    });

    updateEnvLocal(appId, appSecret, undefined, accessToken, selectedAccount.id);

    // 4. Perform initial background sync of campaigns & insights
    try {
      const [campaigns, overview, trends] = await Promise.all([
        fetchCampaignsWithInsights(selectedAccount.id, accessToken, 'maximum'),
        fetchAccountOverallInsights(selectedAccount.id, accessToken, 'maximum'),
        fetchDailyPerformanceTrends(selectedAccount.id, accessToken, 'last_30d'),
      ]);

      await saveStoredMetaState({
        lastSyncAt: Date.now(),
        cachedCampaigns: campaigns,
        cachedOverview: overview,
        cachedDailyTrends: trends,
      });
    } catch (syncErr: any) {
      console.warn('Initial sync warning:', syncErr.message);
    }

    return NextResponse.redirect(`${base}/founder/ads/accounts?status=connected`);
  } catch (err: any) {
    const errorMsg = encodeURIComponent(err.message || 'Failed to complete Meta authorization');
    return NextResponse.redirect(`${base}/founder/ads/accounts?error=${errorMsg}`);
  }
}
