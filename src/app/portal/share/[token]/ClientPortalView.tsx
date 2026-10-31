"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { 
  Building2, 
  ShieldCheck, 
  RefreshCw, 
  DollarSign, 
  MessageSquare, 
  Eye, 
  MousePointerClick, 
  TrendingUp, 
  Layers, 
  Calendar, 
  AlertCircle, 
  Wallet, 
  Lock, 
  Search, 
  Sun, 
  Moon, 
  ArrowUpRight,
  ExternalLink,
  Target,
  Sparkles,
  BarChart2,
  Activity
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  Bar, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid 
} from 'recharts';
import { useTheme } from 'next-themes';
import { fetchClientPortalData, ClientPortalViewData } from '@/lib/meta-client';
import { formatCurrency, formatCompactNumber, parseMetaAmount } from '@/lib/meta';
import { cn } from '@/lib/utils';

const DATE_PRESET_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7d', label: 'Last 7 Days' },
  { value: 'last_30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'maximum', label: 'All Time' },
];

export default function ClientPortalView() {
  const params = useParams();
  const token = typeof params?.token === 'string' ? params.token : '';

  const { theme, setTheme } = useTheme();
  const [data, setData] = useState<ClientPortalViewData | null>(null);
  const [datePreset, setDatePreset] = useState<string>('last_30d');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isInactive, setIsInactive] = useState<boolean>(false);

  // Campaign filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');

  const loadData = async (preset = datePreset, isManualRefresh = false) => {
    if (!token) return;
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setIsInactive(false);

    try {
      const res = await fetchClientPortalData(token, preset);
      setData(res);
    } catch (err: any) {
      console.error('Failed to load client portal:', err);
      if (err.message && (err.message.includes('inactive') || err.message.includes('404'))) {
        setIsInactive(true);
      }
      setError(err.message || 'Unable to load client portal performance statistics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(datePreset);
  }, [token, datePreset]);

  const currency = data?.account?.currency || data?.portal?.currency || 'INR';
  const overview = data?.overview;
  const account = data?.account;
  const campaigns = data?.campaigns || [];
  const dailyTrends = data?.dailyTrends || [];

  // Filtered campaigns
  const filteredCampaigns = useMemo(() => {
    return campaigns.filter(c => {
      const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.objective.toLowerCase().includes(searchQuery.toLowerCase());
      
      const isActive = c.status === 'ACTIVE' || c.effective_status === 'ACTIVE';
      const isPaused = c.status === 'PAUSED' || c.effective_status?.includes('PAUSED');

      if (statusFilter === 'ACTIVE') return matchesSearch && isActive;
      if (statusFilter === 'PAUSED') return matchesSearch && isPaused;
      return matchesSearch;
    });
  }, [campaigns, searchQuery, statusFilter]);

  // Formatted trend data for chart
  const formattedTrends = useMemo(() => {
    return dailyTrends.map(t => {
      const d = new Date(t.date);
      const label = isNaN(d.getTime()) ? t.date : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return {
        ...t,
        label,
        chats: t.chatsStarted || 0,
      };
    });
  }, [dailyTrends]);

  // If link is inactive or invalid
  if (!loading && (isInactive || (error && !data))) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-foreground">
        <div className="w-full max-w-md p-8 rounded-3xl bg-card border border-border shadow-xl text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight">Portal Link Inactive</h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {error || 'This client performance portal link is either invalid, expired, or has been temporarily paused by your account manager.'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-secondary/40 border border-border text-left space-y-1.5 text-xs">
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              Flyggo Client Portal Security
            </div>
            <p className="text-muted-foreground text-[11px] leading-relaxed">
              Every client report is isolated and secured. If you are the account owner, please reach out to your Flyggo advertising manager to request an active link.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Client Portal Header */}
      <header className="sticky top-0 z-40 bg-card/85 backdrop-blur-md border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 via-primary to-purple-500 flex items-center justify-center text-white shadow-md shadow-primary/20 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Flyggo Client Portal
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Synced
                </span>
              </div>
              <h1 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                {account?.name || data?.portal?.accountName || 'Client Advertising Statistics'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1 bg-secondary/50 border border-border p-1 rounded-xl text-xs">
              {DATE_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setDatePreset(opt.value)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-all",
                    datePreset === opt.value
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => loadData(datePreset, true)}
                disabled={loading || refreshing}
                className="p-2 rounded-xl border border-border bg-secondary/40 text-foreground hover:bg-secondary/80 transition-colors"
                title="Refresh live statistics"
              >
                <RefreshCw className={cn("w-4 h-4", (loading || refreshing) && "animate-spin")} />
              </button>

              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 rounded-xl border border-border bg-secondary/40 text-foreground hover:bg-secondary/80 transition-colors"
                title="Toggle Theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Account Details & Live Balance Bar */}
        <div className="bg-gradient-to-r from-card via-card to-secondary/30 border border-border rounded-3xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-secondary/80 border border-border flex items-center justify-center text-primary shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base text-foreground">
                  {account?.name || data?.portal?.accountName}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {account?.status || 'ACTIVE'}
                </span>
              </div>
              <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                <span className="font-mono">ID: {account?.accountId || data?.portal?.accountId}</span>
                <span>•</span>
                <span>Currency: {currency}</span>
                <span>•</span>
                <span>Timezone: {account?.timezone || 'Asia/Kolkata'}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-secondary/60 border border-border">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Available Wallet Balance
              </span>
              <span className="text-lg font-extrabold text-foreground font-mono">
                {formatCurrency(account?.walletBalance || 0, currency)}
              </span>
            </div>

            <div className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-secondary/60 border border-border">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Lifetime Ad Investment
              </span>
              <span className="text-lg font-extrabold text-foreground font-mono">
                {formatCurrency(account?.lifetimeSpend || 0, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* 6 High-Impact Performance KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* 1. Spend */}
          <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Total Ad Spend</span>
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-foreground font-mono">
                {formatCurrency(overview?.spend || 0, currency)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Invested in selected period
              </div>
            </div>
          </div>

          {/* 2. Chats Started */}
          <div className="p-4 rounded-2xl bg-card border border-emerald-500/20 bg-emerald-500/[0.02] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Chats Started</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                {(overview?.chatsStarted || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                WhatsApp & Direct Inquiries
              </div>
            </div>
          </div>

          {/* 3. Cost Per Chat */}
          <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Cost Per Chat</span>
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <Target className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-foreground font-mono">
                {overview && overview.chatsStarted && overview.chatsStarted > 0
                  ? formatCurrency(overview.spend / overview.chatsStarted, currency)
                  : overview?.cost_per_result && overview.cost_per_result > 0
                  ? formatCurrency(overview.cost_per_result, currency)
                  : '₹0.00'}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Cost per conversation
              </div>
            </div>
          </div>

          {/* 4. Impressions & Reach */}
          <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Impressions / Reach</span>
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Eye className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-foreground font-mono">
                {formatCompactNumber(overview?.impressions || 0)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Reach: {formatCompactNumber(overview?.reach || 0)} unique
              </div>
            </div>
          </div>

          {/* 5. Clicks & CTR */}
          <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Clicks & CTR</span>
              <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center">
                <MousePointerClick className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-foreground font-mono">
                {formatCompactNumber(overview?.clicks || 0)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                CTR: {(overview?.ctr || 0).toFixed(2)}%
              </div>
            </div>
          </div>

          {/* 6. Avg CPC & CPM */}
          <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Avg CPC / CPM</span>
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-foreground font-mono">
                {formatCurrency(overview?.cpc || 0, currency)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                CPM: {formatCurrency(overview?.cpm || 0, currency)}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Performance Trend Chart */}
        <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" />
                Daily Spend & Inquiries Trend
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Day-by-day advertising investment vs. messaging conversations started
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-indigo-500" />
                <span className="text-muted-foreground font-medium">Daily Spend (₹)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-muted-foreground font-medium">Chats Started</span>
              </div>
            </div>
          </div>

          <div className="h-[280px] w-full pt-2">
            {formattedTrends.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-xs">
                <AlertCircle className="w-6 h-6 mb-2 text-muted-foreground/60" />
                No daily trend records available for this selected date preset.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={formattedTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                  <XAxis 
                    dataKey="label" 
                    stroke="currentColor" 
                    opacity={0.4} 
                    fontSize={11} 
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    yAxisId="left" 
                    stroke="currentColor" 
                    opacity={0.4} 
                    fontSize={11} 
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <YAxis 
                    yAxisId="right" 
                    orientation="right" 
                    stroke="currentColor" 
                    opacity={0.4} 
                    fontSize={11} 
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      borderColor: 'hsl(var(--border))', 
                      borderRadius: '16px',
                      boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                      fontSize: '12px',
                      color: 'hsl(var(--foreground))'
                    }}
                    formatter={(value: any, name: any) => {
                      if (name === 'spend') return [`₹${Number(value).toFixed(2)}`, 'Spend'];
                      if (name === 'chats') return [`${value} chats`, 'Inquiries'];
                      return [value, name];
                    }}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Bar 
                    yAxisId="left" 
                    dataKey="spend" 
                    fill="#6366f1" 
                    radius={[6, 6, 0, 0]} 
                    maxBarSize={32}
                  />
                  <Line 
                    yAxisId="right" 
                    type="monotone" 
                    dataKey="chats" 
                    stroke="#10b981" 
                    strokeWidth={2.5} 
                    dot={{ fill: '#10b981', r: 3.5 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Campaign Breakdown Table */}
        <div className="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                Active & Historic Campaigns ({filteredCampaigns.length})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Detailed metrics for all advertising campaigns in your account
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search campaigns..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary w-44 sm:w-56"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-secondary/50 border border-border p-1 rounded-xl text-xs">
                {(['ALL', 'ACTIVE', 'PAUSED'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-medium transition-all",
                      statusFilter === s
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full text-xs text-left">
              <thead className="bg-secondary/40 text-muted-foreground font-semibold border-b border-border">
                <tr>
                  <th className="py-3 px-4">Campaign</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Budget</th>
                  <th className="py-3 px-3">Spend</th>
                  <th className="py-3 px-3">Chats</th>
                  <th className="py-3 px-3">Cost / Chat</th>
                  <th className="py-3 px-3">Impressions</th>
                  <th className="py-3 px-3">Clicks</th>
                  <th className="py-3 px-3">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-muted-foreground text-xs">
                      No campaigns found matching your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredCampaigns.map((camp) => {
                    const isActive = camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE';
                    const ins = camp.insights;
                    const campChats = ins?.chatsStarted || 0;
                    const campSpend = ins?.spend || 0;
                    const costPerChat = campChats > 0 ? campSpend / campChats : (ins?.cost_per_result || 0);
                    const budget = camp.daily_budget 
                      ? `${formatCurrency(parseMetaAmount(camp.daily_budget), currency)}/day` 
                      : camp.lifetime_budget 
                      ? `${formatCurrency(parseMetaAmount(camp.lifetime_budget), currency)} total` 
                      : '—';

                    return (
                      <tr key={camp.id} className="hover:bg-secondary/20 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-foreground">
                          <div className="flex flex-col">
                            <span className="text-sm truncate max-w-xs">{camp.name}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              Objective: {camp.objective}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1",
                            isActive
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                              : "bg-secondary text-muted-foreground border border-border"
                          )}>
                            <span className={cn("w-1.5 h-1.5 rounded-full", isActive ? "bg-emerald-500" : "bg-muted-foreground")} />
                            {camp.effective_status || camp.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-muted-foreground">
                          {budget}
                        </td>
                        <td className="py-3.5 px-3 font-bold font-mono text-foreground">
                          {formatCurrency(campSpend, currency)}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                            {campChats}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-foreground">
                          {costPerChat > 0 ? formatCurrency(costPerChat, currency) : '—'}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-muted-foreground">
                          {formatCompactNumber(ins?.impressions || 0)}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-muted-foreground">
                          {formatCompactNumber(ins?.clicks || 0)}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-muted-foreground">
                          {(ins?.ctr || 0).toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card/50 py-6 mt-12 text-center text-xs text-muted-foreground">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Flyggo Client Ad Performance Portal • Isolated & Encrypted Profile</span>
          </div>
          <div className="text-[11px] text-muted-foreground/80">
            Live Meta Marketing API Data • Updated: {new Date(data?.lastSyncedAt || Date.now()).toLocaleTimeString()}
          </div>
        </div>
      </footer>
    </div>
  );
}
