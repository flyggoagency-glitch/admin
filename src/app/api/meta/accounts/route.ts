import { NextResponse } from 'next/server';
import { getStoredMetaState, saveStoredMetaState, clearStoredMetaState } from '@/lib/meta-store';
import { 
  fetchCampaignsWithInsights, 
  fetchAccountOverallInsights, 
  fetchDailyPerformanceTrends,
  extractWalletBalance,
  getAccountBalanceInfo
} from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = await getStoredMetaState();

    let liveAccountDetails: any = null;
    if (state.connected && state.accessToken && state.selectedAccountId) {
      try {
        const u = `https://graph.facebook.com/v21.0/${state.selectedAccountId}?fields=id,account_id,name,account_status,currency,timezone_name,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details&access_token=${state.accessToken}`;
        const metaRes = await fetch(u);
        liveAccountDetails = await metaRes.json();
        if (liveAccountDetails && !liveAccountDetails.error) {
          const updatedAccounts = (state.adAccounts || []).map(a => 
            a.id === state.selectedAccountId ? { ...a, ...liveAccountDetails } : a
          );
          await saveStoredMetaState({
            adAccounts: updatedAccounts,
          });
        }
      } catch (err: any) {
        console.warn('Could not fetch live ad account details:', err.message);
      }
    }

    const selectedAccount = state.adAccounts?.find(a => a.id === state.selectedAccountId) || null;
    const mergedAccount = liveAccountDetails && !liveAccountDetails.error ? {
      ...selectedAccount,
      ...liveAccountDetails,
    } : selectedAccount;

    const balanceInfo = getAccountBalanceInfo(mergedAccount);
    const walletBalance = balanceInfo.availableBalance;

    // Check if token has expired
    const isExpired = state.tokenExpiresAt ? Date.now() > state.tokenExpiresAt : false;
    const currentStatus = isExpired ? 'expired' : state.status;

    return NextResponse.json({
      connected: state.connected && !isExpired,
      connectedAt: state.connectedAt,
      lastSyncAt: state.lastSyncAt,
      selectedAccountId: state.selectedAccountId,
      selectedAccount: mergedAccount,
      walletBalance,
      balanceInfo,
      currency: mergedAccount?.currency || state.currency || 'INR',
      status: currentStatus,
      lastError: state.lastError,
      adAccounts: state.adAccounts || [],
      autoSyncEnabled: state.autoSyncEnabled ?? true,
      tokenExpiresAt: state.tokenExpiresAt,
      rawMetaDetails: liveAccountDetails,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch Meta accounts status' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { accountId } = body;

    if (!accountId) {
      return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
    }

    const state = await getStoredMetaState();
    if (!state.connected || !state.accessToken) {
      return NextResponse.json({ error: 'Meta account is not connected' }, { status: 400 });
    }

    const targetAccount = state.adAccounts.find(a => a.id === accountId || a.account_id === accountId);
    if (!targetAccount) {
      return NextResponse.json({ error: 'Selected ad account not found in authorized accounts' }, { status: 404 });
    }

    // Update selected account
    await saveStoredMetaState({
      selectedAccountId: targetAccount.id,
      accountName: targetAccount.name,
      currency: targetAccount.currency || 'INR',
    });

    // Sync fresh data for newly selected account
    try {
      const [campaigns, overview, trends] = await Promise.all([
        fetchCampaignsWithInsights(targetAccount.id, state.accessToken, 'maximum'),
        fetchAccountOverallInsights(targetAccount.id, state.accessToken, 'maximum'),
        fetchDailyPerformanceTrends(targetAccount.id, state.accessToken, 'last_30d'),
      ]);

      await saveStoredMetaState({
        lastSyncAt: Date.now(),
        cachedCampaigns: campaigns,
        cachedOverview: overview,
        cachedDailyTrends: trends,
      });
    } catch (syncErr: any) {
      console.warn('Sync on switch error:', syncErr.message);
    }

    return NextResponse.json({
      success: true,
      selectedAccountId: targetAccount.id,
      accountName: targetAccount.name,
      currency: targetAccount.currency,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to switch ad account' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await clearStoredMetaState();
    return NextResponse.json({ success: true, message: 'Meta Ads account disconnected successfully' });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to disconnect Meta account' },
      { status: 500 }
    );
  }
}
