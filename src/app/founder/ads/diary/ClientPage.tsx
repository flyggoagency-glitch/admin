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
  CalendarDays,
  Radio,
  ExternalLink,
  ChevronRight,
  RotateCcw,
  Eye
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
  const todayStr = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];

  const [data, setData] = useState<MetaDiaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateLoading, setDateLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [historyDateFilter, setHistoryDateFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadDiaryData = async (date: string = todayStr) => {
    try {
      const res = await fetchMetaDiary(date);
      setData(res);
      if (res.selectedDate?.date) {
        setSelectedDate(res.selectedDate.date);
      }
    } catch (err: any) {
      console.error('Failed to load Daily Diary:', err);
    } finally {
      setLoading(false);
      setDateLoading(false);
    }
  };

  useEffect(() => {
    loadDiaryData(todayStr);
  }, []);

  const handleSelectDate = async (newDate: string) => {
    if (!newDate || newDate === selectedDate) return;
    setSelectedDate(newDate);
    setDateLoading(true);
    setNotification(null);
    try {
      const res = await fetchMetaDiary(newDate);
      setData(res);
    } catch (err: any) {
      console.error('Failed to load diary for date:', newDate, err);
      setNotification({
        type: 'error',
        message: `Failed to load ad data for ${newDate}. Please try again.`,
      });
    } finally {
      setDateLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setNotification(null);
    try {
      await triggerMetaSync();
      await loadDiaryData(selectedDate);
      setNotification({
        type: 'success',
        message: selectedDate === todayStr 
          ? "Refreshed today's live ad performance and customer chats from Meta!"
          : `Refreshed advertising data for ${formatDateLabel(selectedDate)}!`,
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

  const isViewingToday = selectedDate === todayStr;
  const isViewingYesterday = selectedDate === yesterdayStr;

  const activeDay = data?.selectedDate || data?.today;
  const currency = data?.currency || 'INR';
  const hasActiveAds = activeDay?.hasActiveAds ?? false;
  const activeAdsCount = activeDay?.activeAdsCount ?? 0;
  const totalSpendTillNow = activeDay?.totalSpendTillNow ?? 0;
  const chatsStarted = activeDay?.chatsStarted ?? 0;
  const costPerChat = activeDay?.costPerChat ?? 0;
  const clicks = activeDay?.clicks ?? 0;
  const impressions = activeDay?.impressions ?? 0;
  const activeCampaigns = activeDay?.activeCampaigns ?? [];

  // Filter historical logs
  const filteredLogs = (data?.dailyLogs || []).filter((log) => {
    const matchesDate = historyDateFilter ? log.date === historyDateFilter : true;
    const matchesStatus = 
      statusFilter === 'all' 
        ? true 
        : statusFilter === 'active' 
        ? log.hasActiveAds 
        : !log.hasActiveAds;
    return matchesDate && matchesStatus;
  });

  function formatDateLabel(dateStr: string) {
    if (!dateStr) return '';
    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterdayStr) return 'Yesterday';

    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  function formatFullDate(dateStr: string) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const dateFormatted = isNaN(d.getTime()) 
      ? dateStr 
      : d.toLocaleDateString('en-IN', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        });
    if (dateStr === todayStr) return `${dateFormatted} (Today)`;
    if (dateStr === yesterdayStr) return `${dateFormatted} (Yesterday)`;
    return dateFormatted;
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Navigation & Status Tabs */}
      <AdTabs 
        title="Ad Daily Diary"
        description="Daily advertising log: active status for selected date, spend till now, and customer chats initiated."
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
              Connect your Meta advertising account to track live active campaigns, hourly spend pacing, and incoming WhatsApp &amp; Instagram chats.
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

      {/* DATE SELECTION CONTROL BAR */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 pr-2 text-foreground font-bold text-xs uppercase tracking-wide">
            <CalendarDays className="w-4 h-4 text-primary shrink-0" />
            <span>Select Date:</span>
          </div>

          {/* Quick Preset: Today */}
          <button
            onClick={() => handleSelectDate(todayStr)}
            disabled={dateLoading}
            className={cn(
              "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 shadow-sm",
              isViewingToday 
                ? "bg-primary text-primary-foreground ring-2 ring-primary/20" 
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border"
            )}
          >
            <span className={cn("w-2 h-2 rounded-full", isViewingToday ? "bg-white animate-pulse" : "bg-emerald-500")} />
            Today (Live)
          </button>

          {/* Quick Preset: Yesterday */}
          <button
            onClick={() => handleSelectDate(yesterdayStr)}
            disabled={dateLoading}
            className={cn(
              "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-sm",
              isViewingYesterday 
                ? "bg-primary text-primary-foreground ring-2 ring-primary/20" 
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border"
            )}
          >
            Yesterday
          </button>

          {/* Interactive Date Picker */}
          <div className="flex items-center gap-1.5 bg-background border border-border rounded-xl px-2.5 py-1 shadow-inner focus-within:ring-2 focus-within:ring-ring">
            <span className="text-[11px] text-muted-foreground font-medium">Custom:</span>
            <input
              type="date"
              max={todayStr}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) handleSelectDate(e.target.value);
              }}
              disabled={dateLoading}
              className="bg-transparent text-xs text-foreground font-mono focus:outline-none cursor-pointer"
            />
          </div>
        </div>

        {/* Viewing Status & Actions */}
        <div className="flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
          {dateLoading ? (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Loading {selectedDate}...
            </span>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground">Viewing:</span>
              <span className="text-xs font-bold text-foreground bg-secondary px-3 py-1 rounded-lg border border-border">
                {formatDateLabel(selectedDate)} ({selectedDate})
              </span>
              {!isViewingToday && (
                <button
                  onClick={() => handleSelectDate(todayStr)}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-semibold ml-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Back to Today
                </button>
              )}
            </div>
          )}

          <button
            onClick={handleRefresh}
            disabled={refreshing || dateLoading || !data?.connected}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border transition-colors disabled:opacity-50 shadow-sm shrink-0"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-primary")} />
            {refreshing ? 'Syncing...' : 'Sync Meta'}
          </button>
        </div>
      </div>

      {/* ACTIVE DATE HEADLINE SECTION */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-secondary text-foreground border border-border">
              <BookOpen className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                {isViewingToday ? "Today's Ad Diary" : `Ad Diary for ${formatDateLabel(selectedDate)}`}
                <span className="text-xs font-normal text-muted-foreground bg-secondary px-2.5 py-0.5 rounded-full border border-border">
                  {formatFullDate(selectedDate)}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">
                {isViewingToday 
                  ? "Real-time status of active ads, today's spend pacing, and customer chats initiated."
                  : `Historical ad performance log and messaging conversations for ${formatDateLabel(selectedDate)}.`}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Main KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Active Ads */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                1. {isViewingToday ? 'Active Ads Today' : `Active Ads (${formatDateLabel(selectedDate)})`}
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Flame className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-2">
              <div>
                {hasActiveAds ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                    <span className={cn("w-2 h-2 rounded-full bg-emerald-500", isViewingToday && "animate-pulse")} />
                    {isViewingToday ? 'RUNNING TODAY' : 'ADS DELIVERED'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-secondary text-muted-foreground border border-border">
                    <span className="w-2 h-2 rounded-full bg-muted-foreground" />
                    NO ACTIVE ADS
                  </span>
                )}
              </div>
              <p className="text-3xl font-black tracking-tight text-foreground">
                {activeAdsCount} {activeAdsCount === 1 ? 'Campaign' : 'Campaigns'} {isViewingToday ? 'Active' : 'Delivered'}
              </p>
            </div>

            <div className="text-xs text-muted-foreground border-t border-border pt-3 flex items-center justify-between">
              <span>Delivery Status</span>
              <span className={cn("font-medium", hasActiveAds ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                {hasActiveAds 
                  ? (isViewingToday ? `${activeAdsCount} live campaigns delivering` : `${activeAdsCount} campaigns spent on this date`) 
                  : 'No active ad delivery recorded'}
              </span>
            </div>
          </div>

          {/* Card 2: Spend Till Now / Day Spend */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                2. {isViewingToday ? 'Spend Till Now (Today)' : `Total Spend (${formatDateLabel(selectedDate)})`}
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
                {isViewingToday ? `Amount spent so far today (${currency})` : `Total amount spent on this day (${currency})`}
              </p>
            </div>

            <div className="text-xs text-muted-foreground border-t border-border pt-3 flex items-center justify-between">
              <span>Traffic Generated</span>
              <span className="font-mono text-foreground font-medium">
                {formatCompactNumber(clicks)} clicks • {formatCompactNumber(impressions)} views
              </span>
            </div>
          </div>

          {/* Card 3: Chats Started */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                3. {isViewingToday ? 'Chats Started Today' : `Chats Started (${formatDateLabel(selectedDate)})`}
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

      {/* CAMPAIGNS BREAKDOWN FOR SELECTED DATE */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary text-foreground border border-border">
              <Layers className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                {isViewingToday ? 'Active Ads Running Today' : `Ads Delivering on ${formatFullDate(selectedDate)}`}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isViewingToday 
                  ? 'Live breakdown of individual campaigns currently spending and generating customer chats today'
                  : `Breakdown of campaigns that ran, spent, or generated chats on ${formatDateLabel(selectedDate)}`}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold bg-secondary text-foreground px-3 py-1 rounded-full border border-border">
            {activeCampaigns.length} {activeCampaigns.length === 1 ? 'Campaign' : 'Campaigns'}
          </span>
        </div>

        {activeCampaigns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                <tr>
                  <th className="py-3 px-4">Campaign Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Daily Budget</th>
                  <th className="py-3 px-4">{isViewingToday ? "Today's Spend" : "Day's Spend"}</th>
                  <th className="py-3 px-4">Chats Started</th>
                  <th className="py-3 px-4">Cost / Chat</th>
                  <th className="py-3 px-4">Clicks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-muted-foreground">
                {activeCampaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3.5 px-4 font-sans font-medium text-foreground">
                      <div>
                        <span className="font-semibold">{camp.name}</span>
                        <span className="block text-[11px] font-mono text-muted-foreground">{camp.id}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <span className={cn("w-1.5 h-1.5 rounded-full bg-emerald-500", isViewingToday && "animate-pulse")} />
                        {camp.status || 'ACTIVE'}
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
            <p className="text-sm font-semibold text-foreground">
              {isViewingToday 
                ? 'No active ads are currently delivering today'
                : `No active ads delivered on ${formatDateLabel(selectedDate)}`}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {isViewingToday 
                ? 'Either all campaigns are paused in Meta Ads Manager, or no advertising budget has been allocated for today.'
                : `No spend or campaign delivery was recorded for ${selectedDate}. Select another date from the controls above.`}
            </p>
          </div>
        )}
      </div>

      {/* HISTORICAL DAILY DIARY (PAST 30 DAYS LOG) */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary text-foreground border border-border">
              <Calendar className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Daily Diary History (Past 30 Days)</h3>
              <p className="text-xs text-muted-foreground">Select any date row to inspect its active ads, spend, and chat performance above</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Filter buttons */}
            <div className="flex items-center p-1 rounded-xl bg-secondary border border-border text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={cn(
                  "px-3 py-1 rounded-lg transition-colors font-medium",
                  statusFilter === 'all' ? "bg-background text-foreground shadow-sm font-bold" : "text-muted-foreground hover:text-foreground"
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

            {/* Date Picker Selector to Filter Table */}
            <div className="flex items-center gap-1.5 bg-background border border-border rounded-xl px-2.5 py-1 text-xs">
              <span className="text-[11px] text-muted-foreground font-medium">Filter date:</span>
              <input
                type="date"
                max={todayStr}
                value={historyDateFilter}
                onChange={(e) => setHistoryDateFilter(e.target.value)}
                className="bg-transparent text-xs text-foreground font-mono focus:outline-none cursor-pointer"
              />
              {historyDateFilter && (
                <button
                  onClick={() => setHistoryDateFilter('')}
                  className="text-[11px] text-muted-foreground hover:text-foreground px-1 font-semibold"
                  title="Clear date filter"
                >
                  ✕
                </button>
              )}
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
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-muted-foreground">
                {filteredLogs.map((log) => {
                  const isRowToday = log.date === todayStr;
                  const isRowSelected = log.date === selectedDate;
                  return (
                    <tr 
                      key={log.date} 
                      className={cn(
                        "hover:bg-secondary/20 transition-colors cursor-pointer",
                        isRowSelected && "bg-primary/5 ring-1 ring-primary/30",
                        isRowToday && !isRowSelected && "bg-secondary/30"
                      )}
                      onClick={() => {
                        handleSelectDate(log.date);
                        window.scrollTo({ top: 120, behavior: 'smooth' });
                      }}
                    >
                      <td className="py-3 px-4 font-sans font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{formatDateLabel(log.date)}</span>
                          <span className="text-[11px] font-mono text-muted-foreground">({log.date})</span>
                          {isRowSelected && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-primary text-primary-foreground font-bold shadow-xs">
                              VIEWING
                            </span>
                          )}
                          {isRowToday && !isRowSelected && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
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
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectDate(log.date);
                            window.scrollTo({ top: 120, behavior: 'smooth' });
                          }}
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all",
                            isRowSelected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "bg-secondary text-foreground hover:bg-secondary/80 border border-border"
                          )}
                        >
                          <Eye className="w-3 h-3" />
                          {isRowSelected ? 'Viewing' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-muted-foreground text-xs space-y-2">
            <p>No daily logs match your filter criteria.</p>
            {historyDateFilter && (
              <button
                onClick={() => setHistoryDateFilter('')}
                className="text-xs text-primary underline font-medium"
              >
                Clear date filter
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}