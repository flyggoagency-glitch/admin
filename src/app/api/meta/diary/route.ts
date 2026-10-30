import { NextResponse } from 'next/server';
import { getStoredMetaState } from '@/lib/meta-store';
import { 
  fetchCampaignsWithInsights, 
  fetchAccountOverallInsights, 
  fetchDailyPerformanceTrends,
  MetaCampaign 
} from '@/lib/meta';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken || !state.selectedAccountId) {
      return NextResponse.json({
        connected: false,
        currency: 'INR',
        today: {
          date: new Date().toISOString().split('T')[0],
          hasActiveAds: false,
          activeAdsCount: 0,
          totalSpendTillNow: 0,
          chatsStarted: 0,
          impressions: 0,
          clicks: 0,
          ctr: 0,
          costPerChat: 0,
          activeCampaigns: [],
        },
        dailyLogs: [],
      });
    }

    const accountId = state.selectedAccountId;
    const accessToken = state.accessToken;
    const currency = state.currency || 'INR';

    // Fetch today's insights and last 30 days trends in parallel
    const [todayCampaigns, todayOverview, pastTrends] = await Promise.all([
      fetchCampaignsWithInsights(accountId, accessToken, 'today').catch(() => [] as MetaCampaign[]),
      fetchAccountOverallInsights(accountId, accessToken, 'today').catch(() => null),
      fetchDailyPerformanceTrends(accountId, accessToken, 'last_30d').catch(() => []),
    ]);

    // Determine active campaigns for today
    const activeCampaigns = todayCampaigns.filter(
      (c) => c.status === 'ACTIVE' || c.effective_status === 'ACTIVE'
    );
    const hasActiveAds = activeCampaigns.length > 0;

    // Today spend and chats from account-level or sum of campaigns
    const totalSpendTillNow = todayOverview?.spend ?? todayCampaigns.reduce((sum, c) => sum + (c.insights?.spend || 0), 0);
    const chatsStarted = todayOverview?.chatsStarted ?? todayCampaigns.reduce((sum, c) => sum + (c.insights?.chatsStarted || 0), 0);
    const impressions = todayOverview?.impressions ?? todayCampaigns.reduce((sum, c) => sum + (c.insights?.impressions || 0), 0);
    const clicks = todayOverview?.clicks ?? todayCampaigns.reduce((sum, c) => sum + (c.insights?.clicks || 0), 0);
    const ctr = todayOverview?.ctr ?? (impressions > 0 ? (clicks / impressions) * 100 : 0);
    const costPerChat = chatsStarted > 0 ? parseFloat((totalSpendTillNow / chatsStarted).toFixed(2)) : 0;

    const todayDate = new Date().toISOString().split('T')[0];

    const detailedActiveCampaigns = activeCampaigns.map((camp) => {
      const campSpend = camp.insights?.spend || 0;
      const campChats = camp.insights?.chatsStarted || 0;
      return {
        id: camp.id,
        name: camp.name,
        status: camp.effective_status || camp.status,
        objective: camp.objective,
        dailyBudget: camp.daily_budget ? (parseInt(camp.daily_budget, 10) / 100).toString() : undefined,
        spendToday: campSpend,
        chatsStartedToday: campChats,
        costPerChatToday: campChats > 0 ? parseFloat((campSpend / campChats).toFixed(2)) : 0,
        clicksToday: camp.insights?.clicks || 0,
        impressionsToday: camp.insights?.impressions || 0,
      };
    });

    // Build historical daily diary entries (sorted newest first)
    const dailyLogs = (pastTrends || []).map((t) => {
      const daySpend = t.spend || 0;
      const dayChats = t.chatsStarted || 0;
      return {
        date: t.date,
        hasActiveAds: daySpend > 0 || (t.impressions || 0) > 0,
        spend: daySpend,
        chatsStarted: dayChats,
        costPerChat: dayChats > 0 ? parseFloat((daySpend / dayChats).toFixed(2)) : 0,
        clicks: t.clicks || 0,
        impressions: t.impressions || 0,
      };
    }).reverse();

    // Ensure today is at the top of daily logs if not already present
    const todayIndex = dailyLogs.findIndex((d) => d.date === todayDate);
    const todayLogEntry = {
      date: todayDate,
      hasActiveAds,
      spend: totalSpendTillNow,
      chatsStarted,
      costPerChat,
      clicks,
      impressions,
    };

    if (todayIndex >= 0) {
      dailyLogs[todayIndex] = todayLogEntry;
    } else {
      dailyLogs.unshift(todayLogEntry);
    }

    return NextResponse.json({
      connected: true,
      currency,
      accountName: state.accountName,
      accountId: state.selectedAccountId,
      lastSyncedAt: state.lastSyncAt,
      today: {
        date: todayDate,
        hasActiveAds,
        activeAdsCount: activeCampaigns.length,
        totalSpendTillNow,
        chatsStarted,
        impressions,
        clicks,
        ctr,
        costPerChat,
        activeCampaigns: detailedActiveCampaigns,
      },
      dailyLogs,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch Daily Diary data' },
      { status: 500 }
    );
  }
}
