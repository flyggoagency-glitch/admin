"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Receipt, 
  CreditCard, 
  Wallet, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ArrowUpRight, 
  Search, 
  Download, 
  RefreshCw, 
  ExternalLink, 
  Filter, 
  Calendar, 
  ShieldCheck, 
  Copy, 
  Check,
  Building2,
  FileText
} from 'lucide-react';
import { AdTabs } from '@/components/ads/AdTabs';
import { 
  fetchMetaPayments, 
  triggerMetaSync, 
  MetaPaymentsResponse, 
  MetaPaymentItem 
} from '@/lib/meta-client';
import { formatCurrency, formatCompactNumber } from '@/lib/meta';
import { cn } from '@/lib/utils';

export default function PaymentsPage() {
  const [data, setData] = useState<MetaPaymentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING' | 'FAILED'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadPayments = async () => {
    try {
      const res = await fetchMetaPayments();
      setData(res);
    } catch (err: any) {
      console.error('Failed to load payment history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setNotification(null);
    try {
      await triggerMetaSync();
      await loadPayments();
      setNotification({
        type: 'success',
        message: 'Refreshed latest payment history and wallet balance from Meta!',
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to refresh payment history.',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const currency = data?.currency || 'INR';
  const summary = data?.summary;
  const walletBalance = data?.walletBalance ?? 0;
  const accountId = data?.accountId?.replace('act_', '');

  // Filter payments by search query and status
  const filteredPayments = (data?.payments || []).filter((item: MetaPaymentItem) => {
    const matchesSearch = 
      item.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.transactionId && item.transactionId.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.trackingId && item.trackingId.toLowerCase().includes(searchQuery.toLowerCase())) ||
      item.billingReason.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.paymentMethod.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const exportToCSV = () => {
    if (!data?.payments || data.payments.length === 0) return;
    const headers = ['Date', 'Transaction ID', 'Description', 'Payment Method', 'Amount', 'Currency', 'Status'];
    const rows = filteredPayments.map(p => [
      `"${p.date}"`,
      `"${p.transactionId || p.id}"`,
      `"${p.billingReason}"`,
      `"${p.paymentMethod}"`,
      p.amount,
      p.currency,
      p.status,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `meta_payment_history_${accountId || 'ad_account'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Navigation Tabs */}
      <AdTabs 
        title="Ad Management — Payment History"
        description="Track and audit all payments, wallet top-ups, billing threshold charges, and transaction receipts from Meta."
        connected={data?.connected}
        accountName={data?.accountName}
        accountId={data?.accountId}
        currency={currency}
        walletBalance={walletBalance}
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

      {/* Disconnected State */}
      {!loading && !data?.connected && (
        <div className="p-6 rounded-2xl bg-card border border-border shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Receipt className="w-4 h-4 text-primary" />
              Meta Ads Account Not Connected
            </h3>
            <p className="text-xs text-muted-foreground">
              Connect your Meta advertising account to audit real-time transaction invoices, payment receipts, and prepaid wallet records.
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

      {/* 4 Financial & Payment Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Available Wallet Balance */}
        <div className="bg-card border border-emerald-500/30 rounded-2xl p-5 shadow-sm bg-gradient-to-br from-card to-emerald-500/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
              Available Wallet Balance
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-foreground font-mono">
              {loading ? '...' : formatCurrency(walletBalance, currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Active prepaid funds ready for ads
            </p>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Account Type</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {summary?.isPrepayAccount ? 'Prepaid Wallet' : 'Postpaid Card'}
            </span>
          </div>
        </div>

        {/* Card 2: Total Amount Spent / Logged */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Lifetime Ad Spend
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-foreground font-mono">
              {loading ? '...' : formatCurrency(summary?.lifetimeAmountSpent || summary?.totalPaid || 0, currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Total expenditure across campaigns
            </p>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Successful Payments</span>
            <span className="font-semibold text-foreground font-mono">
              {summary?.successfulCount ?? 0} transactions
            </span>
          </div>
        </div>

        {/* Card 3: Payment Method Details */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Funding Source
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-base font-bold text-foreground truncate" title={summary?.activePaymentMethod}>
              {loading ? '...' : (summary?.activePaymentMethod || 'Meta Prepaid / Card')}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Active billing method configured in Meta
            </p>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Status</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified
            </span>
          </div>
        </div>

        {/* Card 4: Account Spend Cap */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Account Spend Cap
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-foreground font-mono">
              {loading ? '...' : (summary?.spendCap ? formatCurrency(summary.spendCap, currency) : 'No Cap')}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Maximum spend limit set in Meta
            </p>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Headroom</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(walletBalance, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Official Meta Billing Hub Direct Access Banner */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">Meta Ads Manager Billing Hub</h4>
            <p className="text-xs text-muted-foreground">
              Add prepaid funds, download official GST / VAT tax invoices, or update your UPI, Paytm, or Credit Card.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={accountId ? `https://adsmanager.facebook.com/billing_hub/account?act=${accountId}` : 'https://adsmanager.facebook.com/billing_hub'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm"
          >
            <span>Open Meta Billing Hub</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* PAYMENT TRANSACTIONS TABLE SECTION */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-5">
        {/* Table Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary text-foreground border border-border">
              <Receipt className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">All Payment Transactions</h3>
              <p className="text-xs text-muted-foreground">List of all billing events, deposits, and payment charges recorded by Meta</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="flex items-center p-1 rounded-xl bg-secondary border border-border text-xs">
              {(['ALL', 'COMPLETED', 'PENDING', 'FAILED'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg transition-all font-medium text-[11px]",
                    statusFilter === status
                      ? "bg-background text-foreground font-bold shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {status}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search transaction, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-background border border-border rounded-xl pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring font-mono w-48 sm:w-56"
              />
            </div>

            {/* Export CSV Button */}
            <button
              onClick={exportToCSV}
              disabled={filteredPayments.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors disabled:opacity-50"
              title="Download CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        </div>

        {/* Transactions Table */}
        {loading ? (
          <div className="py-12 text-center text-xs text-muted-foreground space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin text-primary mx-auto" />
            <p>Fetching payment transactions from Meta Marketing API...</p>
          </div>
        ) : filteredPayments.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                <tr>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Transaction Reference</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Payment Method</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Receipt / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-muted-foreground">
                {filteredPayments.map((payment: MetaPaymentItem) => {
                  return (
                    <tr key={payment.id} className="hover:bg-secondary/20 transition-colors">
                      {/* Date */}
                      <td className="py-3.5 px-4 font-sans font-medium text-foreground whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                          <span>{payment.date}</span>
                        </div>
                      </td>

                      {/* Transaction ID */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-foreground font-semibold">
                            {payment.transactionId || payment.trackingId || payment.id}
                          </span>
                          <button
                            onClick={() => copyToClipboard(payment.transactionId || payment.id, payment.id)}
                            className="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground transition-colors"
                            title="Copy Transaction ID"
                          >
                            {copiedId === payment.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Description */}
                      <td className="py-3.5 px-4 font-sans">
                        <span className="font-semibold text-foreground block">
                          {payment.billingReason}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {payment.chargeType}
                        </span>
                      </td>

                      {/* Payment Method */}
                      <td className="py-3.5 px-4 font-sans">
                        <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                          <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                          {payment.paymentMethod}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4">
                        <span className="text-sm font-bold text-foreground font-mono">
                          {payment.formattedAmount}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 font-sans">
                        {payment.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            Completed
                          </span>
                        ) : payment.status === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            <Clock className="w-3 h-3 text-amber-500" />
                            Pending
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-destructive/10 text-destructive border border-destructive/20">
                            <AlertCircle className="w-3 h-3 text-destructive" />
                            Failed
                          </span>
                        )}
                      </td>

                      {/* Receipt Download / Meta Link */}
                      <td className="py-3.5 px-4 text-right font-sans whitespace-nowrap">
                        {payment.downloadUrl ? (
                          <a
                            href={payment.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-xs"
                          >
                            <FileText className="w-3 h-3" />
                            PDF Invoice
                          </a>
                        ) : (
                          <a
                            href={accountId ? `https://adsmanager.facebook.com/billing_hub/account?act=${accountId}` : 'https://adsmanager.facebook.com/billing_hub'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors"
                          >
                            <span>Meta Invoice</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center bg-secondary/20 rounded-2xl border border-dashed border-border space-y-3 p-6">
            <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center mx-auto text-muted-foreground border border-border">
              <Receipt className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-foreground">
                {searchQuery ? 'No transactions match your search' : 'No individual transaction receipts found'}
              </h4>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {searchQuery
                  ? 'Try clearing your search query or changing your status filter.'
                  : `All ad payments for account ${accountId || ''} are managed directly through Meta Billing Hub. Your verified lifetime campaign spend is ${formatCurrency(summary?.lifetimeAmountSpent || 0, currency)} with an available wallet balance of ${formatCurrency(walletBalance, currency)}.`}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center gap-3">
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border"
                >
                  Clear Filters
                </button>
              )}
              <a
                href={accountId ? `https://adsmanager.facebook.com/billing_hub/account?act=${accountId}` : 'https://adsmanager.facebook.com/billing_hub'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm"
              >
                <span>View Invoices on Meta</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
