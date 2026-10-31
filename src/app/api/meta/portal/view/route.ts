import { NextResponse } from 'next/server';
import { getStoredMetaState, getSharedPortalByToken } from '@/lib/meta-store';
import { 
  fetchCampaignsWithInsights, 
  fetchAccountOverallInsights, 
  fetchDailyPerformanceTrends,
  extractWalletBalance,
  parseMetaAmount,
  META_GRAPH_API_VERSION
} from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');
    const datePreset = searchParams.get('date_preset') || 'last_30d';

    if (!token) {
      return NextResponse.json(
        { error: 'Portal token is required' },
        { status: 400 }
      );
    }

    const portal = await getSharedPortalByToken(token);
    if (!portal || !portal.isActive) {
      return NextResponse.json(
        { 
          error: 'This client portal link is inactive or does not exist. Please contact your account manager at Flyggo.',
          inactive: true
        },
        { status: 404 }
      );
    }

    const state = await getStoredMetaState();
    if (!state.connected || !state.accessToken) {
      return NextResponse.json(
        { error: 'Advertising service is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }

    const accountId = portal.accountId;
    const formattedId = accountId.startsWith('act_') ? accountId : `act_${accountId}`;

    // Parallel fetch account details, overview insights, daily trends, and campaigns
    const accountUrl = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedId}?` + new URLSearchParams({
      fields: 'id,account_id,name,account_status,currency,timezone_name,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details',
      access_token: state.accessToken,
    }).toString();

    const [accountRes, overview, trends, campaigns] = await Promise.all([
      fetch(accountUrl)
        .then(r => r.json())
        .catch(() => null),
      fetchAccountOverallInsights(accountId, state.accessToken, datePreset)
        .catch(() => ({
          spend: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          ctr: 0,
          cpc: 0,
          cpm: 0,
          results: 0,
          cost_per_result: 0,
          chatsStarted: 0
        })),
      fetchDailyPerformanceTrends(accountId, state.accessToken, datePreset === 'today' ? 'last_7d' : datePreset)
        .catch(() => []),
      fetchCampaignsWithInsights(accountId, state.accessToken, datePreset)
        .catch(() => []),
    ]);

    const fallbackAccount = (state.adAccounts || []).find(
      a => a.id === formattedId || a.account_id === formattedId.replace('act_', '')
    );

    const accountData = (accountRes && !accountRes.error) ? accountRes : fallbackAccount;

    const walletBalance = accountData ? extractWalletBalance(accountData) : 0;
    const lifetimeSpend = accountData?.amount_spent ? parseMetaAmount(accountData.amount_spent) : overview.spend;
    const spendCap = accountData?.spend_cap ? parseMetaAmount(accountData.spend_cap) : null;
    const accountStatus = accountData?.account_status === 1 ? 'ACTIVE' : 'INACTIVE';
    const timezone = accountData?.timezone_name || 'Asia/Kolkata';
    const currency = accountData?.currency || portal.currency || 'INR';
    const accountName = accountData?.name || portal.accountName;

    return NextResponse.json({
      success: true,
      portal: {
        token: portal.token,
        accountName: portal.customClientTitle || accountName,
        accountId: portal.accountId,
        currency,
        createdAt: portal.createdAt,
        updatedAt: portal.updatedAt,
      },
      account: {
        name: accountName,
        accountId: formattedId.replace('act_', ''),
        currency,
        timezone,
        status: accountStatus,
        walletBalance,
        lifetimeSpend,
        spendCap,
        isPrepay: accountData?.is_prepay_account ?? true,
      },
      overview,
      dailyTrends: trends,
      campaigns,
      datePreset,
      lastSyncedAt: Date.now(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve client portal statistics' },
      { status: 500 }
    );
  }
}
