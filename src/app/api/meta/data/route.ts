import { NextResponse } from 'next/server';
import { getStoredMetaState, saveStoredMetaState } from '@/lib/meta-store';
import { fetchCampaignsWithInsights, fetchAccountOverallInsights, fetchDailyPerformanceTrends } from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const datePreset = searchParams.get('date_preset') || 'maximum';

    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken) {
      return NextResponse.json({
        connected: false,
        currency: 'INR',
        lastSyncedAt: null,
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
        },
        campaigns: [],
        dailyTrends: [],
      });
    }

    // If date preset is 'maximum' or cached data exists and is fresh (< 5 minutes old)
    const isCacheFresh = state.lastSyncAt && (Date.now() - state.lastSyncAt < 5 * 60 * 1000);

    if (datePreset === 'maximum' && isCacheFresh && state.cachedOverview) {
      return NextResponse.json({
        connected: true,
        currency: state.currency || 'INR',
        lastSyncedAt: state.lastSyncAt,
        overview: state.cachedOverview,
        campaigns: state.cachedCampaigns || [],
        dailyTrends: state.cachedDailyTrends || [],
      });
    }

    // Otherwise fetch fresh data for the requested date preset
    try {
      const [campaigns, overview, trends] = await Promise.all([
        fetchCampaignsWithInsights(state.selectedAccountId!, state.accessToken, datePreset),
        fetchAccountOverallInsights(state.selectedAccountId!, state.accessToken, datePreset),
        fetchDailyPerformanceTrends(state.selectedAccountId!, state.accessToken, datePreset === 'today' ? 'last_7d' : datePreset),
      ]);

      if (datePreset === 'maximum') {
        await saveStoredMetaState({
          lastSyncAt: Date.now(),
          cachedCampaigns: campaigns,
          cachedOverview: overview,
          cachedDailyTrends: trends,
        });
      }

      return NextResponse.json({
        connected: true,
        currency: state.currency || 'INR',
        lastSyncedAt: state.lastSyncAt || Date.now(),
        overview,
        campaigns,
        dailyTrends: trends,
      });
    } catch (apiErr: any) {
      // If live call fails but we have cached data, return cached data gracefully
      if (state.cachedOverview) {
        return NextResponse.json({
          connected: true,
          currency: state.currency || 'INR',
          lastSyncedAt: state.lastSyncAt,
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
