"use client";

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { ArrowLeft, Loader2, Scale, TrendingUp, TrendingDown, Briefcase } from 'lucide-react';
import { motion } from 'framer-motion';

const toMs = (val: unknown): number | null => {
  if (!val) return null;
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

export default function ProfitLossPage() {
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setLoading(false);
        return;
      }
      try {
        const [projectsSnap, ledgerSnap] = await Promise.all([
          getDocs(collection(db, 'projects')),
          getDocs(query(collection(db, 'users', user.uid, 'accounts_ledger'), orderBy('createdAt', 'asc')))
        ]);

        const projList: any[] = [];
        projectsSnap.forEach((d) => projList.push({ id: d.id, ...d.data() }));
        setProjects(projList);

        const le: any[] = [];
        ledgerSnap.forEach((d) => le.push({ id: d.id, ...d.data() }));
        setLedgerEntries(le);
      } catch (error) {
        console.error('Error loading Profit / Loss data:', error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const summary = useMemo(() => {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let totalCredited = 0;
    let totalSpent = 0;

    ledgerEntries.forEach((data) => {
      const timestamp = Number(data.createdAt) || 0;
      if (timestamp < currentMonthStart) return;

      let isCredit = false;
      let isDebit = false;
      let isBankAdj = false;
      let amount = 0;

      if (data.type === 'credit') {
        isCredit = true;
        amount = Number(data.amount) || 0;
        if (data.name === 'Bank Reconciliation Adjustment') isBankAdj = true;
      } else if (data.type === 'debit') {
        isDebit = true;
        amount = Number(data.amount) || 0;
        if (data.name === 'Bank Reconciliation Adjustment') isBankAdj = true;
      } else if (data.type === 'bank_adj_credit' || data.type === 'bank_adj_debit') {
        isBankAdj = true;
      } else if (data.type === 'Project Assigned' && data.advanceAmount > 0) {
        isCredit = true;
        amount = Number(data.advanceAmount) || 0;
      }

      if (!isBankAdj) {
        if (isCredit) totalCredited += amount;
        if (isDebit) totalSpent += amount;
      }
    });

    const monthProjects = projects.filter((p) => {
      const ms = toMs(p.createdAt);
      return ms !== null && ms >= currentMonthStart;
    });

    const totalProjectTaken = monthProjects.reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0);
    const netCash = totalCredited - totalSpent;

    return {
      currentMonthName: now.toLocaleString('default', { month: 'long', year: 'numeric' }),
      totalCredited,
      totalSpent,
      totalProjectTaken,
      netCash,
      monthProjects
    };
  }, [ledgerEntries, projects]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/founder/accounts/statistics"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Statistics
          </Link>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Scale className="w-7 h-7" />
            Profit / Loss
          </h1>
          <p className="text-muted-foreground mt-1">
            Summary for {summary.currentMonthName} (Present Month)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 shadow-sm"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              Total Amount Credited
            </span>
            <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            ₹ {summary.totalCredited.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            All credits recorded this month
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 shadow-sm"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-red-700 dark:text-red-300">
              Total Amount Spent
            </span>
            <TrendingDown className="w-5 h-5 text-red-600 dark:text-red-400" />
          </div>
          <p className="text-3xl font-bold text-red-600 dark:text-red-400">
            ₹ {summary.totalSpent.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            All debits/expenses recorded this month
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-6 shadow-sm"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              Total Project Taken
            </span>
            <Briefcase className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">
            ₹ {summary.totalProjectTaken.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Sum of project cost ({summary.monthProjects.length} projects this month)
          </p>
        </motion.div>
      </div>

      <div className={`rounded-2xl p-6 border flex flex-wrap items-center justify-between gap-4 ${
        summary.netCash >= 0
          ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
          : 'bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-800/50'
      }`}>
        <div>
          <p className="text-sm font-semibold text-foreground">Net (Credited − Spent)</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Present month cash flow difference
          </p>
        </div>
        <p className={`text-2xl font-bold ${summary.netCash >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
          {summary.netCash >= 0 ? '+' : ''}₹ {summary.netCash.toLocaleString('en-IN')}
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground">
            Projects Taken in {summary.currentMonthName}
          </h2>
          <span className="text-xs font-semibold text-muted-foreground">
            {summary.monthProjects.length} {summary.monthProjects.length === 1 ? 'project' : 'projects'}
          </span>
        </div>
        {summary.monthProjects.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No projects recorded for {summary.currentMonthName} yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {summary.monthProjects.map((proj) => (
              <div key={proj.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{proj.name || 'Untitled Project'}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    Assignee: {proj.assignee || 'Unassigned'} • Status: {proj.status || 'Assigned'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-foreground">
                    ₹ {(Number(proj.totalAmount) || 0).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Advance: ₹ {(Number(proj.advanceAmount) || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
