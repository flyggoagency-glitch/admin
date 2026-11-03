import { NextResponse } from 'next/server';
import { getStoredMetaState, saveStoredMetaState } from '@/lib/meta-store';
import { 
  fetchCampaignsWithInsights, 
  fetchAccountOverallInsights, 
  fetchDailyPerformanceTrends,
  getAccountBalanceInfo,
  extractWalletBalance
} from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const datePreset = searchParams.get('date_preset') || 'today';
    const forceRefresh = searchParams.get('refresh') === 'true';

    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken || !state.selectedAccountId) {
      return NextResponse.json({
        connected: false,
        currency: 'INR',
        walletBalance: 0,
        balanceInfo: null,
        lastSyncedAt: null,
        selectedAccountId: null,
        selectedAccount: null,
        overview: {
          spend: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          ctr: 0,
          cpc: 0,
          cpm: 0,
          results: 0,
          cost_per_result: 0,
          chatsStarted: 0,
          cost_per_chat: 0,
        },
        campaigns: [],
        dailyTrends: [],
      });
    }

    // If date preset is 'maximum' and not forced refresh, allow fresh cache (< 2 minutes old)
    const isCacheFresh = !forceRefresh && datePreset === 'maximum' && state.lastSyncAt && (Date.now() - state.lastSyncAt < 2 * 60 * 1000);

    if (isCacheFresh && state.cachedOverview) {
      const selectedAccount = state.adAccounts?.find(a => a.id === state.selectedAccountId) || null;
      const balanceInfo = getAccountBalanceInfo(selectedAccount);

      return NextResponse.json({
        connected: true,
        currency: selectedAccount?.currency || state.currency || 'INR',
        walletBalance: balanceInfo.availableBalance,
        balanceInfo,
        lastSyncedAt: state.lastSyncAt,
        selectedAccountId: state.selectedAccountId,
        selectedAccount,
        overview: state.cachedOverview,
        campaigns: state.cachedCampaigns || [],
        dailyTrends: state.cachedDailyTrends || [],
      });
    }

    // Otherwise fetch fresh live data from Meta Marketing API
    try {
      const formattedAccountId = state.selectedAccountId.startsWith('act_') 
        ? state.selectedAccountId 
        : `act_${state.selectedAccountId}`;

      const [campaigns, overview, trends, accountRes] = await Promise.all([
        fetchCampaignsWithInsights(formattedAccountId, state.accessToken, datePreset),
        fetchAccountOverallInsights(formattedAccountId, state.accessToken, datePreset),
        fetchDailyPerformanceTrends(formattedAccountId, state.accessToken, datePreset === 'today' ? 'last_7d' : datePreset),
        fetch(`https://graph.facebook.com/v21.0/${formattedAccountId}?fields=id,account_id,name,account_status,currency,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details&access_token=${state.accessToken}`)
          .then(r => r.json())
          .catch(() => null),
      ]);

      const selectedAccountFromList = state.adAccounts?.find(a => a.id === state.selectedAccountId) || null;
      const liveAccount = (accountRes && !accountRes.error) ? {
        ...selectedAccountFromList,
        ...accountRes,
      } : selectedAccountFromList;

      const balanceInfo = getAccountBalanceInfo(liveAccount);
      const walletBalance = balanceInfo.availableBalance;

      // Update stored accounts if live details were fetched
      if (liveAccount && accountRes && !accountRes.error) {
        const updatedAccounts = (state.adAccounts || []).map(a => 
          a.id === state.selectedAccountId ? { ...a, ...liveAccount } : a
        );
        await saveStoredMetaState({
          adAccounts: updatedAccounts,
          lastSyncAt: Date.now(),
          cachedCampaigns: campaigns,
          cachedOverview: overview,
          cachedDailyTrends: trends,
        });
      }

      return NextResponse.json({
        connected: true,
        currency: liveAccount?.currency || state.currency || 'INR',
        walletBalance,
        balanceInfo,
        lastSyncedAt: Date.now(),
        selectedAccountId: state.selectedAccountId,
        selectedAccount: liveAccount,
        overview,
        campaigns,
        dailyTrends: trends,
      });
    } catch (apiErr: any) {
      console.error('Meta live fetch error:', apiErr);
      // If live call fails but we have cached data, return cached data gracefully
      if (state.cachedOverview) {
        const selectedAccount = state.adAccounts?.find(a => a.id === state.selectedAccountId) || null;
        const balanceInfo = getAccountBalanceInfo(selectedAccount);
        return NextResponse.json({
          connected: true,
          currency: selectedAccount?.currency || state.currency || 'INR',
          walletBalance: balanceInfo.availableBalance,
          balanceInfo,
          lastSyncedAt: state.lastSyncAt,
          selectedAccountId: state.selectedAccountId,
          selectedAccount,
          overview: state.cachedOverview,
          campaigns: state.cachedCampaigns || [],
          dailyTrends: state.cachedDailyTrends || [],
          warning: 'Serving cached data. Live Meta refresh failed: ' + apiErr.message,
        });
      }
      throw apiErr;
    }
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve advertising data' },
      { status: 500 }
    );
  }
}
