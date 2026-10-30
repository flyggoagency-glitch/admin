"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart3, 
  Download, 
  Calendar, 
  TrendingUp, 
  Target, 
  MousePointerClick, 
  Eye, 
  DollarSign, 
  FileSpreadsheet, 
  AlertCircle 
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  Bar, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  Legend, 
  AreaChart, 
  Area 
} from 'recharts';
import { AdTabs } from '@/components/ads/AdTabs';
import { fetchMetaStatus, fetchMetaData, triggerMetaSync, MetaStatusResponse, MetaDataResponse } from '@/lib/meta-client';
import { formatCurrency, MetaDailyTrend } from '@/lib/meta';
import { cn } from '@/lib/utils';

export default function ReportsPage() {
  const [status, setStatus] = useState<MetaStatusResponse | null>(null);
  const [data, setData] = useState<MetaDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Time Aggregation & Date Filters
  const [timeView, setTimeView] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [datePreset, setDatePreset] = useState<string>('last_30d');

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
      setError(err.message || 'Failed to load report data');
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
  const rawTrends = data?.dailyTrends || [];
  const campaigns = data?.campaigns || [];

  // Aggregate Trends based on Daily / Weekly / Monthly view
  const aggregatedTrends = useMemo(() => {
    if (timeView === 'daily') {
      return rawTrends;
    }

    if (timeView === 'monthly') {
      const monthMap = new Map<string, MetaDailyTrend>();
      rawTrends.forEach(item => {
        const monthKey = item.date.substring(0, 7); // e.g. "2026-10"
        const existing = monthMap.get(monthKey) || {
          date: monthKey,
          spend: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          ctr: 0,
          cpc: 0,
          results: 0,
        };
        existing.spend += item.spend;
        existing.impressions += item.impressions;
        existing.reach += item.reach;
        existing.clicks += item.clicks;
        existing.results += item.results;
        monthMap.set(monthKey, existing);
      });

      return Array.from(monthMap.values()).map(m => ({
        ...m,
        ctr: m.impressions > 0 ? (m.clicks / m.impressions) * 100 : 0,
        cpc: m.clicks > 0 ? m.spend / m.clicks : 0,
      }));
    }

    // Weekly aggregation (groups of 7 days)
    const weeks: MetaDailyTrend[] = [];
    for (let i = 0; i < rawTrends.length; i += 7) {
      const chunk = rawTrends.slice(i, i + 7);
      const start = chunk[0]?.date || '';
      const summary: MetaDailyTrend = {
        date: `Wk of ${start}`,
        spend: chunk.reduce((acc, c) => acc + c.spend, 0),
        impressions: chunk.reduce((acc, c) => acc + c.impressions, 0),
        reach: chunk.reduce((acc, c) => acc + c.reach, 0),
        clicks: chunk.reduce((acc, c) => acc + c.clicks, 0),
        ctr: 0,
        cpc: 0,
        results: chunk.reduce((acc, c) => acc + c.results, 0),
      };
      summary.ctr = summary.impressions > 0 ? (summary.clicks / summary.impressions) * 100 : 0;
      summary.cpc = summary.clicks > 0 ? summary.spend / summary.clicks : 0;
      weeks.push(summary);
    }
    return weeks;
  }, [rawTrends, timeView]);

  // Export to CSV Function
  const handleExportCSV = () => {
    if (!campaigns || campaigns.length === 0) {
      alert("No campaign data available to export.");
      return;
    }

    const headers = [
      "Campaign ID",
      "Campaign Name",
      "Delivery Status",
      "Objective",
      `Spend (${currency})`,
      "Impressions",
      "Reach",
      "Clicks",
      "CTR (%)",
      `CPC (${currency})`,
      `CPM (${currency})`,
      "Results",
      `Cost per Result (${currency})`
    ];

    const rows = campaigns.map(camp => [
      `"${camp.id}"`,
      `"${camp.name.replace(/"/g, '""')}"`,
      `"${camp.effective_status || camp.status}"`,
      `"${camp.objective || 'N/A'}"`,
      (camp.insights?.spend || 0).toFixed(2),
      camp.insights?.impressions || 0,
      camp.insights?.reach || 0,
      camp.insights?.clicks || 0,
      (camp.insights?.ctr || 0).toFixed(2),
      (camp.insights?.cpc || 0).toFixed(2),
      (camp.insights?.cpm || 0).toFixed(2),
      camp.insights?.results || 0,
      (camp.insights?.cost_per_result || 0).toFixed(2),
    ]);

    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("href", url);
    link.setAttribute("download", `Flyggo_Meta_Ads_Report_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8 pb-16">
      <AdTabs
        title="Ad Management — Reports"
        description="Comprehensive advertising reports, comparative analytics, and CSV data export."
        connected={connected}
        accountName={status?.selectedAccount?.name}
        accountId={status?.selectedAccount?.account_id}
        currency={currency}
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
            Retry
          </button>
        </div>
      )}

      {/* Controls & Export Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-4 rounded-xl shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Time View Filter */}
          <div className="inline-flex rounded-lg border border-border p-1 bg-secondary/50">
            {(['daily', 'weekly', 'monthly'] as const).map(view => (
              <button
                key={view}
                onClick={() => setTimeView(view)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded-md capitalize transition-all",
                  timeView === view
                    ? "bg-background text-foreground shadow-sm font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {view}
              </button>
            ))}
          </div>

          {/* Date Presets */}
          <div className="flex items-center gap-1.5 ml-2">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
              className="bg-secondary/40 border border-border rounded-lg px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="last_7d">Last 7 Days</option>
              <option value="last_30d">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="maximum">Maximum / Lifetime</option>
            </select>
          </div>
        </div>

        {/* CSV Export Button */}
        <button
          onClick={handleExportCSV}
          disabled={!connected || campaigns.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Export to CSV
        </button>
      </div>

      {/* Chart 1: Spend vs. Conversions / Results */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-primary" />
              Spend versus Results Breakdown ({timeView})
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Correlating advertising spend with real conversion actions
            </p>
          </div>
        </div>

        <div className="h-80 w-full pt-4">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              Loading report charts...
            </div>
          ) : aggregatedTrends.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground p-6">
              <BarChart3 className="w-8 h-8 opacity-20 mb-2" />
              <p className="text-sm">No report metrics available for this time range.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={aggregatedTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis yAxisId="left" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={11} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'var(--card)', 
                    borderColor: 'var(--border)', 
                    borderRadius: '8px', 
                    fontSize: '12px' 
                  }}
                  formatter={(val: any, name: any) => {
                    if (name === 'Spend') return [formatCurrency(Number(val) || 0, currency), 'Spend'];
                    return [val, name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar yAxisId="left" dataKey="spend" name="Spend" fill="var(--primary)" radius={[4, 4, 0, 0]} opacity={0.8} />
                <Line yAxisId="right" type="monotone" dataKey="results" name="Results" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Chart 2: Clicks vs. Impressions (Reach Trends) */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <MousePointerClick className="w-4 h-4 text-primary" />
              Traffic Generation (Clicks vs. Impressions)
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Volume of views generated and visitor engagement rates
            </p>
          </div>
        </div>

        <div className="h-72 w-full pt-4">
          {aggregatedTrends.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              No traffic trends available.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={aggregatedTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="impGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="clicksGradient2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'var(--card)', 
                    borderColor: 'var(--border)', 
                    borderRadius: '8px', 
                    fontSize: '12px' 
                  }} 
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area type="monotone" dataKey="impressions" name="Impressions" stroke="#3b82f6" fillOpacity={1} fill="url(#impGradient)" />
                <Area type="monotone" dataKey="clicks" name="Clicks" stroke="#10b981" fillOpacity={1} fill="url(#clicksGradient2)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Campaign Comparison Table */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Campaign-Level Performance Comparison
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Side-by-side cost efficiency and conversion audit
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/40 text-muted-foreground text-xs font-semibold uppercase tracking-wider border-b border-border">
              <tr>
                <th className="py-3 px-4">Campaign Name</th>
                <th className="py-3 px-4 text-right">Spend</th>
                <th className="py-3 px-4 text-right">Impressions</th>
                <th className="py-3 px-4 text-right">Clicks</th>
                <th className="py-3 px-4 text-right">CTR</th>
                <th className="py-3 px-4 text-right">CPC</th>
                <th className="py-3 px-4 text-right">CPM</th>
                <th className="py-3 px-4 text-right">Results</th>
                <th className="py-3 px-4 text-right">Cost / Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-muted-foreground text-sm">
                    No campaign data available.
                  </td>
                </tr>
              ) : (
                campaigns.map(camp => (
                  <tr key={camp.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-foreground max-w-xs truncate">
                      {camp.name}
                    </td>
                    <td className="py-3.5 px-4 text-right font-medium">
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
                    <td className="py-3.5 px-4 text-right text-xs">
                      {formatCurrency(camp.insights?.cpc || 0, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-xs">
                      {formatCurrency(camp.insights?.cpm || 0, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {camp.insights?.results || 0}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-foreground">
                      {camp.insights && camp.insights.results > 0 
                        ? formatCurrency(camp.insights.cost_per_result, currency) 
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
