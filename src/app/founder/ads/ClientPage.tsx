"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  TrendingUp, 
  Eye, 
  Users, 
  MousePointerClick, 
  Percent, 
  DollarSign, 
  Layers, 
  Building2, 
  RefreshCw, 
  AlertCircle, 
  ArrowUpRight, 
  CheckCircle2, 
  Clock, 
  Target, 
  Sparkles,
  Wallet,
  Receipt,
  CreditCard,
  Plus
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid 
} from 'recharts';
import { AdTabs } from '@/components/ads/AdTabs';
import { AddFundsModal } from '@/components/ads/AddFundsModal';
import { fetchMetaStatus, fetchMetaData, triggerMetaSync, MetaStatusResponse, MetaDataResponse } from '@/lib/meta-client';
import { formatCurrency, formatCompactNumber, parseMetaAmount, extractWalletBalance } from '@/lib/meta';
import { cn } from '@/lib/utils';

export default function AdsOverviewPage() {
  const [status, setStatus] = useState<MetaStatusResponse | null>(null);
  const [data, setData] = useState<MetaDataResponse | null>(null);
  const [datePreset, setDatePreset] = useState<string>('last_30d');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddFundsOpen, setIsAddFundsOpen] = useState<boolean>(false);

  const loadData = async (preset = datePreset) => {
    try {
      setError(null);
      const [statusRes, dataRes] = await Promise.all([
        fetchMetaStatus(),
        fetchMetaData(preset),
      ]);
      setStatus(statusRes);
      setData(dataRes);
    } catch (err: any) {
      setError(err.message || 'Failed to load advertising data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [datePreset]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await triggerMetaSync();
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to sync with Meta');
      setRefreshing(false);
    }
  };

  const currency = status?.currency || data?.currency || 'INR';
  const connected = status?.connected ?? false;
  const overview = data?.overview;
  const walletBalance = status?.walletBalance ?? extractWalletBalance(status?.selectedAccount);
  const lifetimeAmountSpent = status?.selectedAccount?.amount_spent ? parseMetaAmount(status.selectedAccount.amount_spent) : (overview?.spend || 0);
  const spendCap = status?.selectedAccount?.spend_cap ? parseMetaAmount(status.selectedAccount.spend_cap) : null;

  // Compute status summary breakdown
  const campaigns = data?.campaigns || [];
  const activeCampaigns = campaigns.filter(c => c.status === 'ACTIVE' || c.effective_status === 'ACTIVE');
  const pausedCampaigns = campaigns.filter(c => c.status === 'PAUSED' || c.effective_status?.includes('PAUSED'));
  const inReviewCampaigns = campaigns.filter(c => c.effective_status?.includes('IN_PROCESS') || c.effective_status?.includes('PENDING'));
  const withIssuesCampaigns = campaigns.filter(c => c.effective_status?.includes('WITH_ISSUES') || c.effective_status?.includes('DISAPPROVED'));

  // Top performing campaigns sorted by results or spend
  const topCampaigns = [...campaigns]
    .sort((a, b) => ((b.insights?.spend || 0) - (a.insights?.spend || 0)))
    .slice(0, 5);

  const datePresets = [
    { label: 'Today', value: 'today' },
    { label: 'Last 7 Days', value: 'last_7d' },
    { label: 'Last 30 Days', value: 'last_30d' },
    { label: 'This Month', value: 'this_month' },
    { label: 'Maximum', value: 'maximum' },
  ];

  return (
    <div className="space-y-8 pb-12">
      <AdTabs
        title="Ad Management — Overview"
        description="Monitor real-time Meta Ads performance across Facebook and Instagram."
        connected={connected}
        accountName={status?.selectedAccount?.name}
        accountId={status?.selectedAccount?.account_id}
        currency={currency}
        walletBalance={walletBalance}
        lastSyncedAt={data?.lastSyncedAt || status?.lastSyncAt}
        onRefresh={handleRefresh}
        isRefreshing={refreshing}
      />

      {error && (
        <div className="bg-destructive/10 border border-destructive/20 text-destructive text-sm p-4 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => loadData()} className="text-xs font-semibold underline hover:no-underline">
            Try Again
          </button>
        </div>
      )}

      {/* When Meta is Not Connected: Prominent Connect Banner */}
      {!loading && !connected && (
        <div className="bg-gradient-to-br from-card to-secondary/40 border border-border rounded-2xl p-8 text-center max-w-3xl mx-auto shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center mb-4">
            <Layers className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground mb-2">
            Connect Your Meta Advertising Account
          </h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto mb-6">
            Authorize your Meta Developer App (<strong>flyggo hq</strong>) with <code className="bg-secondary px-1.5 py-0.5 rounded text-foreground font-mono text-xs">ads_read</code> permission to view live campaigns, spend, ROI, CTR, and conversions directly inside Flyggo.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/founder/ads/accounts"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm"
            >
              <Building2 className="w-4 h-4" />
              Configure & Connect Account
            </Link>
            <Link
              href="/founder/ads/settings"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-all"
            >
              Setup Guide
            </Link>
          </div>
        </div>
      )}

      {/* Date Filter & Account Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Date Range:</span>
          <div className="inline-flex rounded-lg border border-border p-1 bg-secondary/50">
            {datePresets.map(preset => (
              <button
                key={preset.value}
                onClick={() => setDatePreset(preset.value)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded-md transition-all",
                  datePreset === preset.value
                    ? "bg-background text-foreground shadow-sm font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {connected && status?.selectedAccount && (
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <span>Viewing account:</span>
            <span className="font-semibold text-foreground bg-secondary px-2 py-0.5 rounded">
              {status.selectedAccount.name} ({status.selectedAccount.account_id})
            </span>
          </div>
        )}
      </div>

      {/* Meta Ad Wallet & Available Funds Banner */}
      {connected && status?.selectedAccount && (
        <div className="bg-gradient-to-r from-emerald-500/10 via-card to-secondary/30 border border-emerald-500/30 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30 shadow-sm">
              <Wallet className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Total Amount Available in Wallet
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  PREPAID AD BALANCE
                </span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-4xl font-black tracking-tight text-foreground font-mono">
                  {formatCurrency(walletBalance, currency)}
                </span>
                <span className="text-xs text-muted-foreground font-medium">
                  available for ads delivery
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-border">
            <div className="text-xs space-y-1 sm:text-right">
              <div className="text-muted-foreground">
                Account: <span className="text-foreground font-bold">{status.selectedAccount.name}</span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Lifetime Spend: <span className="font-mono font-semibold text-foreground">{formatCurrency(lifetimeAmountSpent, currency)}</span>
              </div>
              {spendCap !== null && spendCap > 0 && (
                <div className="text-[11px] text-muted-foreground">
                  Spend Cap: <span className="font-mono font-semibold text-foreground">{formatCurrency(spendCap, currency)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setIsAddFundsOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Funds (UPI)</span>
              </button>
              <a
                href={`https://business.facebook.com/billing_hub/payment_settings?act=${status.selectedAccount.account_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-all shadow-xs shrink-0"
              >
                <span>Meta Billing</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {/* Available Wallet Balance Card */}
        <div className="bg-card border border-emerald-500/30 rounded-xl p-5 shadow-sm bg-gradient-to-br from-card to-emerald-500/5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 font-semibold">Available in Wallet</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight text-foreground font-mono">
              {loading ? '...' : formatCurrency(walletBalance, currency)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Official prepaid balance in wallet
            </p>
          </div>
          <button
            onClick={() => setIsAddFundsOpen(true)}
            className="mt-3 w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30 transition-all cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Funds</span>
          </button>
        </div>
        {/* 1. Total Spend */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">Total Ad Spend</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">
              {currency === 'INR' ? '₹' : '$'}
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : formatCurrency(overview?.spend || 0, currency)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Amount spent in selected window
          </p>
        </div>

        {/* 2. Total Impressions */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">Total Impressions</span>
            <Eye className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : (overview?.impressions || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Times your ads were viewed
          </p>
        </div>

        {/* 3. Reach */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">Reach</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : (overview?.reach || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Unique people who saw your ads
          </p>
        </div>

        {/* 4. Link Clicks */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">Link Clicks</span>
            <MousePointerClick className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : (overview?.clicks || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Direct clicks to landing pages
          </p>
        </div>

        {/* 5. CTR */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">CTR (Click-Through)</span>
            <Percent className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : `${(overview?.ctr || 0).toFixed(2)}%`}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Percentage of impressions clicked
          </p>
        </div>

        {/* 6. CPC */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">CPC (Avg. Cost / Click)</span>
            <DollarSign className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : formatCurrency(overview?.cpc || 0, currency)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Average cost per link click
          </p>
        </div>

        {/* 7. CPM */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">CPM (Cost / 1k Views)</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {loading ? '...' : formatCurrency(overview?.cpm || 0, currency)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Cost per 1,000 impressions
          </p>
        </div>

        {/* 8. Leads / Conversions */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium">Results / Leads</span>
            <Target className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground flex items-baseline gap-2">
            <span>{loading ? '...' : (overview?.results || 0).toLocaleString()}</span>
            {overview && overview.results > 0 && overview.cost_per_result > 0 && (
              <span className="text-xs font-normal text-muted-foreground">
                ({formatCurrency(overview.cost_per_result, currency)} / ea)
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Total primary actions & conversions
          </p>
        </div>
      </div>

      {/* Middle Row: Trend Chart & Campaign Status Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Chart (2 columns) */}
        <div className="bg-card border border-border rounded-2xl p-6 lg:col-span-2 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Performance Trends (Spend vs. Clicks)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Daily advertising spend and traffic generation
              </p>
            </div>
          </div>

          <div className="h-72 w-full pt-4">
            {loading ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Loading performance trends...
              </div>
            ) : (!data?.dailyTrends || data.dailyTrends.length === 0) ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                <TrendingUp className="w-8 h-8 opacity-20 mb-2" />
                <p className="text-sm">No daily trend data available for this range.</p>
                <p className="text-xs mt-1">Run active campaigns to see time-series graphs.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="clicksGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                  <XAxis 
                    dataKey="date" 
                    stroke="var(--muted-foreground)" 
                    fontSize={11} 
                    tickFormatter={(val) => {
                      try {
                        const parts = val.split('-');
                        return `${parts[2]}/${parts[1]}`;
                      } catch {
                        return val;
                      }
                    }}
                  />
                  <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'var(--card)', 
                      borderColor: 'var(--border)', 
                      borderRadius: '8px', 
                      fontSize: '12px' 
                    }}
                    formatter={(value: any, name: any) => {
                      if (name === 'Spend') return [formatCurrency(Number(value) || 0, currency), 'Spend'];
                      return [value, name];
                    }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="spend" 
                    name="Spend" 
                    stroke="var(--primary)" 
                    strokeWidth={2} 
                    fillOpacity={1} 
                    fill="url(#spendGradient)" 
                  />
                  <Area 
                    type="monotone" 
                    dataKey="clicks" 
                    name="Clicks" 
                    stroke="#10b981" 
                    strokeWidth={2} 
                    fillOpacity={1} 
                    fill="url(#clicksGradient)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Campaign Status Breakdown (1 column) */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2 mb-1">
              <Layers className="w-4 h-4 text-primary" />
              Campaign Status Summary
            </h2>
            <p className="text-xs text-muted-foreground mb-6">
              Distribution of campaigns by Meta delivery status
            </p>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-sm font-medium text-foreground">Active</span>
                </div>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {activeCampaigns.length}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/50 border border-border">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">Paused</span>
                </div>
                <span className="text-sm font-bold text-foreground">
                  {pausedCampaigns.length}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  <span className="text-sm font-medium text-foreground">In Review</span>
                </div>
                <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                  {inReviewCampaigns.length}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-destructive/10 border border-destructive/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-destructive" />
                  <span className="text-sm font-medium text-foreground">Needs Attention</span>
                </div>
                <span className="text-sm font-bold text-destructive">
                  {withIssuesCampaigns.length}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-border mt-6 flex justify-between items-center text-xs text-muted-foreground">
            <span>Total campaigns:</span>
            <span className="font-semibold text-foreground">{campaigns.length}</span>
          </div>
        </div>
      </div>

      {/* Bottom Section: Top-Performing Campaigns */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              Top Campaigns by Spend & Activity
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Highest-spend campaigns with their live conversion metrics
            </p>
          </div>
          <Link
            href="/founder/ads/campaigns"
            className="text-xs font-semibold text-primary hover:underline"
          >
            View All Campaigns →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/40 text-muted-foreground text-xs font-semibold uppercase tracking-wider border-b border-border">
              <tr>
                <th className="py-3 px-4">Campaign Name</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Objective</th>
                <th className="py-3 px-4 text-right">Spend</th>
                <th className="py-3 px-4 text-right">Impressions</th>
                <th className="py-3 px-4 text-right">Clicks</th>
                <th className="py-3 px-4 text-right">CTR</th>
                <th className="py-3 px-4 text-right">Results</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground text-sm">
                    Loading campaigns...
                  </td>
                </tr>
              ) : topCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground text-sm">
                    {connected ? "No campaigns found in the selected date range." : "Connect your Meta Ads account to display campaign performance."}
                  </td>
                </tr>
              ) : (
                topCampaigns.map(camp => (
                  <tr key={camp.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-foreground">
                      <div className="truncate max-w-xs">{camp.name}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">ID: {camp.id}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold",
                        (camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE')
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-secondary text-muted-foreground border border-border"
                      )}>
                        {camp.effective_status || camp.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted-foreground">
                      {camp.objective?.replace('OUTCOME_', '') || 'N/A'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-foreground">
                      {formatCurrency(camp.insights?.spend || 0, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-muted-foreground">
                      {(camp.insights?.impressions || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right text-muted-foreground">
                      {(camp.insights?.clicks || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs">
                      {(camp.insights?.ctr || 0).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {camp.insights?.results || 0}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Add Funds Modal */}
      <AddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        accountId={status?.selectedAccount?.id || status?.selectedAccountId}
        accountName={status?.selectedAccount?.name}
        currentBalance={walletBalance}
        currency={currency}
        onSuccess={() => {
          loadData();
        }}
      />
    </div>
  );
}
