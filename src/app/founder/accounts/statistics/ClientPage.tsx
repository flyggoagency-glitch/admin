"use client";

import { useState, useEffect, useMemo } from 'react';
import { auth, db } from '@/lib/firebase';
import { collection, query, getDocs, doc, getDoc, orderBy } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { Loader2, TrendingUp, TrendingDown, Landmark, BarChart2, CalendarDays, Scale, X, Briefcase } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';

export default function StatisticsPage() {
    const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [openingBalance, setOpeningBalance] = useState(0);
    const [totalPending, setTotalPending] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showProfitLossModal, setShowProfitLossModal] = useState(false);

    const fetchData = async (user: any) => {
        try {
            // Pending Projects & Project List
            const projectsSnap = await getDocs(collection(db, 'projects'));
            let pendingSum = 0;
            const projList: any[] = [];
            projectsSnap.forEach(docSnap => {
                const data = docSnap.data();
                projList.push({ id: docSnap.id, ...data });
                const total = Number(data.totalAmount) || 0;
                const advance = Number(data.advanceAmount) || 0;
                pendingSum += Math.max(0, total - advance);
            });
            setProjects(projList);
            setTotalPending(pendingSum);

            // User Settings (Opening Balance)
            const userSnap = await getDoc(doc(db, 'users', user.uid));
            if (userSnap.exists() && typeof userSnap.data().bankOpeningBalance === 'number') {
                setOpeningBalance(userSnap.data().bankOpeningBalance);
            }

            // Ledger Entries
            const q = query(collection(db, 'users', user.uid, 'accounts_ledger'), orderBy('createdAt', 'asc'));
            const ledgerSnap = await getDocs(q);
            const le: any[] = [];
            ledgerSnap.forEach(docSnap => {
                le.push({ id: docSnap.id, ...docSnap.data() });
            });
            setLedgerEntries(le);
        } catch (error) {
            console.error("Error fetching Statistics data", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) {
                fetchData(user);
            } else {
                setLoading(false);
            }
        });
        return () => unsubscribe();
    }, []);

    // Calculations
    const stats = useMemo(() => {
        const now = new Date();
        const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();

        let currentBankBalance = openingBalance;
        let prevMonthEndBankBalance = openingBalance;
        
        let currentMonthNet = 0;
        let prevMonthNet = 0;
        let currentMonthCredited = 0;
        let currentMonthSpent = 0;

        const chartData: any[] = [];
        chartData.push({ date: 'Start', balance: openingBalance });

        const monthlyNetMap: Record<string, { rawMonth: string, displayMonth: string, netBalance: number, closingBankBalance: number }> = {};

        ledgerEntries.forEach(data => {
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
            } else if (data.type === 'bank_adj_credit') {
                isCredit = true;
                isBankAdj = true;
                amount = Number(data.amount) || 0;
            } else if (data.type === 'bank_adj_debit') {
                isDebit = true;
                isBankAdj = true;
                amount = Number(data.amount) || 0;
            } else if (data.type === 'Project Assigned' && data.advanceAmount > 0) {
                isCredit = true;
                amount = Number(data.advanceAmount) || 0;
            }

            const timestamp = data.createdAt;
            const d = new Date(timestamp);
            const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const displayMonth = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });

            if (!monthlyNetMap[monthKey]) {
                monthlyNetMap[monthKey] = { rawMonth: monthKey, displayMonth, netBalance: 0, closingBankBalance: currentBankBalance };
            }

            // Running Bank Balance
            if (isCredit) {
                currentBankBalance += amount;
                if (timestamp < currentMonthStart) prevMonthEndBankBalance += amount;
            }
            if (isDebit) {
                currentBankBalance -= amount;
                if (timestamp < currentMonthStart) prevMonthEndBankBalance -= amount;
            }
            monthlyNetMap[monthKey].closingBankBalance = currentBankBalance;

            // Monthly Net Balances (exclude bank adjustments for accurate net performance)
            if (!isBankAdj) {
                if (timestamp >= currentMonthStart) {
                    if (isCredit) {
                        currentMonthNet += amount;
                        currentMonthCredited += amount;
                    }
                    if (isDebit) {
                        currentMonthNet -= amount;
                        currentMonthSpent += amount;
                    }
                } else if (timestamp >= prevMonthStart && timestamp < currentMonthStart) {
                    if (isCredit) prevMonthNet += amount;
                    if (isDebit) prevMonthNet -= amount;
                }
                
                // Track for all months chart
                if (isCredit) monthlyNetMap[monthKey].netBalance += amount;
                if (isDebit) monthlyNetMap[monthKey].netBalance -= amount;
            }

            // Only add data points that affect the balance
            if (isCredit || isDebit) {
                const dateStr = new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                chartData.push({
                    date: dateStr,
                    balance: currentBankBalance
                });
            }
        });

        const monthlyChartData = Object.values(monthlyNetMap).sort((a, b) => a.rawMonth.localeCompare(b.rawMonth));

        const formatLastDayOfMonth = (rawMonth: string) => {
            const [yStr, mStr] = rawMonth.split('-');
            const y = Number(yStr);
            const m = Number(mStr);
            const lastDate = new Date(y, m, 0);
            const day = lastDate.getDate();
            const mon = lastDate.toLocaleString('en-US', { month: 'short' });
            const yr = String(y).slice(-2);
            return `${day} ${mon} ${yr}`;
        };

        const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const expectedMap: Record<string, { rawMonth: string, displayMonth: string, expectedBankBalance: number }> = {};
        Object.values(monthlyNetMap).forEach(m => {
            expectedMap[m.rawMonth] = {
                rawMonth: m.rawMonth,
                displayMonth: formatLastDayOfMonth(m.rawMonth),
                expectedBankBalance: m.rawMonth === currentMonthKey
                    ? currentBankBalance + totalPending
                    : m.closingBankBalance
            };
        });
        if (!expectedMap[currentMonthKey]) {
            expectedMap[currentMonthKey] = {
                rawMonth: currentMonthKey,
                displayMonth: formatLastDayOfMonth(currentMonthKey),
                expectedBankBalance: currentBankBalance + totalPending
            };
        }
        const monthlyExpectedChartData = Object.values(expectedMap).sort((a, b) => a.rawMonth.localeCompare(b.rawMonth));

        // Monthly Project Taken (Sum of totalAmount) & Current Month Total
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

        let currentMonthProjectTotal = 0;
        const monthlyProjectMap: Record<string, { rawMonth: string, displayMonth: string, totalProjectCost: number, projectCount: number }> = {};
        Object.values(monthlyNetMap).forEach(m => {
            monthlyProjectMap[m.rawMonth] = {
                rawMonth: m.rawMonth,
                displayMonth: m.displayMonth,
                totalProjectCost: 0,
                projectCount: 0
            };
        });
        if (!monthlyProjectMap[currentMonthKey]) {
            monthlyProjectMap[currentMonthKey] = {
                rawMonth: currentMonthKey,
                displayMonth: now.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
                totalProjectCost: 0,
                projectCount: 0
            };
        }

        projects.forEach(p => {
            const cost = Number(p.totalAmount) || 0;
            const ms = toMs(p.createdAt) ?? now.getTime();
            if (ms >= currentMonthStart) {
                currentMonthProjectTotal += cost;
            }
            const pd = new Date(ms);
            const pKey = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`;
            const pDisplay = pd.toLocaleString('en-US', { month: 'short', year: '2-digit' });
            if (!monthlyProjectMap[pKey]) {
                monthlyProjectMap[pKey] = {
                    rawMonth: pKey,
                    displayMonth: pDisplay,
                    totalProjectCost: 0,
                    projectCount: 0
                };
            }
            monthlyProjectMap[pKey].totalProjectCost += cost;
            monthlyProjectMap[pKey].projectCount += 1;
        });

        const monthlyProjectChartData = Object.values(monthlyProjectMap).sort((a, b) => a.rawMonth.localeCompare(b.rawMonth));

        const bankImprovement = currentBankBalance - prevMonthEndBankBalance;
        const bankImprovementPercent = prevMonthEndBankBalance === 0 ? 0 : (bankImprovement / Math.abs(prevMonthEndBankBalance)) * 100;
        
        const netImprovement = currentMonthNet - prevMonthNet;
        const netImprovementPercent = prevMonthNet === 0 ? 0 : (netImprovement / Math.abs(prevMonthNet)) * 100;

        return {
            chartData,
            monthlyChartData,
            monthlyExpectedChartData,
            monthlyProjectChartData,
            totalPending,
            currentBankBalance,
            prevMonthEndBankBalance,
            bankImprovement,
            bankImprovementPercent,
            currentMonthNet,
            prevMonthNet,
            currentMonthCredited,
            currentMonthSpent,
            currentMonthProjectTotal,
            netImprovement,
            netImprovementPercent,
            currentMonthName: now.toLocaleString('default', { month: 'long' }),
            prevMonthName: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleString('default', { month: 'long' })
        };
    }, [ledgerEntries, projects, openingBalance, totalPending]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Statistics & Performance</h1>
                    <p className="text-muted-foreground mt-1">Analyze your financial improvement between {stats.prevMonthName} and {stats.currentMonthName}.</p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowProfitLossModal(true)}
                    className="bg-foreground text-background hover:opacity-90 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-sm transition-opacity cursor-pointer"
                >
                    <Scale className="w-4 h-4" />
                    Profit / Loss
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Monthly Net Balance Comparison */}
                <motion.div 
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                    className="bg-card border border-border rounded-2xl p-6 shadow-sm"
                >
                    <div className="flex items-center gap-2 mb-6">
                        <BarChart2 className="w-5 h-5 text-indigo-500" />
                        <h2 className="text-lg font-bold">Monthly Net Balance</h2>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-6">
                        <div className="p-4 bg-secondary/50 rounded-xl">
                            <p className="text-sm text-muted-foreground mb-1 font-medium">{stats.prevMonthName} (Last Month)</p>
                            <p className="text-xl font-bold text-foreground">₹ {stats.prevMonthNet.toLocaleString('en-IN')}</p>
                        </div>
                        <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                            <p className="text-sm text-indigo-600/80 mb-1 font-medium">{stats.currentMonthName} (This Month)</p>
                            <p className="text-xl font-bold text-indigo-700">₹ {stats.currentMonthNet.toLocaleString('en-IN')}</p>
                        </div>
                    </div>

                    <div className={`p-4 rounded-xl flex items-center justify-between ${stats.netImprovement >= 0 ? 'bg-emerald-50 border border-emerald-100' : 'bg-red-50 border border-red-100'}`}>
                        <div>
                            <p className={`text-sm font-semibold ${stats.netImprovement >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                {stats.netImprovement >= 0 ? 'Improvement' : 'Decline'}
                            </p>
                            <p className={`text-2xl font-bold mt-1 ${stats.netImprovement >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {stats.netImprovement > 0 ? '+' : ''}₹ {stats.netImprovement.toLocaleString('en-IN')}
                            </p>
                        </div>
                        <div className={`flex items-center gap-1 font-bold text-lg ${stats.netImprovement >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {stats.netImprovement >= 0 ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
                            {stats.netImprovementPercent.toFixed(1)}%
                        </div>
                    </div>
                </motion.div>

                {/* Bank Balance Comparison */}
                <motion.div 
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                    className="bg-card border border-border rounded-2xl p-6 shadow-sm"
                >
                    <div className="flex items-center gap-2 mb-6">
                        <Landmark className="w-5 h-5 text-amber-500" />
                        <h2 className="text-lg font-bold">Total Bank Balance</h2>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-6">
                        <div className="p-4 bg-secondary/50 rounded-xl">
                            <p className="text-sm text-muted-foreground mb-1 font-medium">End of {stats.prevMonthName}</p>
                            <p className="text-xl font-bold text-foreground">₹ {stats.prevMonthEndBankBalance.toLocaleString('en-IN')}</p>
                        </div>
                        <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-xl">
                            <p className="text-sm text-amber-600/80 mb-1 font-medium">Current Balance</p>
                            <p className="text-xl font-bold text-amber-700">₹ {stats.currentBankBalance.toLocaleString('en-IN')}</p>
                        </div>
                    </div>

                    <div className={`p-4 rounded-xl flex items-center justify-between ${stats.bankImprovement >= 0 ? 'bg-emerald-50 border border-emerald-100' : 'bg-red-50 border border-red-100'}`}>
                        <div>
                            <p className={`text-sm font-semibold ${stats.bankImprovement >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                {stats.bankImprovement >= 0 ? 'Growth' : 'Reduction'}
                            </p>
                            <p className={`text-2xl font-bold mt-1 ${stats.bankImprovement >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {stats.bankImprovement > 0 ? '+' : ''}₹ {stats.bankImprovement.toLocaleString('en-IN')}
                            </p>
                        </div>
                        <div className={`flex items-center gap-1 font-bold text-lg ${stats.bankImprovement >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {stats.bankImprovement >= 0 ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
                            {stats.bankImprovementPercent.toFixed(1)}%
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Performance History Chart */}
            <motion.div 
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                className="bg-card border border-border rounded-2xl p-6 shadow-sm mt-6"
            >
                <div className="flex items-center gap-2 mb-6">
                    <TrendingUp className="w-5 h-5 text-emerald-500" />
                    <h2 className="text-lg font-bold">Complete Performance History</h2>
                </div>
                <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={stats.chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis 
                                dataKey="date" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                dy={10} 
                            />
                            <YAxis 
                                tickFormatter={(val) => `₹${(val/1000).toFixed(0)}k`} 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                width={60}
                            />
                            <Tooltip 
                                formatter={(value: any) => [`₹ ${Number(value).toLocaleString('en-IN')}`, 'Bank Balance']}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                cursor={{ stroke: '#10b981', strokeWidth: 1, strokeDasharray: '4 4' }}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="balance" 
                                stroke="#10b981" 
                                strokeWidth={3} 
                                fillOpacity={1} 
                                fill="url(#colorBalance)" 
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </motion.div>

            {/* Monthly Net Difference Chart */}
            <motion.div 
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
                className="bg-card border border-border rounded-2xl p-6 shadow-sm mt-6"
            >
                <div className="flex items-center gap-2 mb-6">
                    <BarChart2 className="w-5 h-5 text-indigo-500" />
                    <h2 className="text-lg font-bold">Monthly Net Difference</h2>
                </div>
                <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={stats.monthlyChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis 
                                dataKey="displayMonth" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                dy={10} 
                            />
                            <YAxis 
                                tickFormatter={(val) => `₹${(val/1000).toFixed(0)}k`} 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                width={60}
                            />
                            <Tooltip 
                                formatter={(value: any) => [`₹ ${Number(value).toLocaleString('en-IN')}`, 'Net Income']}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                cursor={{ stroke: '#e5e7eb', strokeWidth: 1, strokeDasharray: '4 4' }}
                            />
                            <Line 
                                type="monotone" 
                                dataKey="netBalance" 
                                stroke="#6366f1" 
                                strokeWidth={3}
                                activeDot={{ r: 6 }} 
                                dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }} 
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </motion.div>

            {/* Expected Bank Balance (With Pending) Chart */}
            <motion.div 
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
                className="bg-card border border-border rounded-2xl p-6 shadow-sm mt-6"
            >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                    <div className="flex items-center gap-2">
                        <Landmark className="w-5 h-5 text-emerald-500" />
                        <h2 className="text-lg font-bold">Expected Bank Balance (With Pending)</h2>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        Current: ₹ {stats.currentBankBalance.toLocaleString('en-IN')} + Pending: ₹ {stats.totalPending.toLocaleString('en-IN')} = ₹ {(stats.currentBankBalance + stats.totalPending).toLocaleString('en-IN')}
                    </span>
                </div>
                <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={stats.monthlyExpectedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis 
                                dataKey="displayMonth" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                dy={10} 
                            />
                            <YAxis 
                                tickFormatter={(val) => `₹${(val/1000).toFixed(0)}k`} 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                width={60}
                            />
                            <Tooltip 
                                formatter={(value: any) => [`₹ ${Number(value).toLocaleString('en-IN')}`, 'Expected Bank Balance']}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                cursor={{ stroke: '#e5e7eb', strokeWidth: 1, strokeDasharray: '4 4' }}
                            />
                            <Line 
                                type="monotone" 
                                dataKey="expectedBankBalance" 
                                stroke="#10b981" 
                                strokeWidth={3}
                                activeDot={{ r: 6 }} 
                                dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} 
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </motion.div>

            {/* Monthly Project Taken (Sum of Project Cost) Dot Chart */}
            <motion.div 
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
                className="bg-card border border-border rounded-2xl p-6 shadow-sm mt-6"
            >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                    <div className="flex items-center gap-2">
                        <Briefcase className="w-5 h-5 text-amber-500" />
                        <h2 className="text-lg font-bold">Monthly Project Taken (Total Project Cost)</h2>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        {stats.currentMonthName}: ₹ {stats.currentMonthProjectTotal.toLocaleString('en-IN')}
                    </span>
                </div>
                <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={stats.monthlyProjectChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis 
                                dataKey="displayMonth" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                dy={10} 
                            />
                            <YAxis 
                                tickFormatter={(val) => `₹${(val/1000).toFixed(0)}k`} 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#6b7280' }} 
                                width={60}
                            />
                            <Tooltip 
                                formatter={(value: any, _name: any, props: any) => [
                                    `₹ ${Number(value).toLocaleString('en-IN')} (${props?.payload?.projectCount || 0} projects)`,
                                    'Total Project Cost'
                                ]}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                cursor={{ stroke: '#e5e7eb', strokeWidth: 1, strokeDasharray: '4 4' }}
                            />
                            <Line 
                                type="monotone" 
                                dataKey="totalProjectCost" 
                                stroke="#f59e0b" 
                                strokeWidth={3}
                                activeDot={{ r: 7 }} 
                                dot={{ r: 5, fill: '#f59e0b', strokeWidth: 2, stroke: '#fff' }} 
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </motion.div>

            {/* Present Month Profit / Loss Modal */}
            <AnimatePresence>
                {showProfitLossModal && (
                    <div
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
                        onClick={() => setShowProfitLossModal(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 relative"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                onClick={() => setShowProfitLossModal(false)}
                                className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>

                            <div className="flex items-center gap-2.5 mb-1">
                                <Scale className="w-5 h-5 text-foreground" />
                                <h2 className="text-xl font-bold text-foreground">Profit / Loss</h2>
                            </div>
                            <p className="text-xs text-muted-foreground mb-5">
                                Summary for {stats.currentMonthName} (Present Month)
                            </p>

                            <div className="space-y-3">
                                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                                    <span className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                                        Total Amount Credited
                                    </span>
                                    <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                                        ₹ {stats.currentMonthCredited.toLocaleString('en-IN')}
                                    </span>
                                </div>

                                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-between">
                                    <span className="text-sm font-medium text-red-700 dark:text-red-300">
                                        Total Amount Spent
                                    </span>
                                    <span className="text-lg font-bold text-red-600 dark:text-red-400">
                                        ₹ {stats.currentMonthSpent.toLocaleString('en-IN')}
                                    </span>
                                </div>

                                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                                    <span className="text-sm font-medium text-amber-800 dark:text-amber-300">
                                        Total Project Taken (Project Cost)
                                    </span>
                                    <span className="text-lg font-bold text-amber-600 dark:text-amber-400">
                                        ₹ {stats.currentMonthProjectTotal.toLocaleString('en-IN')}
                                    </span>
                                </div>

                                <div className="pt-2 border-t border-border flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground font-medium">Net (Credited − Spent)</span>
                                    <span className={`font-bold ${stats.currentMonthCredited - stats.currentMonthSpent >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                        {stats.currentMonthCredited - stats.currentMonthSpent >= 0 ? '+' : ''}
                                        ₹ {(stats.currentMonthCredited - stats.currentMonthSpent).toLocaleString('en-IN')}
                                    </span>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
