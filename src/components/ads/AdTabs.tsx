"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Layers, 
  Building2, 
  BarChart3, 
  Settings2, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink,
  BookOpen,
  Wallet,
  Receipt,
  Plus
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/meta';
import { AddFundsModal } from './AddFundsModal';

export interface AdTabsProps {
  title?: string;
  description?: string;
  connected?: boolean;
  accountName?: string;
  accountId?: string;
  currency?: string;
  unbilledSpend?: number | null;
  walletBalance?: number | null;
  lastSyncedAt?: number | null;
  onRefresh?: () => Promise<void> | void;
  isRefreshing?: boolean;
}

export function AdTabs({
  title = "Ad Management",
  description = "Monitor and analyze Facebook and Instagram advertising performance via Meta Marketing API.",
  connected = false,
  accountName,
  accountId,
  currency = "INR",
  unbilledSpend,
  walletBalance,
  lastSyncedAt,
  onRefresh,
  isRefreshing = false,
}: AdTabsProps) {
  const pathname = usePathname();
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);

  const tabs = [
    { name: "Overview", href: "/founder/ads", icon: LayoutDashboard },
    { name: "Daily Diary", href: "/founder/ads/diary", icon: BookOpen },
    { name: "Campaigns", href: "/founder/ads/campaigns", icon: Layers },
    { name: "Payment History", href: "/founder/ads/payments", icon: Receipt },
    { name: "Ad Accounts", href: "/founder/ads/accounts", icon: Building2 },
    { name: "Reports", href: "/founder/ads/reports", icon: BarChart3 },
    { name: "Settings", href: "/founder/ads/settings", icon: Settings2 },
  ];

  const handleRefreshClick = async () => {
    if (onRefresh) {
      setInternalRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setInternalRefreshing(false);
      }
    }
  };

  const formatLastSync = (timestamp?: number | null) => {
    if (!timestamp) return "Never synced";
    const date = new Date(timestamp);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const refreshing = isRefreshing || internalRefreshing;

  return (
    <div className="space-y-6 mb-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
            {connected ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected: {accountName || accountId || "Meta Ads"}
                </span>
                {walletBalance !== undefined && walletBalance !== null && (
                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shadow-xs" title="Official Available Prepaid Ad Balance from Meta">
                      <Wallet className="w-3.5 h-3.5" />
                      Available Balance: {formatCurrency(walletBalance, currency)}
                    </span>
                    <button
                      onClick={() => setIsAddFundsOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs cursor-pointer"
                      title="Add funds directly to your Meta prepaid wallet"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Funds</span>
                    </button>
                  </div>
                )}
                {unbilledSpend !== undefined && unbilledSpend !== null && unbilledSpend > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-secondary text-foreground border border-border shadow-xs" title="Amount spent since last payment threshold">
                    <Receipt className="w-3.5 h-3.5 text-muted-foreground" />
                    Unbilled Spend: {formatCurrency(unbilledSpend, currency)}
                  </span>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <AlertCircle className="w-3.5 h-3.5" />
                Meta Not Connected
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-xs text-muted-foreground hidden sm:block">
            <span>Last sync: </span>
            <span className="font-semibold text-foreground">{formatLastSync(lastSyncedAt)}</span>
          </div>

          {onRefresh && (
            <button
              onClick={handleRefreshClick}
              disabled={refreshing || !connected}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              title="Refresh advertising data from Meta"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin text-primary")} />
              <span>{refreshing ? "Refreshing..." : "Refresh Data"}</span>
            </button>
          )}

          {!connected && (
            <Link
              href="/founder/ads/accounts"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"
            >
              Connect Meta
            </Link>
          )}
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-border flex items-center gap-1.5 overflow-x-auto hide-scrollbar pt-2">
        {tabs.map((tab) => {
          const isActive = pathname === tab.href;
          const Icon = tab.icon;

          return (
            <Link
              key={tab.name}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all whitespace-nowrap",
                isActive
                  ? "border-foreground text-foreground bg-secondary/60 shadow-xs"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/30"
              )}
            >
              <Icon className={cn("w-4 h-4", isActive ? "text-foreground" : "text-muted-foreground")} />
              <span>{tab.name}</span>
            </Link>
          );
        })}
      </div>

      {/* Interactive Add Funds Modal */}
      <AddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        accountId={accountId}
        accountName={accountName}
        currentBalance={walletBalance ?? 0}
        currency={currency}
        onSuccess={() => {
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
}
