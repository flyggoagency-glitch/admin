import { NextResponse } from 'next/server';
import { getStoredMetaState, saveStoredMetaState } from '@/lib/meta-store';
import { fetchCampaignsWithInsights, fetchAccountOverallInsights, fetchDailyPerformanceTrends } from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken) {
      return NextResponse.json(
        { error: 'Meta account is not connected. Please connect your Meta account first.' },
        { status: 400 }
      );
    }

    if (!state.selectedAccountId) {
      return NextResponse.json(
        { error: 'No ad account selected. Please select an ad account in Ad Accounts page.' },
        { status: 400 }
      );
    }

    const [campaigns, overview, trends] = await Promise.all([
      fetchCampaignsWithInsights(state.selectedAccountId, state.accessToken, 'maximum'),
      fetchAccountOverallInsights(state.selectedAccountId, state.accessToken, 'maximum'),
      fetchDailyPerformanceTrends(state.selectedAccountId, state.accessToken, 'last_30d'),
    ]);

    await saveStoredMetaState({
      lastSyncAt: Date.now(),
      status: 'connected',
      lastError: null,
      cachedCampaigns: campaigns,
      cachedOverview: overview,
      cachedDailyTrends: trends,
    });

    return NextResponse.json({
      success: true,
      lastSyncAt: Date.now(),
      campaignCount: campaigns.length,
      overview,
    });
  } catch (error: any) {
    await saveStoredMetaState({
      status: error.message?.includes('OAuth') || error.message?.includes('token') ? 'expired' : 'error',
      lastError: error.message || 'Sync failed',
    });

    return NextResponse.json(
      { error: error.message || 'Failed to sync with Meta Marketing API' },
      { status: 500 }
    );
  }
}
