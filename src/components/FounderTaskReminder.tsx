"use client";

import { useState, useEffect, useMemo } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, onSnapshot, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { Clock, Moon, Check, X, Calendar, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';

export interface DeadlineTask {
  id: string;
  title: string;
  createdAt: number;
  deadlineType?: 'none' | 'today' | 'other';
  dueDate?: string;
}

export function getLocalDateStr(d = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function FounderTaskReminder() {
  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<DeadlineTask[]>([]);
  const [todayStr, setTodayStr] = useState<string>(() => getLocalDateStr());
  const [popupMode, setPopupMode] = useState<'hourly' | 'night' | null>(null);

  useEffect(() => {
    let unsubTasks: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (unsubTasks) {
        unsubTasks();
        unsubTasks = undefined;
      }
      if (currentUser) {
        unsubTasks = onSnapshot(
          collection(db, 'users', currentUser.uid, 'tasks'),
          (snapshot) => {
            const list: DeadlineTask[] = [];
            snapshot.forEach((docSnap) => {
              list.push({ id: docSnap.id, ...docSnap.data() } as DeadlineTask);
            });
            setTasks(list);
          },
          (err) => {
            console.warn('FounderTaskReminder snapshot error:', err);
          }
        );
      } else {
        setTasks([]);
      }
    });

    return () => {
      unsubAuth();
      if (unsubTasks) unsubTasks();
    };
  }, []);

  // Automatically roll over unfinished past deadline tasks onto today
  useEffect(() => {
    if (!user || tasks.length === 0) return;
    const currentDay = getLocalDateStr();
    if (currentDay !== todayStr) {
      setTodayStr(currentDay);
    }

    tasks.forEach((task) => {
      const isDeadline = task.deadlineType === 'today' || task.deadlineType === 'other';
      if (isDeadline && task.dueDate && task.dueDate < currentDay) {
        updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
          dueDate: currentDay,
          deadlineType: 'today'
        }).catch(() => {});
      }
    });
  }, [user, tasks, todayStr]);

  const todayDeadlineTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        const isDeadline = t.deadlineType === 'today' || t.deadlineType === 'other';
        return isDeadline && (!t.dueDate || t.dueDate <= todayStr);
      })
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }, [tasks, todayStr]);

  // Check hourly reminder and after-8PM popup
  useEffect(() => {
    if (!user || todayDeadlineTasks.length === 0) {
      setPopupMode(null);
      return;
    }

    const checkSchedule = () => {
      const now = new Date();
      const currentDay = getLocalDateStr(now);
      if (currentDay !== todayStr) {
        setTodayStr(currentDay);
      }

      const hour = now.getHours();
      const nowMs = now.getTime();
      const oneHourMs = 60 * 60 * 1000;

      if (hour >= 20) {
        const nightKey = `founder_task_night_dismissed_${currentDay}`;
        const lastNightDismiss = Number(localStorage.getItem(nightKey) || '0');
        // Show immediately after 8 PM if not yet shown/dismissed, or every 1 hour after dismissal
        if (!lastNightDismiss || nowMs - lastNightDismiss >= oneHourMs) {
          setPopupMode('night');
        }
      } else {
        const hourlyKey = `founder_task_hourly_last_${currentDay}`;
        const rawLast = localStorage.getItem(hourlyKey);
        if (!rawLast) {
          // Initialize baseline so first hourly popup fires 1 hour after deadline tasks exist
          localStorage.setItem(hourlyKey, String(nowMs));
        } else {
          const lastShown = Number(rawLast);
          if (nowMs - lastShown >= oneHourMs) {
            setPopupMode('hourly');
          }
        }
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 30 * 1000);
    return () => clearInterval(interval);
  }, [user, todayDeadlineTasks.length, todayStr]);

  const handleDismiss = () => {
    const now = new Date();
    const currentDay = getLocalDateStr(now);
    const nowMs = String(now.getTime());
    if (popupMode === 'night') {
      localStorage.setItem(`founder_task_night_dismissed_${currentDay}`, nowMs);
    } else {
      localStorage.setItem(`founder_task_hourly_last_${currentDay}`, nowMs);
    }
    setPopupMode(null);
  };

  const handleCompleteTask = async (taskId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'tasks', taskId));
    } catch (err) {
      console.error('Failed to complete task:', err);
    }
  };

  return (
    <AnimatePresence>
      {popupMode && todayDeadlineTasks.length > 0 && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className={`bg-card border-2 rounded-2xl shadow-2xl max-w-md w-full p-6 relative ${
              popupMode === 'night' ? 'border-amber-500/70' : 'border-primary/40'
            }`}
          >
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              aria-label="Close reminder"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  popupMode === 'night'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-primary/10 text-primary'
                }`}
              >
                {popupMode === 'night' ? <Moon className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
              </div>
              <div>
                <span
                  className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1 ${
                    popupMode === 'night'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-primary/10 text-primary'
                  }`}
                >
                  {popupMode === 'night' ? 'Night Check (After 8:00 PM)' : 'Hourly Task Reminder'}
                </span>
                <h3 className="text-lg font-bold text-foreground">
                  Today&apos;s Deadline Tasks ({todayDeadlineTasks.length})
                </h3>
              </div>
            </div>

            {popupMode === 'night' && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Complete your remaining deadline tasks tonight. Any unfinished tasks will automatically carry over to tomorrow.
                </span>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto space-y-2 mb-5 pr-1">
              {todayDeadlineTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-secondary/40 border border-border/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{task.title}</p>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" /> Due Today ({todayStr})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(task.id)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    title="Mark Completed"
                  >
                    <Check className="w-3.5 h-3.5" /> Done
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDismiss}
                className="flex-1 py-2.5 px-4 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold transition-colors cursor-pointer"
              >
                Remind in 1 Hour
              </button>
              <Link
                href="/founder/tasks"
                onClick={handleDismiss}
                className="flex-1 py-2.5 px-4 rounded-xl bg-foreground hover:opacity-90 text-background text-xs font-semibold text-center transition-opacity"
              >
                Open My Tasks
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
