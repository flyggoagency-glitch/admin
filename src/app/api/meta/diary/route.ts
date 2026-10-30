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
    const { searchParams } = new URL(request.url);
    let requestedDate = searchParams.get('date') || 'today';
    const todayDateStr = new Date().toISOString().split('T')[0];
    const yesterdayDateStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    if (requestedDate === 'yesterday') {
      requestedDate = yesterdayDateStr;
    }

    const isToday = requestedDate === 'today' || requestedDate === todayDateStr;
    const targetDateStr = isToday ? todayDateStr : requestedDate;
    const queryDate = isToday ? 'today' : targetDateStr;

    const state = await getStoredMetaState();

    if (!state.connected || !state.accessToken || !state.selectedAccountId) {
      const emptyDay = {
        date: targetDateStr,
        isToday,
        hasActiveAds: false,
        activeAdsCount: 0,
        totalSpendTillNow: 0,
        chatsStarted: 0,
        impressions: 0,
        clicks: 0,
        ctr: 0,
        costPerChat: 0,
        activeCampaigns: [],
      };
      return NextResponse.json({
        connected: false,
        currency: 'INR',
        selectedDate: emptyDay,
        today: emptyDay,
        dailyLogs: [],
      });
    }

    const accountId = state.selectedAccountId;
    const accessToken = state.accessToken;
    const currency = state.currency || 'INR';

    // Fetch requested date insights and last 30 days trends in parallel
    const [dateCampaigns, dateOverview, pastTrends] = await Promise.all([
      fetchCampaignsWithInsights(accountId, accessToken, queryDate).catch(() => [] as MetaCampaign[]),
      fetchAccountOverallInsights(accountId, accessToken, queryDate).catch(() => null),
      fetchDailyPerformanceTrends(accountId, accessToken, 'last_30d').catch(() => []),
    ]);

    // Active or spending campaigns for the selected date
    const activeCampaigns = dateCampaigns.filter((c) => {
      const campSpend = c.insights?.spend || 0;
      const campClicks = c.insights?.clicks || 0;
      const campImpressions = c.insights?.impressions || 0;
      if (isToday) {
        return c.status === 'ACTIVE' || c.effective_status === 'ACTIVE' || campSpend > 0;
      }
      return campSpend > 0 || campClicks > 0 || campImpressions > 0;
    });
    const hasActiveAds = activeCampaigns.length > 0;

    // Selected date spend, chats, and engagement metrics
    const totalSpendTillNow = dateOverview?.spend ?? dateCampaigns.reduce((sum, c) => sum + (c.insights?.spend || 0), 0);
    const chatsStarted = dateOverview?.chatsStarted ?? dateCampaigns.reduce((sum, c) => sum + (c.insights?.chatsStarted || 0), 0);
    const impressions = dateOverview?.impressions ?? dateCampaigns.reduce((sum, c) => sum + (c.insights?.impressions || 0), 0);
    const clicks = dateOverview?.clicks ?? dateCampaigns.reduce((sum, c) => sum + (c.insights?.clicks || 0), 0);
    const ctr = dateOverview?.ctr ?? (impressions > 0 ? (clicks / impressions) * 100 : 0);
    const costPerChat = chatsStarted > 0 ? parseFloat((totalSpendTillNow / chatsStarted).toFixed(2)) : 0;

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

    // If viewing today, ensure today's live entry is updated in the list
    if (isToday) {
      const todayIndex = dailyLogs.findIndex((d) => d.date === todayDateStr);
      const todayLogEntry = {
        date: todayDateStr,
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
    }

    const dayMetrics = {
      date: targetDateStr,
      isToday,
      hasActiveAds,
      activeAdsCount: activeCampaigns.length,
      totalSpendTillNow,
      chatsStarted,
      impressions,
      clicks,
      ctr,
      costPerChat,
      activeCampaigns: detailedActiveCampaigns,
    };

    const selectedAccount = state.adAccounts?.find(a => a.id === state.selectedAccountId);
    const walletBalance = selectedAccount?.balance ? parseFloat(selectedAccount.balance) / 100 : 0;

    return NextResponse.json({
      connected: true,
      currency,
      accountName: state.accountName,
      accountId: state.selectedAccountId,
      lastSyncedAt: state.lastSyncAt,
      walletBalance,
      selectedDate: dayMetrics,
      today: dayMetrics,
      dailyLogs,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch Daily Diary data' },
      { status: 500 }
    );
  }
}
