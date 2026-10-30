"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  BookOpen, 
  MessageSquare, 
  IndianRupee, 
  Flame, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Layers, 
  Calendar,
  Radio,
  Search,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { AdTabs } from '@/components/ads/AdTabs';
import { 
  fetchMetaDiary, 
  triggerMetaSync, 
  MetaDiaryResponse 
} from '@/lib/meta-client';
import { formatCurrency, formatCompactNumber } from '@/lib/meta';
import { cn } from '@/lib/utils';

export default function DailyDiaryPage() {
  const [data, setData] = useState<MetaDiaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadDiaryData = async () => {
    try {
      const res = await fetchMetaDiary();
      setData(res);
    } catch (err: any) {
      console.error('Failed to load Daily Diary:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDiaryData();
  }, []);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setNotification(null);
    try {
      await triggerMetaSync();
      await loadDiaryData();
      setNotification({
        type: 'success',
        message: "Refreshed today's live ad performance and customer chats from Meta!",
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to refresh ad performance data.',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const today = data?.today;
  const currency = data?.currency || 'INR';
  const hasActiveAds = today?.hasActiveAds ?? false;
  const activeAdsCount = today?.activeAdsCount ?? 0;
  const totalSpendTillNow = today?.totalSpendTillNow ?? 0;
  const chatsStarted = today?.chatsStarted ?? 0;
  const costPerChat = today?.costPerChat ?? 0;

  // Filter historical logs
  const filteredLogs = (data?.dailyLogs || []).filter((log) => {
    const matchesSearch = log.date.includes(searchQuery);
    const matchesStatus = 
      statusFilter === 'all' 
        ? true 
        : statusFilter === 'active' 
        ? log.hasActiveAds 
        : !log.hasActiveAds;
    return matchesSearch && matchesStatus;
  });

  const formatDateLabel = (dateStr: string) => {
    if (!dateStr) return '';
    const todayStr = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    
    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterday) return 'Yesterday';

    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Navigation & Status Tabs */}
      <AdTabs 
        title="Ad Daily Diary"
        description="Daily advertising log: active status for today, spend till now, and customer chats initiated."
        connected={data?.connected} 
        currency={currency}
        accountName={data?.accountName}
        accountId={data?.accountId}
        lastSyncedAt={data?.lastSyncedAt}
        onRefresh={handleRefresh}
        isRefreshing={refreshing}
      />

      {/* Notification Toast */}
      {notification && (
        <div className={cn(
          "p-4 rounded-xl border flex items-center justify-between text-xs transition-all shadow-sm",
          notification.type === 'success' 
            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            : "bg-destructive/10 border-destructive/30 text-destructive"
        )}>
          <div className="flex items-center gap-2.5">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
            )}
            <span className="font-medium">{notification.message}</span>
          </div>
          <button 
            onClick={() => setNotification(null)}
            className="opacity-75 hover:opacity-100 px-2 py-0.5 rounded hover:bg-secondary text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Not Connected Banner */}
      {!loading && !data?.connected && (
        <div className="p-6 rounded-2xl bg-card border border-border shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Radio className="w-4 h-4 text-primary" />
              Meta Ads Account Not Connected
            </h3>
            <p className="text-xs text-muted-foreground">
              Connect your Meta advertising account to track today's live active campaigns, hourly spend pacing, and incoming WhatsApp &amp; Instagram chats.
            </p>
          </div>
          <Link
            href="/founder/ads/accounts"
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0 shadow-sm"
          >
            Connect Account
          </Link>
        </div>
      )}

      {/* TODAY'S HEADLINE SECTION (The 3 Core Questions) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-secondary text-foreground border border-border">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                Today's Ad Diary
                <span className="text-xs font-normal text-muted-foreground bg-secondary px-2.5 py-0.5 rounded-full border border-border">
                  {new Date().toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">Real-time status of active ads, today's spend pacing, and customer chats initiated.</p>
            </div>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing || !data?.connected}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border transition-colors disabled:opacity-50 shadow-sm"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-primary")} />
            {refreshing ? 'Refreshing...' : 'Refresh Today'}
          </button>
        </div>

        {/* 3 Main KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: If there are active ads for today */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                1. Active Ads Today
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Flame className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-2">
              <div>
                {hasActiveAds ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    RUNNING TODAY
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-secondary text-muted-foreground border border-border">
                    <span className="w-2 h-2 rounded-full bg-muted-foreground" />
                    NO ACTIVE ADS
                  </span>
                )}
              </div>
              <p className="text-3xl font-black tracking-tight text-foreground">
                {activeAdsCount} {activeAdsCount === 1 ? 'Campaign' : 'Campaigns'} Active
              </p>
            </div>

            <div className="text-xs text-muted-foreground border-t border-border pt-3 flex items-center justify-between">
              <span>Delivery Status</span>
              <span className={cn("font-medium", hasActiveAds ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                {hasActiveAds ? `${activeAdsCount} live campaigns delivering` : 'All campaigns paused'}
              </span>
            </div>
          </div>

          {/* Card 2: Till how much spended */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                2. Spend Till Now (Today)
              </span>
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-3xl font-black tracking-tight text-foreground font-mono">
                {formatCurrency(totalSpendTillNow, currency)}
              </p>
              <p className="text-xs text-muted-foreground">
                Amount spent so far today ({currency})
              </p>
            </div>

            <div className="text-xs text-muted-foreground border-t border-border pt-3 flex items-center justify-between">
              <span>Traffic Generated</span>
              <span className="font-mono text-foreground font-medium">
                {formatCompactNumber(today?.clicks || 0)} clicks • {formatCompactNumber(today?.impressions || 0)} views
              </span>
            </div>
          </div>

          {/* Card 3: How many chats started */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                3. Chats Started Today
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <MessageSquare className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
                  {chatsStarted}
                </p>
                <span className="text-xs text-muted-foreground font-medium">
                  Conversations
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                WhatsApp, Messenger &amp; Instagram chats
              </p>
            </div>

            <div className="text-xs text-muted-foreground border-t border-border pt-3 flex items-center justify-between">
              <span>Cost Per Chat</span>
              <span className="font-bold text-foreground font-mono">
                {chatsStarted > 0 ? formatCurrency(costPerChat, currency) : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE CAMPAIGNS BREAKDOWN FOR TODAY */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary text-foreground border border-border">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Active Ads Running Today</h3>
              <p className="text-xs text-muted-foreground">Live breakdown of individual campaigns currently spending and generating chats today</p>
            </div>
          </div>
          <span className="text-xs font-semibold bg-secondary text-foreground px-3 py-1 rounded-full border border-border">
            {today?.activeCampaigns.length || 0} Campaigns Active
          </span>
        </div>

        {today?.activeCampaigns && today.activeCampaigns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                <tr>
                  <th className="py-3 px-4">Campaign Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Daily Budget</th>
                  <th className="py-3 px-4">Today's Spend</th>
                  <th className="py-3 px-4">Chats Started</th>
                  <th className="py-3 px-4">Cost / Chat</th>
                  <th className="py-3 px-4">Clicks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-muted-foreground">
                {today.activeCampaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3.5 px-4 font-sans font-medium text-foreground">
                      <div>
                        <span className="font-semibold">{camp.name}</span>
                        <span className="block text-[11px] font-mono text-muted-foreground">{camp.id}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        ACTIVE
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-foreground font-medium">
                      {camp.dailyBudget ? formatCurrency(parseFloat(camp.dailyBudget), currency) : 'N/A'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-foreground">
                      {formatCurrency(camp.spendToday, currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/20">
                        💬 {camp.chatsStartedToday} chats
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-emerald-600 dark:text-emerald-400 font-bold">
                      {camp.chatsStartedToday > 0 ? formatCurrency(camp.costPerChatToday, currency) : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-sans text-muted-foreground">
                      {camp.clicksToday} clicks
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center bg-secondary/20 rounded-xl border border-dashed border-border space-y-2">
            <Radio className="w-8 h-8 text-muted-foreground mx-auto" />
            <p className="text-sm font-semibold text-foreground">No active ads are currently delivering today</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Either all campaigns are paused in Meta Ads Manager, or no advertising budget has been allocated for today.
            </p>
          </div>
        )}
      </div>

      {/* HISTORICAL DAILY DIARY (PAST DAYS LOG) */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary text-foreground border border-border">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Daily Diary History (Past 30 Days)</h3>
              <p className="text-xs text-muted-foreground">Log of daily active status, money spent, and customer chat volumes</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter buttons */}
            <div className="flex items-center p-1 rounded-xl bg-secondary border border-border text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={cn(
                  "px-3 py-1 rounded-lg transition-colors font-medium",
                  statusFilter === 'all' ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                All Days
              </button>
              <button
                onClick={() => setStatusFilter('active')}
                className={cn(
                  "px-3 py-1 rounded-lg transition-colors font-medium",
                  statusFilter === 'active' ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold" : "text-muted-foreground hover:text-foreground"
                )}
              >
                Active Only
              </button>
            </div>

            {/* Date Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search date (YYYY-MM-DD)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-background border border-border rounded-xl pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring font-mono w-52"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Ads Active?</th>
                  <th className="py-3 px-4">Amount Spent</th>
                  <th className="py-3 px-4">Chats Started</th>
                  <th className="py-3 px-4">Cost / Chat</th>
                  <th className="py-3 px-4">Link Clicks</th>
                  <th className="py-3 px-4">Impressions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-muted-foreground">
                {filteredLogs.map((log) => {
                  const isToday = log.date === new Date().toISOString().split('T')[0];
                  return (
                    <tr 
                      key={log.date} 
                      className={cn(
                        "hover:bg-secondary/20 transition-colors",
                        isToday && "bg-secondary/30 font-semibold"
                      )}
                    >
                      <td className="py-3 px-4 font-sans font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          <span>{formatDateLabel(log.date)}</span>
                          <span className="text-[11px] font-mono text-muted-foreground">({log.date})</span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-primary/10 text-primary font-bold">
                              LIVE
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-sans">
                        {log.hasActiveAds ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Active Ads
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-muted-foreground border border-border">
                            No Spend
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-foreground">
                        {formatCurrency(log.spend, currency)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={cn(
                          "px-2 py-0.5 rounded-lg text-xs font-bold",
                          log.chatsStarted > 0 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20" : "text-muted-foreground"
                        )}>
                          💬 {log.chatsStarted}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-bold">
                        {log.chatsStarted > 0 ? formatCurrency(log.costPerChat, currency) : '—'}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground font-sans">
                        {formatCompactNumber(log.clicks)}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground font-sans">
                        {formatCompactNumber(log.impressions)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-muted-foreground text-xs">
            No daily logs match your filter criteria.
          </div>
        )}
      </div>
    </div>
  );
}
