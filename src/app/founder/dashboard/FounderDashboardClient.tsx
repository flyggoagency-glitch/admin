"use client";

import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { 
  Users,
  Briefcase,
  TrendingUp,
  FolderKanban,
  RefreshCw,
    ArrowUpRight,
  } from 'lucide-react';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { collection, doc, query, where, getDocs, getDoc, collectionGroup, updateDoc, onSnapshot } from 'firebase/firestore';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import Link from 'next/link';
import { useModal } from '@/components/CustomModalProvider';
import { isAttendanceForDate, getAttendanceStatus, getAttendanceTime } from '@/lib/attendance';

interface AttendanceRecord {
  email: string;
  name?: string;
  role?: string;
  task: string;
  description: string;
  timeString: string;
  status: 'Present' | 'Late' | 'Absent';
  memberDocId?: string;
  updateRequested?: boolean;
  signedOut?: boolean;
  checkOutTime?: string;
}

export default function FounderDashboard() {
  const { showAlert, showConfirm } = useModal();
  const [teamMembers, setTeamMembers] = useState<AttendanceRecord[]>([]);
  const [recentProjects, setRecentProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [activeCount, setActiveCount] = useState(0);
  const [atRiskCount, setAtRiskCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  const [totalFollowUps, setTotalFollowUps] = useState(0);

  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const getTodayDocId = () => {
    const today = new Date();
    return `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  };

  const [myTasks, setMyTasks] = useState<any[]>([]);

  useEffect(() => {
    const auth = getAuth();
    let unsubTeam: (() => void) | null = null;
    let unsubUsers: (() => void) | null = null;
    let unsubAttendance: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchData(user);
      }
    });

    const fetchData = async (user: any) => {
      setLoading(true);
      const fetchAttendance = async () => {
      try {
        const today = new Date();

        // 1. Fetch team members and users
        const teamSnap = await getDocs(collection(db, 'team_members'));
        const usersSnap = await getDocs(collection(db, 'users')).catch(() => null);

        // Combined map of all team members strictly from team_members (matches Team Management directory)
        const allMembers = new Map<string, {
          id: string;
          uid?: string;
          email: string;
          name?: string;
          role: string;
          lastAttendanceDate?: string;
          lastAttendanceStatus?: string;
          lastCheckInTime?: string;
          lastTask?: string;
          lastDescription?: string;
          lastAttendanceTimestamp?: number;
          updateRequested?: boolean;
        }>();
        const uidToEmail = new Map<string, string>();

        const normalizeRole = (r?: string) => {
          const lower = (r || '').trim().toLowerCase();
          if (lower === 'telecaller') return 'Telecaller';
          if (lower === 'developer' || lower === 'dev') return 'Developer';
          if (lower === 'designer') return 'Designer';
          if (!lower || lower === 'member') return 'Developer';
          return r ? r.trim() : 'Developer';
        };

        // Load strictly from team_members collection
        teamSnap.docs.forEach(teamDoc => {
          const d = teamDoc.data();
          if (d.email) {
            const normEmail = d.email.trim().toLowerCase();
            const r = (d.role || '').trim();
            const s = (d.status || 'Active').trim().toLowerCase();
            if (normEmail === 'founder@flyggo.in' || normEmail === 'founder@flyggo.com' || r.toLowerCase() === 'founder') {
              return;
            }
            if (s === 'suspended' || s === 'blocked' || s === 'inactive') {
              return;
            }
            const uid = d.uid ? String(d.uid).trim() : '';
            allMembers.set(normEmail, {
              id: teamDoc.id,
              uid,
              email: d.email.trim(),
              name: (d.name || d.displayName || '').trim(),
              role: normalizeRole(r),
              lastAttendanceDate: d.lastAttendanceDate,
              lastAttendanceStatus: d.lastAttendanceStatus,
              lastCheckInTime: d.lastCheckInTime,
              lastTask: d.lastTask,
              lastDescription: d.lastDescription,
              lastAttendanceTimestamp: d.lastAttendanceTimestamp,
              updateRequested: d.updateRequested === true
            });
            if (uid) {
              uidToEmail.set(uid, normEmail);
            }
          }
        });

        // Also map users collection UIDs to email and merge synced attendance summary if present
        const emailToUids = new Map<string, Set<string>>();
        allMembers.forEach((mem, normEmail) => {
          if (mem.uid) {
            emailToUids.set(normEmail, new Set([mem.uid]));
          }
        });

        if (usersSnap) {
          usersSnap.docs.forEach(uDoc => {
            const d = uDoc.data();
            if (d.email) {
              const uEmail = d.email.trim().toLowerCase();
              uidToEmail.set(uDoc.id, uEmail);
              const existingMem = allMembers.get(uEmail);
              if (existingMem) {
                if (!emailToUids.has(uEmail)) {
                  emailToUids.set(uEmail, new Set());
                }
                emailToUids.get(uEmail)!.add(uDoc.id);
                if (!existingMem.lastAttendanceDate && d.lastAttendanceDate) {
                  existingMem.lastAttendanceDate = d.lastAttendanceDate;
                  existingMem.lastAttendanceStatus = d.lastAttendanceStatus;
                  existingMem.lastCheckInTime = d.lastCheckInTime;
                  existingMem.lastTask = d.lastTask;
                  existingMem.lastDescription = d.lastDescription;
                  existingMem.lastAttendanceTimestamp = d.lastAttendanceTimestamp;
                }
              }
            }
          });
        }

        // 2. Fetch ALL attendance records across all users via collectionGroup
        let attendanceDocs: any[] = [];
        try {
          const attendanceQuery = collectionGroup(db, 'attendance');
          const attendanceSnap = await getDocs(attendanceQuery);
          attendanceDocs = [...attendanceSnap.docs];
        } catch (cgErr) {
          console.warn("collectionGroup attendance query failed:", cgErr);
        }

        // Also query direct user subcollection for every known UID of each team member
        for (const [normEmail, uids] of emailToUids.entries()) {
          for (const uid of uids) {
            try {
              const uSnap = await getDocs(collection(db, 'users', uid, 'attendance'));
              uSnap.docs.forEach(d => attendanceDocs.push(d));
            } catch (uErr) {
              console.warn(`Could not fetch direct attendance for ${normEmail} (${uid}):`, uErr);
            }
          }
        }

        const fetchedRecords: AttendanceRecord[] = [];
        const processedEmails = new Set<string>();

        // 3. Process records matching today
        attendanceDocs.forEach((docSnap) => {
          const data = docSnap.data();
          if (!isAttendanceForDate(docSnap, today)) return;

          // Resolve email from data or from user UID parent path
          const userUid = docSnap.ref.parent?.parent?.id;
          let rawEmail = (data.email || '').trim();
          if (!rawEmail && userUid) {
            rawEmail = uidToEmail.get(userUid) || '';
          }

          const normEmail = rawEmail.toLowerCase();
          if (!normEmail || !allMembers.has(normEmail)) return;

          const member = allMembers.get(normEmail);
          const memberName = member?.name || (data.name || data.displayName || '').trim();
          const memberRole = member?.role || normalizeRole(data.role);

          const status = getAttendanceStatus(data);
          const timeString = getAttendanceTime(data);
          const defaultTask = memberRole.toLowerCase() === 'telecaller' ? 'Telecalling Follow-ups' : 'N/A';
          const task = data.task || (status !== 'Absent' ? defaultTask : 'Not marked yet');
          const description = data.description || '';
          const signedOut = Boolean(data.checkOutTime);
          const checkOutTime = data.checkOutTime ? String(data.checkOutTime) : undefined;

          if (processedEmails.has(normEmail)) {
            const idx = fetchedRecords.findIndex(r => r.email.toLowerCase() === normEmail);
            if (idx >= 0) {
              if (fetchedRecords[idx].status === 'Absent' && status !== 'Absent') {
                fetchedRecords[idx] = {
                  email: member?.email || rawEmail,
                  name: memberName,
                  role: memberRole,
                  task,
                  description,
                  timeString,
                  status,
                  memberDocId: member?.id,
                  updateRequested: Boolean(member?.updateRequested),
                  signedOut: signedOut || fetchedRecords[idx].signedOut,
                  checkOutTime: checkOutTime || fetchedRecords[idx].checkOutTime
                };
              } else if (signedOut && !fetchedRecords[idx].signedOut) {
                fetchedRecords[idx].signedOut = true;
                fetchedRecords[idx].checkOutTime = checkOutTime;
              }
            }
            return;
          }

          fetchedRecords.push({
            email: member?.email || rawEmail,
            name: memberName,
            role: memberRole,
            task,
            description,
            timeString,
            status,
            memberDocId: member?.id,
            updateRequested: Boolean(member?.updateRequested),
            signedOut,
            checkOutTime
          });
          processedEmails.add(normEmail);
        });

        // 4. For any registered team member not matched via subcollection, check synced team_members attendance fields, else mark Absent
        allMembers.forEach((mem, normEmail) => {
          if (!processedEmails.has(normEmail)) {
            const hasSyncedToday = isAttendanceForDate({
              dateId: mem.lastAttendanceDate,
              timestamp: mem.lastAttendanceTimestamp
            }, today);

            if (hasSyncedToday) {
              const syncedStatus = (mem.lastAttendanceStatus === 'Late' ? 'Late' : 'Present') as 'Present' | 'Late';
              const defaultTask = mem.role.toLowerCase() === 'telecaller' ? 'Telecalling Follow-ups' : 'N/A';
              fetchedRecords.push({
                email: mem.email,
                name: mem.name,
                role: mem.role,
                task: mem.lastTask || defaultTask,
                description: mem.lastDescription || '',
                timeString: mem.lastCheckInTime || '--:--',
                status: syncedStatus,
                memberDocId: mem.id,
                updateRequested: Boolean(mem.updateRequested)
              });
            } else {
              fetchedRecords.push({
                email: mem.email,
                name: mem.name,
                role: mem.role,
                task: 'N/A',
                description: 'Did not mark attendance',
                timeString: '--:--',
                status: 'Absent',
                memberDocId: mem.id,
                updateRequested: Boolean(mem.updateRequested)
              });
            }
            processedEmails.add(normEmail);
          }
        });

        // Sort: Present and Late first, then Absent
        fetchedRecords.sort((a, b) => {
          const rank = (s: string) => s === 'Present' ? 0 : s === 'Late' ? 1 : 2;
          const diff = rank(a.status) - rank(b.status);
          if (diff !== 0) return diff;
          return a.email.localeCompare(b.email);
        });

        setTeamMembers(fetchedRecords);
      } catch (error: any) {
        console.error("Error fetching team attendance:", error);
        if (error.message?.includes('Missing or insufficient permissions')) {
          setErrorMsg('Firestore Permission Denied: Founder needs read access to team_members / attendance collection.');
        }
      }
    };

    const fetchProjects = async () => {
      try {
        const projectsSnap = await getDocs(collection(db, 'projects'));
        let active = 0;
        let atRisk = 0;
        let completed = 0;
        
        const fetchedProjects: any[] = [];

        projectsSnap.forEach(doc => {
          const data = doc.data();
          const status = data.status;
          if (status === 'Completed') {
            completed++;
          } else if (status === 'Assigned' || status === 'In Progress') {
            active++;
            fetchedProjects.push({ id: doc.id, ...data });
          }
        });
        
        setActiveCount(active);
        setCompletedCount(completed);
        setAtRiskCount(atRisk);
        setRecentProjects(fetchedProjects.slice(0, 5));
      } catch (error: any) {
        console.error("Error fetching projects:", error);
        if (error.message?.includes('Missing or insufficient permissions')) {
          setErrorMsg(prev => (prev ? prev + ' | ' : '') + 'Firestore Permission Denied: Founder needs read access to projects collection.');
        }
      }
    };

    const fetchMyTasks = async () => {
      try {
        const tasksSnap = await getDocs(query(collection(db, 'users', user.uid, 'tasks')));
        const fetchedTasks: any[] = [];
        tasksSnap.forEach(doc => {
          fetchedTasks.push({ id: doc.id, ...doc.data() });
        });
        // Sort in memory to avoid needing complex indexes if any
        fetchedTasks.sort((a, b) => b.createdAt - a.createdAt);
        setMyTasks(fetchedTasks);
      } catch (error) {
        console.error("Error fetching tasks:", error);
      }
    };

    const fetchLeads = async () => {
      try {
        const leadsSnap = await getDocs(collection(db, 'leads'));
        let converted = 0;
        let pendingFollowUp = 0;
        leadsSnap.forEach(doc => {
          const data = doc.data();
          if (data.status === 'Converted') {
            converted++;
          } else if (data.status === 'Follow-up' || data.status === 'Pending Conversion' || data.status === 'Interested') {
            pendingFollowUp++;
          }
        });
        setTotalFollowUps(pendingFollowUp);
      } catch (error: any) {
        console.error("Error fetching leads:", error);
        if (error.message?.includes('Missing or insufficient permissions')) {
          setErrorMsg(prev => (prev ? prev + ' | ' : '') + 'Firestore Permission Denied: Founder needs read access to leads collection.');
        }
      }
    };

    await Promise.all([
      fetchAttendance(),
      fetchProjects(),
      fetchMyTasks(),
      fetchLeads()
    ]);

    setLoading(false);

    if (!unsubTeam) {
      unsubTeam = onSnapshot(collection(db, 'team_members'), () => {
        fetchAttendance();
      }, () => {});
    }
    if (!unsubUsers) {
      unsubUsers = onSnapshot(collection(db, 'users'), () => {
        fetchAttendance();
      }, () => {});
    }
    if (!unsubAttendance) {
      unsubAttendance = onSnapshot(collectionGroup(db, 'attendance'), () => {
        fetchAttendance();
      }, () => {});
    }
  }; // end of fetchData

  return () => {
    unsubscribe();
    if (unsubTeam) unsubTeam();
    if (unsubUsers) unsubUsers();
    if (unsubAttendance) unsubAttendance();
  };
}, [refreshTrigger]);

  const presentCount = teamMembers.filter(m => m.status === 'Present').length;
  const lateCount = teamMembers.filter(m => m.status === 'Late').length;
  const absentCount = teamMembers.filter(m => m.status === 'Absent').length;

  const handleRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  const handleRequestUpdate = async (
    memberDocId: string | undefined,
    email: string,
    isCurrentlyPinged?: boolean
  ) => {
    if (!memberDocId) {
      await showAlert({
        title: "Member Not Found",
        message: "Cannot find user record to ping. Make sure they are correctly added in the Team page.",
        type: "warning"
      });
      return;
    }

    if (isCurrentlyPinged) {
      const ok = await showConfirm({
        title: "Cancel Ping",
        message: `Remove the active ping for ${email}?`,
        confirmText: "Unping",
        isDestructive: true
      });
      if (ok) {
        try {
          await updateDoc(doc(db, 'team_members', memberDocId), {
            updateRequested: false
          });
        } catch (error: any) {
          console.error('Failed to cancel ping:', error);
          await showAlert({
            title: "Action Failed",
            message: "Failed to cancel ping. Check console for details.",
            type: "error"
          });
        }
      }
      return;
    }
    
    const ok = await showConfirm({
      title: "Request Urgent Update",
      message: `Force an urgent update from ${email}? They will be prompted until they reply.`,
      confirmText: "Request Update",
      isDestructive: false
    });
    if (ok) {
      try {
        await updateDoc(doc(db, 'team_members', memberDocId), { 
          updateRequested: true 
        });
        await showAlert({
          title: "Update Requested",
          message: "The team member has been notified to submit an update.",
          type: "success"
        });
      } catch (error: any) {
        console.error('Failed to request update:', error);
        await showAlert({
          title: "Request Failed",
          message: "Failed to request update. Check console for details.",
          type: "error"
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-1">
            Founder Overview
          </h1>
          <p className="text-muted-foreground text-sm">
            {currentDate}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/founder/projects?new=true"
            className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-foreground text-background rounded-lg hover:bg-foreground/90 transition-colors"
          >
            <Briefcase className="w-4 h-4" />
            Add Project
          </Link>
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 text-red-600 p-4 rounded-lg border border-red-200">
          <p className="font-semibold">Database Error:</p>
          <p className="text-sm">{errorMsg}</p>
          <p className="text-sm mt-2">To fix this, go to your Firebase Console -&gt; Firestore Database -&gt; Rules and ensure your Founder account has read access.</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Team Attendance */}
        <div className="bg-card border border-border p-5 rounded-xl col-span-12 sm:col-span-6 lg:col-span-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-foreground">
                Team Attendance
              </h2>
              <Users className="w-4 h-4 text-muted-foreground" />
            </div>

            <div className="flex items-center justify-between gap-4 my-2">
              <div>
                <div className="text-xs text-muted-foreground font-medium mb-0.5">Present</div>
                <div className="text-3xl font-bold text-green-600 tracking-tight">{loading ? '-' : presentCount}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium mb-0.5">Late</div>
                <div className="text-3xl font-bold text-yellow-600 tracking-tight">{loading ? '-' : lateCount}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground font-medium mb-0.5">Absent</div>
                <div className="text-3xl font-bold text-red-600 tracking-tight">{loading ? '-' : absentCount}</div>
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>{(presentCount + lateCount)} of {teamMembers.length} active today</span>
            <span className={cn(
              "px-2 py-0.5 rounded-full text-[10px] font-semibold",
              absentCount === 0 && teamMembers.length > 0 ? "bg-green-500/10 text-green-600" : "bg-red-500/10 text-red-600"
            )}>
              {absentCount === 0 && teamMembers.length > 0 ? 'All Present' : `${absentCount} Absent`}
            </span>
          </div>
        </div>

        {/* Projects & Leads Health */}
        <div className="bg-card border border-border p-5 rounded-xl col-span-12 sm:col-span-6 lg:col-span-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-foreground">
                Projects &amp; Leads Overview
              </h2>
              <TrendingUp className="w-4 h-4 text-muted-foreground" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-2">
              <div className="bg-secondary/50 p-2.5 rounded-lg border border-border text-center flex flex-col justify-center">
                <div className="text-[10px] text-muted-foreground font-medium uppercase mb-0.5">Active Projects</div>
                <div className="text-2xl font-bold tracking-tight">{loading ? '-' : activeCount}</div>
              </div>
              <div className="bg-secondary/50 p-2.5 rounded-lg border border-border text-center flex flex-col justify-center">
                <div className="text-[10px] text-muted-foreground font-medium uppercase mb-0.5">Completed</div>
                <div className="text-2xl font-bold text-green-600 tracking-tight">{loading ? '-' : completedCount}</div>
              </div>
              <div className="bg-secondary/50 p-2.5 rounded-lg border border-border text-center flex flex-col justify-center">
                <div className="text-[10px] text-muted-foreground font-medium uppercase mb-0.5">Follow-ups</div>
                <div className="text-2xl font-bold text-amber-500 tracking-tight">{loading ? '-' : totalFollowUps}</div>
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>{activeCount + completedCount} Total Projects tracked</span>
            <Link href="/founder/projects" className="text-foreground hover:underline font-medium inline-flex items-center gap-0.5">
              <span>View all</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Today's Team Standup */}
        <div className="bg-card border border-border p-5 rounded-xl col-span-12 lg:col-span-8 shadow-sm min-h-[300px]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground">
              Today's Team Standup
            </h2>
            <Link href="/founder/team" className="text-xs text-muted-foreground hover:text-foreground">
              View All
            </Link>
          </div>

          <div className="space-y-4">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading attendance...</p>
            ) : teamMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No team members found.</p>
            ) : (
              teamMembers.map((member, i) => {
                const statusColor = 
                  member.signedOut ? 'bg-blue-500' :
                  member.status === 'Present' ? 'bg-green-500' : 
                  member.status === 'Late' ? 'bg-yellow-500' : 'bg-red-500';
                const roleLower = (member.role || '').toLowerCase();
                const isTelecaller = roleLower === 'telecaller';
                const isDeveloper = roleLower === 'developer';
                const isDesigner = roleLower === 'designer';
                return (
                  <div key={i} className="flex items-center justify-between border-b border-border pb-4 last:border-0 last:pb-0">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-2.5 h-2.5 rounded-full shrink-0",
                        statusColor
                      )} />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-base font-semibold text-foreground leading-none">
                            {member.name || member.email}
                          </p>
                          {member.role && (
                            <span className={cn(
                              "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                              isTelecaller
                                ? "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                                : isDeveloper
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                : isDesigner
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                : "bg-secondary text-secondary-foreground border border-border"
                            )}>
                              {member.role}
                            </span>
                          )}
                        </div>
                        {member.name && (
                          <p className="text-xs text-muted-foreground mt-0.5">{member.email}</p>
                        )}
                        <p className="text-sm text-muted-foreground mt-1">
                          <span className="font-medium text-foreground/80">Task:</span> {member.task}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1 shrink-0">
                      <div className={cn(
                        "text-xs font-semibold px-2.5 py-0.5 rounded-full inline-block border",
                        member.signedOut ? 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' :
                        member.status === 'Present' ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800' :
                        member.status === 'Late' ? 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800' :
                        'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800'
                      )}>
                        {member.signedOut ? 'Signed Out' : member.status}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-mono text-muted-foreground">{member.timeString}</span>
                        {member.memberDocId && (
                          <button 
                            onClick={() => handleRequestUpdate(member.memberDocId, member.email, member.updateRequested)} 
                            className={cn(
                              "text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md transition-colors cursor-pointer border",
                              member.updateRequested
                                ? "text-red-700 bg-red-100 hover:bg-red-200 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800 dark:hover:bg-red-900/60"
                                : "text-amber-800 bg-amber-100 hover:bg-amber-200 border-amber-300 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800 dark:hover:bg-yellow-900/60"
                            )}
                            title={member.updateRequested ? "Cancel active ping" : "Force them to send an update"}
                          >
                            {member.updateRequested ? 'Unping' : 'Ping'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Projects List */}
        <div className="bg-card border border-border p-5 rounded-xl col-span-12 lg:col-span-4 shadow-sm h-full">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              Active Projects
              <FolderKanban className="w-4 h-4 text-muted-foreground" />
            </h2>
            <Link href="/founder/projects" className="text-xs text-muted-foreground hover:text-foreground">View All</Link>
          </div>
          
          <div className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading projects...</p>
            ) : recentProjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active projects found.</p>
            ) : (
              recentProjects.map(project => (
                <Link 
                  href={`/founder/projects/${project.id}`} 
                  key={project.id}
                  className="block p-3 bg-secondary/30 rounded-lg border border-border hover:bg-secondary/50 hover:border-foreground/30 transition-all cursor-pointer"
                >
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-semibold text-sm truncate pr-2">{project.name}</h3>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-blue-100 text-blue-700 border-blue-200 shrink-0">
                      {project.status}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    <span className="truncate pr-2">{project.assignee}</span>
                    <span className="shrink-0">{project.progress || 0}%</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* My Pending Tasks */}
        <div className="bg-card border border-border p-5 rounded-xl col-span-12 shadow-sm h-full">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              My Pending Tasks
            </h2>
            <Link href="/founder/tasks" className="text-xs text-muted-foreground hover:text-foreground">Manage Tasks</Link>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {loading ? (
              <p className="text-sm text-muted-foreground col-span-full">Loading tasks...</p>
            ) : myTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground col-span-full">You have no pending tasks. Enjoy your day!</p>
            ) : (
              myTasks.slice(0, 6).map(task => (
                <Link 
                  href="/founder/tasks" 
                  key={task.id}
                  className="flex flex-col p-3 bg-secondary/20 rounded-lg border border-border hover:bg-secondary/40 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 w-4 h-4 rounded border border-muted-foreground/30 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{task.title}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {new Date(task.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


