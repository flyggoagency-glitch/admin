"use client";

import { useState, useEffect, useMemo } from 'react';
import { auth, db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Filter,
  Loader2,
  PieChart,
  Search,
  Wallet
} from 'lucide-react';
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

interface LedgerTransaction {
  id: string;
  name: string;
  type: 'credit' | 'debit';
  amount: number;
  createdAt: number;
}

interface ReasonSummary {
  reason: string;
  amount: number;
  count: number;
  percentage: number;
}

type MonthFilter = 'current' | 'previous' | 'all' | 'custom';

const CREDIT_COLORS = ['#10b981', '#14b8a6', '#22c55e', '#06b6d4', '#84cc16', '#3b82f6'];
const DEBIT_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#ec4899', '#8b5cf6', '#e11d48'];

function buildReasonBreakdown(items: LedgerTransaction[], total: number): ReasonSummary[] {
  const map = new Map<string, { amount: number; count: number }>();

  for (const item of items) {
    const reason = item.name.trim() || 'Unspecified';
    const current = map.get(reason) || { amount: 0, count: 0 };
    current.amount += item.amount;
    current.count += 1;
    map.set(reason, current);
  }

  return Array.from(map.entries())
    .map(([reason, stats]) => ({
      reason,
      amount: stats.amount,
      count: stats.count,
      percentage: total > 0 ? (stats.amount / total) * 100 : 0
    }))
    .sort((a, b) => b.amount - a.amount);
}

