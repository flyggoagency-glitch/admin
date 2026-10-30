"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, 
  Filter, 
  ArrowUpDown, 
  Layers, 
  Eye, 
  MousePointerClick, 
  DollarSign, 
  X, 
  Calendar, 
  Info, 
  Building2, 
  AlertCircle, 
  Lock, 
  ExternalLink 
} from 'lucide-react';
import { AdTabs } from '@/components/ads/AdTabs';
import { fetchMetaStatus, fetchMetaData, triggerMetaSync, MetaStatusResponse, MetaDataResponse } from '@/lib/meta-client';
import { formatCurrency, MetaCampaign } from '@/lib/meta';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

export default function CampaignsPage() {
  const [status, setStatus] = useState<MetaStatusResponse | null>(null);
  const [data, setData] = useState<MetaDataResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [datePreset, setDatePreset] = useState('maximum');
  const [sortField, setSortField] = useState<'spend' | 'clicks' | 'impressions' | 'ctr' | 'results'>('spend');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Selected Campaign for Detail Drawer
  const [selectedCampaign, setSelectedCampaign] = useState<MetaCampaign | null>(null);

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
      setError(err.message || 'Failed to load campaigns');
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
  const campaigns = data?.campaigns || [];

  // Filter & Sort Logic
  const filteredCampaigns = useMemo(() => {
    return campaigns
      .filter((camp) => {
        // Search filter
        const matchesSearch = 
          camp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          camp.id.includes(searchQuery) ||
          camp.objective?.toLowerCase().includes(searchQuery.toLowerCase());

        // Status filter
        if (statusFilter === 'ALL') return matchesSearch;
        if (statusFilter === 'ACTIVE') return matchesSearch && (camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE');
        if (statusFilter === 'PAUSED') return matchesSearch && (camp.status === 'PAUSED' || camp.effective_status?.includes('PAUSED'));
        if (statusFilter === 'IN_REVIEW') return matchesSearch && (camp.effective_status?.includes('IN_PROCESS') || camp.effective_status?.includes('PENDING'));
        if (statusFilter === 'ISSUES') return matchesSearch && (camp.effective_status?.includes('WITH_ISSUES') || camp.effective_status?.includes('DISAPPROVED'));
        return matchesSearch;
      })
      .sort((a, b) => {
        const valA = a.insights?.[sortField] || 0;
        const valB = b.insights?.[sortField] || 0;
        return sortDirection === 'desc' ? valB - valA : valA - valB;
      });
  }, [campaigns, searchQuery, statusFilter, sortField, sortDirection]);

  // Paginated Slices
  const totalPages = Math.ceil(filteredCampaigns.length / pageSize) || 1;
  const paginatedCampaigns = filteredCampaigns.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (field: 'spend' | 'clicks' | 'impressions' | 'ctr' | 'results') => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const formatBudget = (camp: MetaCampaign) => {
    if (camp.daily_budget) {
      const amount = parseFloat(camp.daily_budget) / 100;
      return `${formatCurrency(amount, currency)} / day`;
    }
    if (camp.lifetime_budget) {
      const amount = parseFloat(camp.lifetime_budget) / 100;
      return `${formatCurrency(amount, currency)} lifetime`;
    }
    return 'Not set / CBO';
  };

  return (
    <div className="space-y-6 pb-16">
      <AdTabs
        title="Ad Management — Campaigns"
        description="Search, filter, and inspect detailed Meta advertising campaigns."
        connected={connected}
        accountName={status?.selectedAccount?.name}
        accountId={status?.selectedAccount?.account_id}
        currency={currency}
        lastSyncedAt={data?.lastSyncedAt || status?.lastSyncAt}
        onRefresh={handleRefresh}
        isRefreshing={refreshing}
      />

      {/* Read-Only Notice Banner */}
      <div className="bg-secondary/40 border border-border rounded-xl px-4 py-3 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-primary" />
          <span><strong>Read-Only Reporting Mode:</strong> Campaign creation, budget edits, and status toggles are managed through Meta Ads Manager.</span>
        </div>
        <span className="font-medium text-foreground bg-background px-2.5 py-0.5 rounded border border-border">
          ads_read active
        </span>
      </div>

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

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border p-4 rounded-xl shadow-sm">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
            placeholder="Search campaigns by name, ID or objective..."
            className="w-full bg-secondary/40 border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all placeholder:text-muted-foreground"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status & Date Filter Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="bg-secondary/40 border border-border rounded-lg px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="ALL">All Statuses ({campaigns.length})</option>
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="ISSUES">Needs Attention</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
              className="bg-secondary/40 border border-border rounded-lg px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="today">Today</option>
              <option value="last_7d">Last 7 Days</option>
              <option value="last_30d">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="maximum">Lifetime / Maximum</option>
            </select>
          </div>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/40 text-muted-foreground text-xs font-semibold uppercase tracking-wider border-b border-border">
              <tr>
                <th className="py-3 px-4">Campaign</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Objective</th>
                <th className="py-3 px-4">Budget</th>
                <th 
                  onClick={() => handleSort('spend')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Spend
                    <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('impressions')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Impressions
                    <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('clicks')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Clicks
                    <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('ctr')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    CTR
                    <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('results')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Results
                    <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="py-3 px-4 text-right">Cost / Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-muted-foreground text-sm">
                    Loading campaigns from Meta...
                  </td>
                </tr>
              ) : paginatedCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-muted-foreground text-sm">
                    {connected ? (
                      searchQuery || statusFilter !== 'ALL' 
                        ? 'No campaigns match your search and filter criteria.'
                        : 'No advertising campaigns found in this ad account.'
                    ) : (
                      <div className="space-y-3">
                        <p>No Meta account connected.</p>
                        <Link 
                          href="/founder/ads/accounts"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          Connect Meta Account
                        </Link>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedCampaigns.map((camp) => {
                  const isActive = camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE';
                  const isPaused = camp.status === 'PAUSED' || camp.effective_status?.includes('PAUSED');

                  return (
                    <tr 
                      key={camp.id} 
                      onClick={() => setSelectedCampaign(camp)}
                      className="hover:bg-secondary/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-medium text-foreground">
                        <div className="font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-xs">
                          {camp.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          ID: {camp.id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold",
                          isActive
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : isPaused
                            ? "bg-secondary text-muted-foreground border border-border"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                        )}>
                          {camp.effective_status || camp.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground">
                        {camp.objective?.replace('OUTCOME_', '') || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-muted-foreground">
                        {formatBudget(camp)}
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
                      <td className="py-3.5 px-4 text-right text-xs font-mono text-muted-foreground">
                        {camp.insights && camp.insights.results > 0
                          ? formatCurrency(camp.insights.cost_per_result, currency)
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredCampaigns.length > pageSize && (
          <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, filteredCampaigns.length)} of {filteredCampaigns.length} campaigns
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="px-2.5 py-1 rounded border border-border bg-secondary/40 text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="px-2">Page {currentPage} of {totalPages}</span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="px-2.5 py-1 rounded border border-border bg-secondary/40 text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Campaign Detail Drawer */}
      <AnimatePresence>
        {selectedCampaign && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCampaign(null)}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-xl bg-card border-l border-border h-full shadow-2xl flex flex-col z-10 overflow-y-auto p-6"
            >
              {/* Drawer Header */}
              <div className="flex items-start justify-between pb-4 border-b border-border">
                <div className="space-y-1 pr-6">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">
                    Campaign Details
                  </span>
                  <h3 className="text-xl font-bold text-foreground">
                    {selectedCampaign.name}
                  </h3>
                  <div className="text-xs text-muted-foreground font-mono">
                    ID: {selectedCampaign.id}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedCampaign(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className="py-6 space-y-6 flex-1">
                {/* Status & Objective Summary */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-secondary/40 border border-border">
                    <span className="text-[11px] text-muted-foreground block mb-1">Delivery Status</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      {selectedCampaign.effective_status || selectedCampaign.status}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-secondary/40 border border-border">
                    <span className="text-[11px] text-muted-foreground block mb-1">Campaign Objective</span>
                    <span className="text-sm font-semibold text-foreground">
                      {selectedCampaign.objective?.replace('OUTCOME_', '') || 'N/A'}
                    </span>
                  </div>
                </div>

                {/* Performance Metrics Grid */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                    Performance Metrics in Window
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Total Spend</span>
                      <span className="text-lg font-bold text-foreground">
                        {formatCurrency(selectedCampaign.insights?.spend || 0, currency)}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Results / Conversions</span>
                      <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {selectedCampaign.insights?.results || 0}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Total Impressions</span>
                      <span className="text-lg font-bold text-foreground">
                        {(selectedCampaign.insights?.impressions || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Unique Reach</span>
                      <span className="text-lg font-bold text-foreground">
                        {(selectedCampaign.insights?.reach || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Link Clicks</span>
                      <span className="text-lg font-bold text-foreground">
                        {(selectedCampaign.insights?.clicks || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Click-Through Rate (CTR)</span>
                      <span className="text-lg font-bold text-foreground">
                        {(selectedCampaign.insights?.ctr || 0).toFixed(2)}%
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Cost Per Click (CPC)</span>
                      <span className="text-lg font-bold text-foreground">
                        {formatCurrency(selectedCampaign.insights?.cpc || 0, currency)}
                      </span>
                    </div>

                    <div className="p-3 rounded-lg border border-border bg-background">
                      <span className="text-xs text-muted-foreground block">Cost Per 1,000 Views (CPM)</span>
                      <span className="text-lg font-bold text-foreground">
                        {formatCurrency(selectedCampaign.insights?.cpm || 0, currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Budget & Timeline */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Budget & Scheduling
                  </h4>
                  <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Budget Type:</span>
                      <span className="font-semibold text-foreground">{formatBudget(selectedCampaign)}</span>
                    </div>
                    {selectedCampaign.start_time && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Start Date:</span>
                        <span className="font-semibold text-foreground">
                          {new Date(selectedCampaign.start_time).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                    )}
                    {selectedCampaign.stop_time && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">End Date:</span>
                        <span className="font-semibold text-foreground">
                          {new Date(selectedCampaign.stop_time).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="pt-4 border-t border-border flex justify-end">
                <button
                  onClick={() => setSelectedCampaign(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80"
                >
                  Close Details
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
