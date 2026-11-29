"use client";

import { useState, useEffect, useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { db, auth } from '@/lib/firebase';
import { collection, query, onSnapshot, doc, updateDoc, serverTimestamp, addDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { Check, X, Loader2, PhoneCall, RefreshCw, Trash2, BarChart3, TrendingUp, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useModal } from '@/components/CustomModalProvider';

interface Lead {
  id: string;
  name: string;
  phone: string;
  status: string;
  notes?: string;
  followUpDate?: string;
  createdBy: string;
  createdAt: any;
  completedAt?: any;
}

export default function FounderTelecallerPage() {
  const { showAlert, showConfirm } = useModal();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedTelecaller, setSelectedTelecaller] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('active');
  const [showStatistics, setShowStatistics] = useState<boolean>(false);
  const [showConverted, setShowConverted] = useState<boolean>(false);
  const [convertedMonth, setConvertedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [statsPeriod, setStatsPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [registeredTelecallers, setRegisteredTelecallers] = useState<{ email: string; name: string }[]>([]);

  useEffect(() => {
    setLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      
      getDocs(collection(db, 'team_members'))
        .then((teamSnap) => {
          const list = teamSnap.docs
            .map((d) => d.data())
            .filter((d) => {
              const role = (d.role || '').trim().toLowerCase();
              const status = (d.status || 'Active').trim().toLowerCase();
              return role === 'telecaller' && d.email && status !== 'suspended' && status !== 'blocked' && status !== 'inactive';
            })
            .map((d) => ({
              email: String(d.email).trim(),
              name: String(d.name || d.displayName || d.email).trim()
            }));
          setRegisteredTelecallers(list);
        })
        .catch(() => {});

      const q = query(collection(db, 'leads'));
      
      const unsubscribeLeads = onSnapshot(q, (snapshot) => {
        const fetched: Lead[] = [];
        snapshot.forEach((doc) => {
          fetched.push({ id: doc.id, ...doc.data() } as Lead);
        });
        fetched.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setLeads(fetched);
        setLoading(false);
        setIsRefreshing(false);
      }, (error) => {
        console.error("Error fetching leads:", error);
        setLoading(false);
        setIsRefreshing(false);
      });
      
      return () => unsubscribeLeads();
    });

    return () => unsubscribeAuth();
  }, [refreshTrigger]);

  const handleDeleteLead = async (leadId: string) => {
    const ok = await showConfirm({
      title: "Delete Lead",
      message: "Are you sure you want to delete this lead? This cannot be undone.",
      confirmText: "Delete",
      isDestructive: true
    });
    if (ok) {
      try {
        await deleteDoc(doc(db, 'leads', leadId));
      } catch (error) {
        console.error("Error deleting lead:", error);
        await showAlert({
          title: "Delete Failed",
          message: "Failed to delete lead.",
          type: "error"
        });
      }
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setRefreshTrigger(prev => prev + 1);
  };

  const handleApprove = async (leadId: string) => {
    try {
      await updateDoc(doc(db, 'leads', leadId), {
        status: 'Converted',
        completedAt: serverTimestamp() // Set timestamp when actually converted
      });

      if (auth.currentUser && auth.currentUser.uid) {
        const lead = leads.find(l => l.id === leadId);
        if (lead && lead.createdBy) {
          const roomId = `${auth.currentUser.uid}_${lead.createdBy}`;
          await addDoc(collection(db, 'team_messages'), {
            text: `✅ Great news! I have approved your conversion for lead: **${lead.name}** (${lead.phone}). Keep up the great work! 🎉`,
            uid: auth.currentUser.uid,
            roomId: roomId,
            createdAt: serverTimestamp(),
            senderName: auth.currentUser.displayName || 'Founder',
            senderRole: 'Founder',
            senderPicUrl: auth.currentUser.photoURL || '', read: false
          });
        }
      }
    } catch (err) {
      console.error("Error approving conversion:", err);
    }
  };

  const handleReject = async (leadId: string) => {
    try {
      await updateDoc(doc(db, 'leads', leadId), {
        status: 'Follow-up' // Revert it to follow-up or interested
      });

      if (auth.currentUser && auth.currentUser.uid) {
        const lead = leads.find(l => l.id === leadId);
        if (lead && lead.createdBy) {
          const roomId = `${auth.currentUser.uid}_${lead.createdBy}`;
          await addDoc(collection(db, 'team_messages'), {
            text: `❌ I have rejected the conversion for lead: **${lead.name}** (${lead.phone}). Please follow up further.`,
            uid: auth.currentUser.uid,
            roomId: roomId,
            createdAt: serverTimestamp(),
            senderName: auth.currentUser.displayName || 'Founder',
            senderRole: 'Founder',
            senderPicUrl: auth.currentUser.photoURL || '', read: false
          });
        }
      }
    } catch (err) {
      console.error("Error rejecting conversion:", err);
    }
  };

  // Compute unique telecallers for the filter dropdown
  const telecallers = registeredTelecallers;
  const getTelecallerName = (email: string) => {
    const match = telecallers.find(t => t.email.toLowerCase() === (email || '').trim().toLowerCase());
    return match ? match.name : email;
  };

  const activeTelecallerEmails = new Set(telecallers.map(t => t.email.toLowerCase()));
  const activeLeads = telecallers.length > 0
    ? leads.filter(l => activeTelecallerEmails.has((l.createdBy || '').trim().toLowerCase()))
    : leads;

  const filteredLeads = selectedTelecaller === 'all'
    ? activeLeads 
    : leads.filter(l => (l.createdBy || '').trim().toLowerCase() === selectedTelecaller.toLowerCase());

  const pendingLeads = filteredLeads.filter(l => l.status === 'Pending Conversion');

  const conversionStats = useMemo(() => {
    const toDateObj = (ts: any): Date | null => {
      if (!ts) return null;
      if (typeof ts.toDate === 'function') return ts.toDate();
      if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
      if (typeof ts === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(ts.trim())) {
        const [dd, mm, yyyy] = ts.trim().split('/').map(Number);
        return new Date(yyyy, mm - 1, dd);
      }
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const totalLeadsCount = filteredLeads.length;
    const convertedLeads = filteredLeads.filter(l => l.status === 'Converted');
    const convertedCount = convertedLeads.length;
    const overallRate = totalLeadsCount > 0 ? Math.round((convertedCount / totalLeadsCount) * 100) : 0;

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthShort = now.toLocaleDateString('en-US', { month: 'short' });

    const chartData: { label: string; tooltipLabel: string; converted: number; total: number }[] = [];

    if (statsPeriod === 'daily') {
      for (let day = 1; day <= daysInMonth; day++) {
        const dayTotal = filteredLeads.filter(l => {
          const cd = toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === month && cd.getDate() === day;
        }).length;
        const dayConverted = convertedLeads.filter(l => {
          const cd = toDateObj(l.completedAt) || toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === month && cd.getDate() === day;
        }).length;
        chartData.push({
          label: String(day),
          tooltipLabel: `${monthShort} ${day}, ${year}`,
          converted: dayConverted,
          total: dayTotal
        });
      }
    } else if (statsPeriod === 'weekly') {
      const totalWeeks = Math.ceil(daysInMonth / 7);
      for (let w = 1; w <= totalWeeks; w++) {
        const startDay = (w - 1) * 7 + 1;
        const endDay = Math.min(w * 7, daysInMonth);
        const weekTotal = filteredLeads.filter(l => {
          const cd = toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === month && cd.getDate() >= startDay && cd.getDate() <= endDay;
        }).length;
        const weekConverted = convertedLeads.filter(l => {
          const cd = toDateObj(l.completedAt) || toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === month && cd.getDate() >= startDay && cd.getDate() <= endDay;
        }).length;
        chartData.push({
          label: `Week ${w}`,
          tooltipLabel: `Week ${w} (${monthShort} ${startDay}–${endDay})`,
          converted: weekConverted,
          total: weekTotal
        });
      }
    } else {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let m = 0; m < 12; m++) {
        const monthTotal = filteredLeads.filter(l => {
          const cd = toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === m;
        }).length;
        const monthConverted = convertedLeads.filter(l => {
          const cd = toDateObj(l.completedAt) || toDateObj(l.createdAt);
          return cd && cd.getFullYear() === year && cd.getMonth() === m;
        }).length;
        chartData.push({
          label: monthNames[m],
          tooltipLabel: `${monthNames[m]} ${year}`,
          converted: monthConverted,
          total: monthTotal
        });
      }
    }

    return {
      totalLeadsCount,
      convertedCount,
      overallRate,
      chartData
    };
  }, [filteredLeads, statsPeriod]);
  let otherLeads = filteredLeads.filter(l => l.status !== 'Pending Conversion');

  // Apply status filter for the main tracker
  if (selectedStatus === 'active') {
    otherLeads = otherLeads.filter(l => l.status !== 'Converted');
  } else if (selectedStatus !== 'all') {
    otherLeads = otherLeads.filter(l => l.status === selectedStatus);
  }

  const formatToDDMMYYYY = (dateObj: Date) => {
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yyyy = dateObj.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const monthlyConvertedData = useMemo(() => {
    const [yearStr, monthStr] = convertedMonth.split('-');
    const targetYear = Number(yearStr);
    const targetMonth = Number(monthStr) - 1;

    const toDateObj = (ts: any): Date | null => {
      if (!ts) return null;
      if (typeof ts.toDate === 'function') return ts.toDate();
      if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
      if (typeof ts === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(ts.trim())) {
        const [dd, mm, yyyy] = ts.trim().split('/').map(Number);
        return new Date(yyyy, mm - 1, dd);
      }
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const convertedInMonth = filteredLeads.filter((l) => {
      if (l.status !== 'Converted') return false;
      const d = toDateObj(l.completedAt) || toDateObj(l.createdAt);
      return d && d.getFullYear() === targetYear && d.getMonth() === targetMonth;
    });

    const summaryMap = new Map<string, { email: string; name: string; count: number }>();

    const relevantTelecallers = selectedTelecaller === 'all'
      ? telecallers
      : telecallers.filter(t => t.email.toLowerCase() === selectedTelecaller.toLowerCase());

    relevantTelecallers.forEach(t => {
      summaryMap.set(t.email.toLowerCase(), {
        email: t.email,
        name: t.name,
        count: 0
      });
    });

    convertedInMonth.forEach((l) => {
      const email = (l.createdBy || '').trim();
      const norm = email.toLowerCase();
      if (!norm) return;
      const existing = summaryMap.get(norm) || {
        email,
        name: getTelecallerName(email),
        count: 0
      };
      existing.count += 1;
      summaryMap.set(norm, existing);
    });

    const byTelecaller = Array.from(summaryMap.values()).sort((a, b) => b.count - a.count);

    return {
      convertedInMonth,
      byTelecaller
    };
  }, [filteredLeads, convertedMonth, telecallers, selectedTelecaller]);
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Telecaller Overview</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Monitor telecaller leads and manage conversion approvals.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setShowConverted(prev => !prev)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors border cursor-pointer ${
              showConverted
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-secondary text-secondary-foreground border-border hover:bg-secondary/80'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Converted
          </button>
          <button
            type="button"
            onClick={() => setShowStatistics(prev => !prev)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors border cursor-pointer ${
              showStatistics
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-secondary text-secondary-foreground border-border hover:bg-secondary/80'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Statistics
          </button>
          <select
            value={selectedTelecaller}
            onChange={(e) => setSelectedTelecaller(e.target.value)}
            className="px-3 py-2 bg-background border border-border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring transition-all appearance-none"
          >
            <option value="all">All Telecallers</option>
            {telecallers.map(t => (
              <option key={t.email} value={t.email}>{t.name}</option>
            ))}
          </select>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-3 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:bg-secondary/80 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showStatistics && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    Conversion Statistics
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {statsPeriod === 'daily' ? 'Daily conversion count' : statsPeriod === 'weekly' ? 'Weekly conversion count' : 'Monthly conversion count'}
                    {selectedTelecaller !== 'all' ? ` • ${getTelecallerName(selectedTelecaller)}` : ' • All Telecallers'}
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <select
                    value={selectedTelecaller}
                    onChange={(e) => setSelectedTelecaller(e.target.value)}
                    className="px-3 py-1.5 bg-background border border-border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">All Telecallers</option>
                    {telecallers.map(t => (
                      <option key={t.email} value={t.email}>{t.name}</option>
                    ))}
                  </select>

                  <div className="flex items-center bg-secondary/70 p-1 rounded-lg border border-border">
                    {(['daily', 'weekly', 'monthly'] as const).map((period) => (
                      <button
                        key={period}
                        type="button"
                        onClick={() => setStatsPeriod(period)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer capitalize ${
                          statsPeriod === period
                            ? 'bg-background text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-secondary/40 border border-border rounded-lg p-3.5">
                  <div className="text-xs text-muted-foreground font-medium">Total Leads</div>
                  <div className="text-2xl font-bold text-foreground mt-0.5">{conversionStats.totalLeadsCount}</div>
                </div>
                <div className="bg-secondary/40 border border-border rounded-lg p-3.5">
                  <div className="text-xs text-muted-foreground font-medium">Converted Leads</div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{conversionStats.convertedCount}</div>
                </div>
                <div className="bg-secondary/40 border border-border rounded-lg p-3.5">
                  <div className="text-xs text-muted-foreground font-medium">Overall Conversion Rate</div>
                  <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-0.5">{conversionStats.overallRate}%</div>
                </div>
              </div>

              <div className="w-full h-[280px] min-w-0">
                {conversionStats.chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                    No lead activity recorded for this selection yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={conversionStats.chartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const point = payload[0].payload as { label: string; tooltipLabel: string; converted: number; total: number };
                          return (
                            <div className="bg-popover text-popover-foreground border border-border rounded-lg px-3 py-2 shadow-md text-xs space-y-1">
                              <div className="font-semibold text-foreground">{point.tooltipLabel}</div>
                              <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Converted Leads: {point.converted}
                              </div>
                              <div className="text-muted-foreground">
                                Total Leads: {point.total}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="converted"
                        name="Converted Leads"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        strokeDasharray="4 4"
                        dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#ffffff' }}
                        activeDot={{ r: 6, fill: '#10b981', strokeWidth: 2, stroke: '#ffffff' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showConverted && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Converted Leads Summary
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      {monthlyConvertedData.convertedInMonth.length}
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Telecaller conversion totals and converted lead list for the selected month
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="month"
                    value={convertedMonth}
                    onChange={(e) => setConvertedMonth(e.target.value)}
                    className="px-3 py-1.5 bg-background border border-border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              {/* Telecaller Totals for Selected Month */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {monthlyConvertedData.byTelecaller.map((tc) => (
                  <div key={tc.email} className="bg-secondary/40 border border-border rounded-lg p-3.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm text-foreground">{tc.name}</div>
                      <div className="text-xs text-muted-foreground">{tc.email}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{tc.count}</div>
                      <div className="text-[11px] text-muted-foreground">Converted</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Converted Leads List */}
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-secondary/50 border-b border-border text-sm">
                      <th className="px-6 py-3 font-medium text-muted-foreground">Lead</th>
                      <th className="px-6 py-3 font-medium text-muted-foreground">Telecaller</th>
                      <th className="px-6 py-3 font-medium text-muted-foreground">Converted On</th>
                      <th className="px-6 py-3 font-medium text-muted-foreground">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {monthlyConvertedData.convertedInMonth.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-8 text-center text-muted-foreground text-sm">
                          No leads converted in this month.
                        </td>
                      </tr>
                    ) : (
                      monthlyConvertedData.convertedInMonth.map((lead) => {
                        const convDate = lead.completedAt?.toDate
                          ? lead.completedAt.toDate()
                          : lead.createdAt?.toDate
                          ? lead.createdAt.toDate()
                          : null;
                        return (
                          <tr key={lead.id} className="hover:bg-secondary/20 transition-colors">
                            <td className="px-6 py-3.5">
                              <div className="font-medium text-foreground">{lead.name}</div>
                              <div className="text-xs text-muted-foreground">{lead.phone}</div>
                            </td>
                            <td className="px-6 py-3.5 text-sm font-medium text-foreground">
                              {getTelecallerName(lead.createdBy)}
                            </td>
                            <td className="px-6 py-3.5 text-sm text-muted-foreground">
                              {convDate ? formatToDDMMYYYY(convDate) : '-'}
                            </td>
                            <td className="px-6 py-3.5 text-sm text-muted-foreground max-w-[220px] truncate" title={lead.notes}>
                              {lead.notes || '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="bg-card border border-border rounded-xl p-8 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-8">
          
          {/* Pending Approvals Section */}
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
              <span className="bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 px-2 py-0.5 rounded-full text-xs">
                {pendingLeads.length}
              </span>
              Pending Conversions
            </h2>
            
            {pendingLeads.length === 0 ? (
              <div className="bg-card border border-border rounded-xl p-6 text-center shadow-sm">
                <p className="text-muted-foreground text-sm">No pending conversion requests from telecallers.</p>
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-secondary/50 border-b border-border text-sm">
                      <th className="px-6 py-4 font-medium text-muted-foreground">Lead</th>
                      <th className="px-6 py-4 font-medium text-muted-foreground">Telecaller</th>
                      <th className="px-6 py-4 font-medium text-muted-foreground">Notes</th>
                      <th className="px-6 py-4 font-medium text-muted-foreground text-right">Approval Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pendingLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-secondary/20 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-foreground">{lead.name}</div>
                          <div className="text-muted-foreground text-sm">{lead.phone}</div>
                        </td>
                        <td className="px-6 py-4 text-foreground text-sm">{getTelecallerName(lead.createdBy)}</td>
                        <td className="px-6 py-4 text-muted-foreground text-sm max-w-[200px] truncate" title={lead.notes}>
                          {lead.notes || '-'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleApprove(lead.id)}
                              className="bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5"
                            >
                              <Check className="w-4 h-4" /> Approve
                            </button>
                            <button
                              onClick={() => handleReject(lead.id)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-900/20 dark:hover:bg-red-900/40 dark:text-red-400 px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5"
                            >
                              <X className="w-4 h-4" /> Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* All Other Leads */}
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-foreground">All Leads Tracker</h2>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-1.5 bg-background border border-border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring transition-all appearance-none"
              >
                <option value="active">Active (Hide Converted)</option>
                <option value="all">Show All Leads</option>
                <option value="Converted">Converted Only</option>
                <option value="Meeting Scheduled">Meeting Scheduled Only</option>
                <option value="Follow-up">Follow-up Only</option>
              </select>
            </div>
            <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-secondary/50 border-b border-border text-sm">
                    <th className="px-6 py-4 font-medium text-muted-foreground">Name</th>
                    <th className="px-6 py-4 font-medium text-muted-foreground">Phone Number</th>
                    <th className="px-6 py-4 font-medium text-muted-foreground">Status</th>
                                          <th className="px-6 py-4 font-medium text-muted-foreground">Added On</th>
                      <th className="px-6 py-4 font-medium text-muted-foreground text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {otherLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="px-6 py-4 font-medium text-foreground">{lead.name}</td>
                      <td className="px-6 py-4 text-muted-foreground">{lead.phone}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold
                          ${lead.status === 'Converted' ? 'bg-emerald-500 text-white dark:bg-emerald-600' : ''}
                          ${lead.status === 'Meeting Scheduled' || lead.status === 'Interested' ? 'bg-blue-500 text-white dark:bg-blue-600' : ''}
                          ${lead.status === 'Follow-up' ? 'bg-orange-500 text-white dark:bg-orange-600' : ''}
                        `}>
                          {lead.status}
                        </span>
                      </td>
                                              <td className="px-6 py-4 text-muted-foreground text-sm">
                          {lead.createdAt?.toDate ? formatToDDMMYYYY(lead.createdAt.toDate()) : '-'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleDeleteLead(lead.id)}
                            className="p-2 text-muted-foreground hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors inline-flex"
                            title="Delete Lead"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                  ))}
                  {otherLeads.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-muted-foreground text-sm">
                        No other leads tracked yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}