export default function CreditDebitPage() {
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [monthFilter, setMonthFilter] = useState<MonthFilter>('current');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const q = query(
          collection(db, 'users', user.uid, 'accounts_ledger'),
          orderBy('createdAt', 'asc')
        );
        const snap = await getDocs(q);
        const list: LedgerTransaction[] = [];

        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (
            data.name === 'Bank Reconciliation Adjustment' ||
            data.type === 'bank_adj_credit' ||
            data.type === 'bank_adj_debit'
          ) {
            return;
          }

          let ts = Date.now();
          if (typeof data.createdAt === 'number') {
            ts = data.createdAt;
          } else if (data.createdAt?.toDate) {
            ts = data.createdAt.toDate().getTime();
          }

          if (data.type === 'Project Assigned') {
            const adv = Number(data.advanceAmount) || 0;
            if (adv > 0) {
              list.push({
                id: docSnap.id,
                name: `${data.projectName || 'Project'} Adv`,
                type: 'credit',
                amount: adv,
                createdAt: ts
              });
            }
          } else if (data.type === 'credit' || data.type === 'debit') {
            list.push({
              id: docSnap.id,
              name: String(data.name || 'Unspecified'),
              type: data.type,
              amount: Number(data.amount) || 0,
              createdAt: ts
            });
          }
        });

        setTransactions(list);
      } catch (err) {
        console.error('Error loading Credit/Debit ledger:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const q = searchQuery.trim().toLowerCase();

    return transactions
      .filter((t) => {
        if (monthFilter === 'current' && t.createdAt < currentMonthStart) return false;
        if (
          monthFilter === 'previous' &&
          (t.createdAt < prevMonthStart || t.createdAt >= currentMonthStart)
        ) {
          return false;
        }
        if (monthFilter === 'custom') {
          if (customStartDate) {
            const startMs = new Date(customStartDate).getTime();
            if (t.createdAt < startMs) return false;
          }
          if (customEndDate) {
            const endMs = new Date(customEndDate).getTime() + 86400000;
            if (t.createdAt >= endMs) return false;
          }
        }
        if (q && !t.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [transactions, monthFilter, customStartDate, customEndDate, searchQuery]);

  const { credits, debits, totalCredit, totalDebit, creditReasons, debitReasons } = useMemo(() => {
    const creditList = filteredTransactions.filter((t) => t.type === 'credit');
    const debitList = filteredTransactions.filter((t) => t.type === 'debit');
    const creditSum = creditList.reduce((acc, t) => acc + t.amount, 0);
    const debitSum = debitList.reduce((acc, t) => acc + t.amount, 0);

    return {
      credits: creditList,
      debits: debitList,
      totalCredit: creditSum,
      totalDebit: debitSum,
      creditReasons: buildReasonBreakdown(creditList, creditSum),
      debitReasons: buildReasonBreakdown(debitList, debitSum)
    };
  }, [filteredTransactions]);

  const netDifference = totalCredit - totalDebit;

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Credit / Debit Breakdown</h1>
          <p className="text-muted-foreground mt-1">
            Detailed list of all credits and debits with reason-wise percentage distribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reason..."
              className="bg-card border border-border rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring w-48"
            />
          </div>

          <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value as MonthFilter)}
              className="bg-transparent text-sm font-medium text-foreground focus:outline-none cursor-pointer"
            >
              <option value="current">Current Month</option>
              <option value="previous">Previous Month</option>
              <option value="all">All Time</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {monthFilter === 'custom' && (
            <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-1.5">
              <CalendarIcon className="w-4 h-4 text-muted-foreground" />
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-transparent text-xs text-foreground focus:outline-none"
              />
              <span className="text-muted-foreground text-xs">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-transparent text-xs text-foreground focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Total Credit</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300 mt-3 font-mono">
            ₹ {totalCredit.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-emerald-700/70 dark:text-emerald-400/70 mt-1">
            {credits.length} {credits.length === 1 ? 'credit entry' : 'credit entries'} • {creditReasons.length} {creditReasons.length === 1 ? 'source' : 'sources'}
          </p>
        </div>

        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-red-700 dark:text-red-400">Total Debit</span>
            <div className="w-9 h-9 rounded-xl bg-red-500/20 flex items-center justify-center text-red-600 dark:text-red-400">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <p className="text-3xl font-bold text-red-700 dark:text-red-300 mt-3 font-mono">
            ₹ {totalDebit.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-red-700/70 dark:text-red-400/70 mt-1">
            {debits.length} {debits.length === 1 ? 'debit entry' : 'debit entries'} • {debitReasons.length} {debitReasons.length === 1 ? 'category' : 'categories'}
          </p>
        </div>

        <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-blue-700 dark:text-blue-400">Net (Credit − Debit)</span>
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className={`text-3xl font-bold mt-3 font-mono ${netDifference >= 0 ? 'text-blue-700 dark:text-blue-300' : 'text-red-600 dark:text-red-400'}`}>
            {netDifference >= 0 ? '₹ ' : '-₹ '}
            {Math.abs(netDifference).toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-blue-700/70 dark:text-blue-400/70 mt-1">
            {totalCredit > 0
              ? `${((totalDebit / totalCredit) * 100).toFixed(1)}% of credits spent`
              : 'No credits recorded in this period'}
          </p>
        </div>
      </div>

      {/* Pie Charts: Credit vs Debit & Category Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Credit vs Debit Pie Chart */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-foreground mb-1">Credit vs Debit</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Overall incoming vs outgoing share
          </p>
          {totalCredit === 0 && totalDebit === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">No data for this period.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie
                    data={[
                      { name: 'Total Credit', value: totalCredit },
                      { name: 'Total Debit', value: totalDebit }
                    ]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    <Cell fill="#10b981" />
                    <Cell fill="#ef4444" />
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => {
                      const num = Number(value) || 0;
                      const sum = totalCredit + totalDebit;
                      const pct = sum > 0 ? ((num / sum) * 100).toFixed(1) : '0.0';
                      return [`₹ ${num.toLocaleString('en-IN')} (${pct}%)`, 'Amount'];
                    }}
                  />
                  <Legend verticalAlign="bottom" height={32} />
                </RechartsPieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Credit Reasons Pie Chart */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-foreground mb-1">Credit Reasons (%)</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Incoming breakdown by source
          </p>
          {creditReasons.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">No credits for this period.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie
                    data={creditReasons.map((r) => ({ name: r.reason, value: r.amount, pct: r.percentage }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {creditReasons.map((r, idx) => (
                      <Cell key={r.reason} fill={CREDIT_COLORS[idx % CREDIT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => {
                      const num = Number(value) || 0;
                      const pct = totalCredit > 0 ? ((num / totalCredit) * 100).toFixed(1) : '0.0';
                      return [`₹ ${num.toLocaleString('en-IN')} (${pct}%)`, 'Credit'];
                    }}
                  />
                  <Legend verticalAlign="bottom" height={32} />
                </RechartsPieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Debit Reasons Pie Chart */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-foreground mb-1">Debit Reasons (%)</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Expense breakdown by category
          </p>
          {debitReasons.length === 0 ? (
            <p className="text-sm text-muted-foreground py-16 text-center">No debits for this period.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie
                    data={debitReasons.map((r) => ({ name: r.reason, value: r.amount, pct: r.percentage }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {debitReasons.map((r, idx) => (
                      <Cell key={r.reason} fill={DEBIT_COLORS[idx % DEBIT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => {
                      const num = Number(value) || 0;
                      const pct = totalDebit > 0 ? ((num / totalDebit) * 100).toFixed(1) : '0.0';
                      return [`₹ ${num.toLocaleString('en-IN')} (${pct}%)`, 'Debit'];
                    }}
                  />
                  <Legend verticalAlign="bottom" height={32} />
                </RechartsPieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Reason Percentage Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Credit Reasons */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <PieChart className="w-5 h-5 text-emerald-500" />
                Reasons for Credits
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Share of total incoming funds by source
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              100% = ₹ {totalCredit.toLocaleString('en-IN')}
            </span>
          </div>

          {creditReasons.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No credits found for this period.</p>
          ) : (
            <div className="space-y-4">
              {creditReasons.map((item) => (
                <div key={item.reason} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-foreground truncate">{item.reason}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        ({item.count}x)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        ₹ {item.amount.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 w-16 text-right">
                        {item.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Debit Reasons */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <PieChart className="w-5 h-5 text-red-500" />
                Reasons for Debits
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Percentage spent per expense category (e.g. Ads, Salary, Hosting)
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
              100% = ₹ {totalDebit.toLocaleString('en-IN')}
            </span>
          </div>

          {debitReasons.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No debits found for this period.</p>
          ) : (
            <div className="space-y-4">
              {debitReasons.map((item) => (
                <div key={item.reason} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-foreground truncate">{item.reason}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        ({item.count}x)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono">
                      <span className="font-bold text-red-600 dark:text-red-400">
                        ₹ {item.amount.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-red-500/10 text-red-700 dark:text-red-300 w-16 text-right">
                        {item.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-red-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Credit List & Debit List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Credit List */}
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-emerald-500/5">
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-emerald-500" />
              Credit List ({credits.length})
            </h3>
            <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400">
              ₹ {totalCredit.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            {credits.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">No credit transactions.</p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-secondary/50 text-xs uppercase text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Reason</th>
                    <th className="px-5 py-3 font-semibold text-right">Share</th>
                    <th className="px-5 py-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {credits.map((item) => {
                    const share = totalCredit > 0 ? (item.amount / totalCredit) * 100 : 0;
                    return (
                      <tr key={item.id} className="hover:bg-secondary/30 transition-colors">
                        <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="px-5 py-3 font-medium text-foreground">{item.name}</td>
                        <td className="px-5 py-3 text-right text-xs text-muted-foreground font-mono">
                          {share.toFixed(1)}%
                        </td>
                        <td className="px-5 py-3 text-right font-bold font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          + ₹ {item.amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Debit List */}
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-red-500/5">
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-red-500" />
              Debit List ({debits.length})
            </h3>
            <span className="text-sm font-bold font-mono text-red-600 dark:text-red-400">
              ₹ {totalDebit.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            {debits.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">No debit transactions.</p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-secondary/50 text-xs uppercase text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Reason</th>
                    <th className="px-5 py-3 font-semibold text-right">Share</th>
                    <th className="px-5 py-3 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {debits.map((item) => {
                    const share = totalDebit > 0 ? (item.amount / totalDebit) * 100 : 0;
                    return (
                      <tr key={item.id} className="hover:bg-secondary/30 transition-colors">
                        <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="px-5 py-3 font-medium text-foreground">{item.name}</td>
                        <td className="px-5 py-3 text-right text-xs text-muted-foreground font-mono">
                          {share.toFixed(1)}%
                        </td>
                        <td className="px-5 py-3 text-right font-bold font-mono text-red-600 dark:text-red-400 whitespace-nowrap">
                          - ₹ {item.amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
