"use client";

import { useState, useEffect, useRef } from 'react';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { ClipboardList, Plus, Trash2, Calendar as CalendarIcon, Clock, CalendarDays, ListTodo, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getLocalDateStr } from '@/components/FounderTaskReminder';

interface FounderTask {
  id: string;
  title: string;
  createdAt: number;
  deadlineType?: 'none' | 'today' | 'other';
  dueDate?: string;
}

export default function FounderTasksPage() {
  const [tasks, setTasks] = useState<FounderTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [pendingTitle, setPendingTitle] = useState<string | null>(null);
  const [showOtherDateInput, setShowOtherDateInput] = useState(false);
  const [selectedOtherDate, setSelectedOtherDate] = useState('');
  const [taskError, setTaskError] = useState('');
  
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const q = query(collection(db, 'users', currentUser.uid, 'tasks'), orderBy('createdAt', 'desc'));
        const unsubscribeTasks = onSnapshot(q, (snapshot) => {
          const fetched: FounderTask[] = [];
          snapshot.forEach((doc) => {
            fetched.push({ id: doc.id, ...doc.data() } as FounderTask);
          });
          setTasks(fetched);
          setLoading(false);
        }, (error) => {
          console.error("Firestore permission error on tasks:", error);
          setLoading(false);
        });
        return () => unsubscribeTasks();
      } else {
        setTasks([]);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const activeUser = user || auth.currentUser;
    if (!activeUser) return;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setSelectedOtherDate(getLocalDateStr(tomorrow));
    setShowOtherDateInput(false);
    setTaskError('');
    setPendingTitle(newTaskTitle.trim());
  };

  const saveTaskWithDeadline = async (
    deadlineType: 'none' | 'today' | 'other',
    dueDate?: string
  ) => {
    const activeUser = user || auth.currentUser;
    const titleToSave = (pendingTitle || '').trim();
    if (!titleToSave) {
      setTaskError('Please enter a task title.');
      return;
    }
    if (!activeUser || isSubmitting) return;

    setIsSubmitting(true);
    setTaskError('');
    try {
      await addDoc(collection(db, 'users', activeUser.uid, 'tasks'), {
        title: titleToSave,
        createdAt: Date.now(),
        deadlineType,
        ...(dueDate ? { dueDate } : {})
      });
      setPendingTitle(null);
      setNewTaskTitle('');
      setShowOtherDateInput(false);
      inputRef.current?.focus();
    } catch (error: any) {
      console.error("Error adding task:", error);
      setTaskError(error?.message || 'Failed to save task. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const deleteTask = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'tasks', id));
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  };

  if (loading) {
    return <div className="max-w-3xl mx-auto py-12 text-center text-muted-foreground">Loading your tasks...</div>;
  }

  // Helper to format timestamps into date groups
  const formatDateGroup = (timestamp: number) => {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    }
  };

  const todayStr = getLocalDateStr();
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = getLocalDateStr(tomorrowDate);

  // Group tasks by date (active deadline tasks due today or carried over appear under Today)
  const groupedTasks: Record<string, FounderTask[]> = {};
  tasks.forEach(task => {
    const isDeadline = task.deadlineType === 'today' || task.deadlineType === 'other';
    let groupName: string;
    if (isDeadline && task.dueDate) {
      if (task.dueDate <= todayStr) {
        groupName = 'Today';
      } else {
        const [y, m, d] = task.dueDate.split('-').map(Number);
        const sched = new Date(y, m - 1, d);
        groupName = `Scheduled • ${sched.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
      }
    } else {
      groupName = formatDateGroup(task.createdAt);
    }
    if (!groupedTasks[groupName]) {
      groupedTasks[groupName] = [];
    }
    groupedTasks[groupName].push(task);
  });

  return (
    <div className="max-w-3xl mx-auto pb-12 pt-4 min-h-screen flex flex-col">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center mb-6">
          <ClipboardList className="mr-3 w-6 h-6 text-primary" />
          My Tasks
        </h1>
        
        <form onSubmit={handleAddTask} className="flex gap-3">
          <input
            ref={inputRef}
            autoFocus
            type="text"
            className="flex-1 bg-card border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 shadow-sm transition-shadow"
            placeholder="What needs to be done?"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            // We no longer disable the input so you never lose focus while typing rapidly
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center shrink-0 cursor-pointer"
          >
            <Plus className="w-5 h-5 mr-1" />
            Add
          </button>
        </form>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden flex-1">
        {tasks.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground italic flex flex-col items-center justify-center h-full">
            <ClipboardList className="w-12 h-12 mb-4 opacity-20" />
            <p>You have no pending tasks. Enjoy your day!</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {Object.entries(groupedTasks).map(([dateLabel, dateTasks]) => (
              <div key={dateLabel} className="pb-2">
                <div className="bg-muted/30 px-6 py-2 flex items-center text-xs font-semibold text-muted-foreground uppercase tracking-wider sticky top-0 z-10 backdrop-blur-sm">
                  <CalendarIcon className="w-3.5 h-3.5 mr-2" />
                  {dateLabel}
                </div>
                <ul className="divide-y divide-border/50">
                  <AnimatePresence>
                    {dateTasks.map((task) => (
                      <motion.li
                        key={task.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                        className="flex items-center p-4 sm:px-6 hover:bg-muted/10 transition-colors group"
                      >
                        <label className="flex items-center gap-4 cursor-pointer flex-1">
                          <div className="relative flex items-center justify-center">
                            <input 
                              type="checkbox" 
                              className="w-5 h-5 appearance-none rounded border border-muted-foreground/30 checked:bg-emerald-500 checked:border-emerald-500 transition-colors peer cursor-pointer"
                              onChange={() => deleteTask(task.id)}
                            />
                            <svg className="w-3.5 h-3.5 absolute text-white opacity-0 peer-checked:opacity-100 pointer-events-none transition-opacity" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                          <div className="flex flex-col">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-foreground text-lg group-hover:text-foreground/80 transition-colors">
                                {task.title}
                              </span>
                              {(task.deadlineType === 'today' || (task.deadlineType === 'other' && task.dueDate && task.dueDate <= todayStr)) && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  Deadline: Today
                                </span>
                              )}
                              {task.deadlineType === 'other' && task.dueDate && task.dueDate > todayStr && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                  Deadline: {task.dueDate}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {new Date(task.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </label>
                        <button 
                          onClick={() => deleteTask(task.id)}
                          className="text-muted-foreground/30 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all p-2 rounded-lg hover:bg-red-500/10 shrink-0"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Choose Task Deadline Modal */}
      <AnimatePresence>
        {pendingTitle !== null && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
            onClick={() => !isSubmitting && setPendingTitle(null)}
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
                onClick={() => setPendingTitle(null)}
                disabled={isSubmitting}
                className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <h2 className="text-lg font-bold text-foreground mb-3">Set Task Deadline</h2>
              <input
                type="text"
                autoFocus
                value={pendingTitle}
                onChange={(e) => {
                  setPendingTitle(e.target.value);
                  if (taskError) setTaskError('');
                }}
                placeholder="What needs to be done?"
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground mb-3 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
              {taskError && (
                <p className="text-xs text-red-500 font-medium mb-3">{taskError}</p>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => saveTaskWithDeadline('today', todayStr)}
                  className="w-full p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-left flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-foreground">Deadline Today</div>
                    <div className="text-xs text-muted-foreground">
                      Hourly reminder + after 8:00 PM popup; carries to tomorrow if unfinished.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowOtherDateInput((v) => !v)}
                  className="w-full p-3.5 rounded-xl border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-left flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <CalendarDays className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-foreground">Deadline Another Day</div>
                    <div className="text-xs text-muted-foreground">
                      Pick a future date — on that day it acts as Deadline Today.
                    </div>
                  </div>
                </button>

                {showOtherDateInput && (
                  <div className="p-3 rounded-xl bg-secondary/40 border border-border space-y-2.5">
                    <label className="block text-xs font-semibold text-foreground">
                      Select Deadline Date
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="date"
                        min={tomorrowStr}
                        value={selectedOtherDate}
                        onChange={(e) => setSelectedOtherDate(e.target.value)}
                        className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button
                        type="button"
                        disabled={!selectedOtherDate || isSubmitting}
                        onClick={() => saveTaskWithDeadline('other', selectedOtherDate)}
                        className="px-4 py-2 rounded-lg bg-foreground text-background text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => saveTaskWithDeadline('none')}
                  className="w-full p-3.5 rounded-xl border border-border bg-secondary/40 hover:bg-secondary text-left flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <ListTodo className="w-5 h-5 text-muted-foreground shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-foreground">Non-Deadline Task</div>
                    <div className="text-xs text-muted-foreground">
                      Regular task with no deadline reminders.
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
