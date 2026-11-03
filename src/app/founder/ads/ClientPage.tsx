"use client";

import React, { useState, useEffect, useMemo } from 'react';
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
  Plus,
  MessageCircle,
  MessageSquare,
  Zap,
  Power,
  ChevronDown,
  Search,
  ExternalLink,
  ShieldCheck,
  Check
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
import { motion, AnimatePresence } from 'framer-motion';
import { AdTabs } from '@/components/ads/AdTabs';
import { AddFundsModal } from '@/components/ads/AddFundsModal';
import { 
  fetchMetaStatus, 
  fetchMetaData, 
  triggerMetaSync, 
  selectMetaAdAccount,
  disconnectMetaIntegration,
  getMetaOAuthUrl,
  MetaStatusResponse, 
  MetaDataResponse 
} from '@/lib/meta-client';
import { 
  formatCurrency, 
  formatCompactNumber, 
  parseMetaAmount, 
  extractWalletBalance,
  getAccountBalanceInfo,
  MetaCampaign 
} from '@/lib/meta';
import { cn } from '@/lib/utils';

export default function AdsOverviewPage() {
  const [status, setStatus] = useState<MetaStatusResponse | null>(null);
  const [data, setData] = useState<MetaDataResponse | null>(null);
  const [datePreset, setDatePreset] = useState<string>('today');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [switchingAccount, setSwitchingAccount] = useState<boolean>(false);
  const [disconnecting, setDisconnecting] = useState<boolean>(false);
  const [showDisconnectModal, setShowDisconnectModal] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddFundsOpen, setIsAddFundsOpen] = useState<boolean>(false);
  
  // Campaign list filters
  const [campaignSearch, setCampaignSearch] = useState<string>('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ACTIVE');

  const loadData = async (preset = datePreset, forceRefresh = false) => {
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
      setSwitchingAccount(false);
    }
  };

  useEffect(() => {
    loadData(datePreset);
  }, [datePreset]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await triggerMetaSync();
      await loadData(datePreset, true);
    } catch (err: any) {
      setError(err.message || 'Failed to sync with Meta');
      setRefreshing(false);
    }
  };

  const handleConnect = async () => {
    try {
      setLoading(true);
      const authUrl = await getMetaOAuthUrl();
      if (authUrl) {
        window.location.href = authUrl;
      }
    } catch (err: any) {
      setError(err.message || 'Failed to initiate Meta OAuth');
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectMetaIntegration();
      setShowDisconnectModal(false);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to disconnect Meta');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleAccountSwitch = async (accountId: string) => {
    if (!accountId || accountId === status?.selectedAccountId) return;
    setSwitchingAccount(true);
    try {
      await selectMetaAdAccount(accountId);
      await loadData(datePreset, true);
    } catch (err: any) {
      setError(err.message || 'Failed to switch ad account');
      setSwitchingAccount(false);
    }
  };

  const currency = status?.currency || data?.currency || 'INR';
  const connected = status?.connected ?? false;
  const overview = data?.overview;
  
  // Balance calculations (Section 2.1)
  const balanceInfo = status?.balanceInfo || data?.balanceInfo || getAccountBalanceInfo(status?.selectedAccount);
  const walletBalance = status?.walletBalance ?? data?.walletBalance ?? balanceInfo.availableBalance;
  
  // Today's Spend (Section 2.2)
  const todaySpend = overview?.spend || 0;
  
  // Chats Started Today (Section 2.3)
  const chatsStartedToday = overview?.chatsStarted || 0;
  
  // Cost Per Chat (Section 2.4)
  const costPerChat = overview?.cost_per_chat !== undefined 
    ? overview.cost_per_chat 
    : (chatsStartedToday > 0 && todaySpend > 0 ? parseFloat((todaySpend / chatsStartedToday).toFixed(2)) : 0);

  // Campaigns list
  const allCampaigns = data?.campaigns || [];
  
  // Filtered campaigns
  const filteredCampaigns = useMemo(() => {
    return allCampaigns.filter(camp => {
      const matchesSearch = 
        camp.name.toLowerCase().includes(campaignSearch.toLowerCase()) ||
        camp.id.includes(campaignSearch) ||
        camp.objective?.toLowerCase().includes(campaignSearch.toLowerCase());

      const isActive = camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE';
      const isPaused = camp.status === 'PAUSED' || camp.effective_status?.includes('PAUSED');

      if (!matchesSearch) return false;
      if (campaignStatusFilter === 'ACTIVE') return isActive;
      if (campaignStatusFilter === 'PAUSED') return isPaused;
      return true;
    });
  }, [allCampaigns, campaignSearch, campaignStatusFilter]);

  const activeCount = allCampaigns.filter(c => c.status === 'ACTIVE' || c.effective_status === 'ACTIVE').length;
  const pausedCount = allCampaigns.filter(c => c.status === 'PAUSED' || c.effective_status?.includes('PAUSED')).length;

  const datePresets = [
    { label: 'Today', value: 'today' },
    { label: 'Yesterday', value: 'yesterday' },
    { label: 'Last 7 Days', value: 'last_7d' },
    { label: 'Last 30 Days', value: 'last_30d' },
    { label: 'This Month', value: 'this_month' },
    { label: 'Maximum', value: 'maximum' },
  ];

  return (
    <div className="space-y-8 pb-16">
      {/* Top Header Navigation Tabs */}
      <AdTabs
        title="Meta Ads Management"
        description="Real-time Meta Marketing API monitoring, spend tracking, available balance, and messaging chat analytics."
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
        <div className="bg-destructive/10 border border-destructive/20 text-destructive text-sm p-4 rounded-xl flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => loadData(datePreset, true)} className="text-xs font-semibold underline hover:no-underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Prominent Banner when Disconnected */}
      {!loading && !connected && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-card to-secondary/40 border border-border rounded-2xl p-8 text-center max-w-3xl mx-auto shadow-sm"
        >
          <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center mb-4">
            <Layers className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground mb-2">
            Connect Your Meta Advertising Account
          </h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto mb-6">
            Pre-configured with Meta App ID <code className="bg-secondary px-1.5 py-0.5 rounded text-foreground font-mono text-xs font-semibold">1120766250324027</code>. Authorize access to view real-time available wallet balance, today&apos;s spend, WhatsApp messaging chats started, and live campaign analytics.
          </p>
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={handleConnect}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm cursor-pointer"
            >
              <Power className="w-4 h-4" />
              <span>Connect Meta Account</span>
            </button>
            <Link
              href="/founder/ads/settings"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-all"
            >
              API Credentials
            </Link>
          </div>
        </motion.div>
      )}

      {/* Control Bar: Account Switcher, Connect/Disconnect Toggle & Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card/60 backdrop-blur border border-border p-3.5 rounded-2xl shadow-xs">
        {/* Left Side: Account Switcher & Connection Status */}
        <div className="flex items-center gap-3 flex-wrap">
          {connected ? (
            <>
              {/* Account Switcher Dropdown */}
              {status?.adAccounts && status.adAccounts.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground hidden sm:inline">Ad Account:</span>
                  <div className="relative">
                    <select
                      value={status.selectedAccountId || ''}
                      onChange={(e) => handleAccountSwitch(e.target.value)}
                      disabled={switchingAccount || refreshing}
                      className="text-xs font-bold bg-secondary border border-border text-foreground rounded-xl px-3 py-1.5 pr-8 appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-50"
                    >
                      {status.adAccounts.map(acc => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.account_id || acc.id}) {acc.account_status === 1 ? '— Active' : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Connect / Disconnect Toggle Button */}
              <button
                onClick={() => setShowDisconnectModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-all cursor-pointer group"
                title="Click to disconnect Meta Marketing API"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 group-hover:bg-destructive transition-colors animate-pulse" />
                <span className="group-hover:hidden">Meta Connected</span>
                <span className="hidden group-hover:inline">Disconnect</span>
              </button>
            </>
          ) : (
            <button
              onClick={handleConnect}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-xs cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Connect Meta Account</span>
            </button>
          )}

          {switchingAccount && (
            <span className="text-xs text-muted-foreground flex items-center gap-1.5 animate-pulse">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Switching account...</span>
            </span>
          )}
        </div>

        {/* Right Side: Date Range Filter Pills & Refresh Button */}
        <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
          <div className="flex items-center gap-1 bg-secondary/60 p-1 rounded-xl border border-border">
            {datePresets.map(preset => (
              <button
                key={preset.value}
                onClick={() => setDatePreset(preset.value)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer",
                  datePreset === preset.value
                    ? "bg-background text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing || !connected}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-all disabled:opacity-50 cursor-pointer shadow-xs"
            title="Fetch real-time data from Meta Graph API"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-primary")} />
            <span className="hidden sm:inline">{refreshing ? "Refreshing..." : "Refresh Data"}</span>
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4 PRIMARY CORE REAL-TIME KPI OVERVIEW CARDS (SECTION 2)  */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CARD 1: Total Balance Available in Meta Account */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
          className="bg-gradient-to-br from-card via-card to-emerald-500/5 border border-emerald-500/30 rounded-2xl p-5 shadow-sm flex flex-col justify-between relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between text-muted-foreground mb-3">
              <span className="text-xs font-bold tracking-wider text-emerald-600 dark:text-emerald-400 uppercase">
                Available Balance
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-xs">
                <Wallet className="w-4 h-4" />
              </div>
            </div>

            <div className="text-3xl font-black tracking-tight text-foreground font-mono">
              {loading ? (
                <span className="text-muted-foreground text-xl animate-pulse">Loading...</span>
              ) : (
                formatCurrency(walletBalance, currency)
              )}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {balanceInfo.statusText}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                Available in wallet
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
            <button
              onClick={() => setIsAddFundsOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Funds (UPI)</span>
            </button>
            {status?.selectedAccount?.account_id && (
              <a
                href={`https://business.facebook.com/billing_hub/payment_settings?act=${status.selectedAccount.account_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
              >
                <span>Billing</span>
                <ArrowUpRight className="w-3 h-3" />
              </a>
            )}
          </div>
        </motion.div>

        {/* CARD 2: Today's Spend */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
          className="bg-gradient-to-br from-card via-card to-blue-500/5 border border-blue-500/30 rounded-2xl p-5 shadow-sm flex flex-col justify-between relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between text-muted-foreground mb-3">
              <span className="text-xs font-bold tracking-wider text-blue-600 dark:text-blue-400 uppercase">
                {datePreset === 'today' ? "Today's Spend" : "Period Ad Spend"}
              </span>
              <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/30 shadow-xs">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>

            <div className="text-3xl font-black tracking-tight text-foreground font-mono">
              {loading ? (
                <span className="text-muted-foreground text-xl animate-pulse">Loading...</span>
              ) : (
                formatCurrency(todaySpend, currency)
              )}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                Live Insights
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {datePreset === 'today' ? 'Exact advertising money spent today' : `Spend for ${datePreset.replace('_', ' ')}`}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span>Impressions:</span>
            <span className="font-mono font-semibold text-foreground">
              {loading ? '...' : (overview?.impressions || 0).toLocaleString()}
            </span>
          </div>
        </motion.div>

        {/* CARD 3: No. of Chats Started Today */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
          className="bg-gradient-to-br from-card via-card to-purple-500/5 border border-purple-500/30 rounded-2xl p-5 shadow-sm flex flex-col justify-between relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between text-muted-foreground mb-3">
              <span className="text-xs font-bold tracking-wider text-purple-600 dark:text-purple-400 uppercase">
                {datePreset === 'today' ? "Chats Started Today" : "Chats Started"}
              </span>
              <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/30 shadow-xs">
                <MessageCircle className="w-4 h-4" />
              </div>
            </div>

            <div className="text-3xl font-black tracking-tight text-foreground flex items-baseline gap-2">
              <span>{loading ? '...' : chatsStartedToday.toLocaleString()}</span>
              <span className="text-xs font-semibold text-muted-foreground">chats</span>
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-ping" />
                WhatsApp & Direct
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                Incoming ad conversations
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span>Link Clicks:</span>
            <span className="font-mono font-semibold text-foreground">
              {loading ? '...' : (overview?.clicks || 0).toLocaleString()}
            </span>
          </div>
        </motion.div>

        {/* CARD 4: Cost Per Chat */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
          className="bg-gradient-to-br from-card via-card to-amber-500/5 border border-amber-500/30 rounded-2xl p-5 shadow-sm flex flex-col justify-between relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between text-muted-foreground mb-3">
              <span className="text-xs font-bold tracking-wider text-amber-600 dark:text-amber-400 uppercase">
                Cost Per Chat
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/30 shadow-xs">
                <Target className="w-4 h-4" />
              </div>
            </div>

            <div className="text-3xl font-black tracking-tight text-foreground font-mono">
              {loading ? (
                <span className="text-muted-foreground text-xl animate-pulse">Loading...</span>
              ) : costPerChat > 0 ? (
                <span>{formatCurrency(costPerChat, currency)} <span className="text-xs font-bold text-muted-foreground font-sans">/ chat</span></span>
              ) : (
                <span className="text-muted-foreground font-normal text-2xl">—</span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                <Zap className="w-3 h-3 text-amber-500" />
                Efficiency
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {chatsStartedToday > 0 ? "Today's Spend ÷ Chats" : "No chats recorded yet"}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span>CTR (Click-Through):</span>
            <span className="font-mono font-semibold text-foreground">
              {loading ? '...' : `${(overview?.ctr || 0).toFixed(2)}%`}
            </span>
          </div>
        </motion.div>
      </div>

      {/* Secondary Performance Ribbon (Impressions, Reach, Clicks, CTR) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-card border border-border p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Impressions</p>
            <p className="text-lg font-bold text-foreground font-mono mt-0.5">
              {loading ? '...' : (overview?.impressions || 0).toLocaleString()}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
            <Eye className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-card border border-border p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Reach (Unique)</p>
            <p className="text-lg font-bold text-foreground font-mono mt-0.5">
              {loading ? '...' : (overview?.reach || 0).toLocaleString()}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-card border border-border p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Link Clicks</p>
            <p className="text-lg font-bold text-foreground font-mono mt-0.5">
              {loading ? '...' : (overview?.clicks || 0).toLocaleString()}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
            <MousePointerClick className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-card border border-border p-3.5 rounded-xl shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Avg. Cost / Click (CPC)</p>
            <p className="text-lg font-bold text-foreground font-mono mt-0.5">
              {loading ? '...' : formatCurrency(overview?.cpc || 0, currency)}
            </p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
            <Percent className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Daily Performance Trend Chart */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span>Spend & Messaging Chats Trend</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Time-series tracking of advertising spend versus incoming conversation leads
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-primary" />
              <span className="text-muted-foreground font-medium">Ad Spend</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500" />
              <span className="text-muted-foreground font-medium">Chats Started / Clicks</span>
            </div>
          </div>
        </div>

        <div className="h-64 w-full pt-2">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground animate-pulse">
              Loading Meta time-series insights...
            </div>
          ) : (!data?.dailyTrends || data.dailyTrends.length === 0) ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <TrendingUp className="w-8 h-8 opacity-25 mb-2" />
              <p className="text-sm font-semibold">No daily trend data available</p>
              <p className="text-xs mt-1">Data will populate automatically as active campaigns spend ad budget.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailyTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="chatsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} />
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
                    borderRadius: '12px', 
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }}
                  formatter={(value: any, name: any) => {
                    if (name === 'Spend') return [formatCurrency(Number(value) || 0, currency), 'Ad Spend'];
                    if (name === 'Chats') return [`${value} chats`, 'Chats Started'];
                    if (name === 'Clicks') return [`${value} clicks`, 'Clicks'];
                    return [value, name];
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="spend" 
                  name="Spend" 
                  stroke="var(--primary)" 
                  strokeWidth={2.5} 
                  fillOpacity={1} 
                  fill="url(#spendGrad)" 
                />
                <Area 
                  type="monotone" 
                  dataKey={data.dailyTrends.some(t => (t.chatsStarted || 0) > 0) ? "chatsStarted" : "clicks"} 
                  name={data.dailyTrends.some(t => (t.chatsStarted || 0) > 0) ? "Chats" : "Clicks"} 
                  stroke="#10b981" 
                  strokeWidth={2} 
                  fillOpacity={1} 
                  fill="url(#chatsGrad)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* ACTIVE CAMPAIGNS BREAKDOWN LIST (SECTION 4)             */}
      {/* ======================================================== */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Active Campaigns Breakdown</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live performance metrics, today&apos;s spend, messaging chats generated, and cost per chat per campaign.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Search Input */}
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={campaignSearch}
                onChange={(e) => setCampaignSearch(e.target.value)}
                placeholder="Search campaigns..."
                className="w-full text-xs bg-secondary border border-border text-foreground rounded-xl pl-8 pr-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Status Filter Buttons */}
            <div className="flex items-center gap-1 bg-secondary/60 p-1 rounded-xl border border-border text-xs">
              <button
                onClick={() => setCampaignStatusFilter('ACTIVE')}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer",
                  campaignStatusFilter === 'ACTIVE'
                    ? "bg-background text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Active ({activeCount})
              </button>
              <button
                onClick={() => setCampaignStatusFilter('ALL')}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer",
                  campaignStatusFilter === 'ALL'
                    ? "bg-background text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                All ({allCampaigns.length})
              </button>
              <button
                onClick={() => setCampaignStatusFilter('PAUSED')}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer",
                  campaignStatusFilter === 'PAUSED'
                    ? "bg-background text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Paused ({pausedCount})
              </button>
            </div>
          </div>
        </div>

        {/* Campaigns Table */}
        <div className="overflow-x-auto rounded-xl border border-border/80">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/50 text-muted-foreground text-xs font-bold uppercase tracking-wider border-b border-border">
              <tr>
                <th className="py-3.5 px-4">Campaign Name & Objective</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Budget</th>
                <th className="py-3.5 px-4 text-right">Today Spend</th>
                <th className="py-3.5 px-4 text-center">Messaging Chats</th>
                <th className="py-3.5 px-4 text-right">Cost Per Chat</th>
                <th className="py-3.5 px-4 text-right">Clicks / CTR</th>
                <th className="py-3.5 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground text-sm">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                    <span>Loading campaigns from Meta Marketing API...</span>
                  </td>
                </tr>
              ) : filteredCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground text-sm">
                    <Layers className="w-8 h-8 opacity-25 mx-auto mb-2" />
                    <p className="font-semibold text-foreground">No campaigns match your filter</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {campaignSearch ? 'Try a different search query' : 'Switch status filter or launch campaigns in Meta Ads Manager'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCampaigns.map((camp) => {
                  const campSpend = camp.insights?.spend || 0;
                  const campChats = camp.insights?.chatsStarted || 0;
                  const campCostPerChat = camp.insights?.cost_per_chat !== undefined && camp.insights.cost_per_chat > 0
                    ? camp.insights.cost_per_chat
                    : (campChats > 0 && campSpend > 0 ? parseFloat((campSpend / campChats).toFixed(2)) : 0);
                  
                  const isActive = camp.status === 'ACTIVE' || camp.effective_status === 'ACTIVE';
                  const budgetDaily = camp.daily_budget ? parseMetaAmount(camp.daily_budget) : null;
                  const budgetLifetime = camp.lifetime_budget ? parseMetaAmount(camp.lifetime_budget) : null;

                  return (
                    <tr key={camp.id} className="hover:bg-secondary/30 transition-colors">
                      {/* Campaign Name */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-foreground text-sm flex items-center gap-2">
                          <span>{camp.name}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5 font-mono">
                          <span>ID: {camp.id}</span>
                          {camp.objective && (
                            <>
                              <span>•</span>
                              <span className="capitalize font-sans">{camp.objective.replace(/_/g, ' ').toLowerCase()}</span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-secondary text-muted-foreground border border-border">
                            <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                            {camp.effective_status?.replace(/_/g, ' ') || camp.status || 'Paused'}
                          </span>
                        )}
                      </td>

                      {/* Budget */}
                      <td className="py-3.5 px-4 text-right">
                        {budgetDaily ? (
                          <div>
                            <div className="font-mono font-bold text-foreground text-xs">
                              {formatCurrency(budgetDaily, currency)}
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Daily</div>
                          </div>
                        ) : budgetLifetime ? (
                          <div>
                            <div className="font-mono font-bold text-foreground text-xs">
                              {formatCurrency(budgetLifetime, currency)}
                            </div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Lifetime</div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      {/* Today Spend */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-foreground text-sm">
                        {formatCurrency(campSpend, currency)}
                      </td>

                      {/* Messaging Chats Generated */}
                      <td className="py-3.5 px-4 text-center">
                        {campChats > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{campChats} {campChats === 1 ? 'chat' : 'chats'}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground font-mono">0</span>
                        )}
                      </td>

                      {/* Cost Per Chat */}
                      <td className="py-3.5 px-4 text-right font-mono text-sm font-bold">
                        {campCostPerChat > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            {formatCurrency(campCostPerChat, currency)}
                            <span className="text-[11px] font-normal text-muted-foreground font-sans"> / chat</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground font-normal">—</span>
                        )}
                      </td>

                      {/* Clicks / CTR */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-mono text-xs font-semibold text-foreground">
                          {(camp.insights?.clicks || 0).toLocaleString()} clicks
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {(camp.insights?.ctr || 0).toFixed(2)}% CTR
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-center">
                        <a
                          href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${status?.selectedAccount?.account_id || ''}&selected_campaign_ids=${camp.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary border border-transparent hover:border-border transition-all"
                          title="View Campaign in Meta Ads Manager"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Disconnect Confirmation Modal */}
      <AnimatePresence>
        {showDisconnectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-xl space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center">
                <Power className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-foreground">
                  Disconnect Meta Account?
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  This will remove your stored OAuth access token and clear the active connection to <strong>{status?.selectedAccount?.name || 'Meta Ads'}</strong>. You can reconnect anytime.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowDisconnectModal(false)}
                  disabled={disconnecting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {disconnecting ? (
                    <>
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Disconnecting...</span>
                    </>
                  ) : (
                    <span>Confirm Disconnect</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Funds Modal */}
      <AddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        accountName={status?.selectedAccount?.name}
        accountId={status?.selectedAccount?.account_id}
        currency={currency}
      />
    </div>
  );
}
