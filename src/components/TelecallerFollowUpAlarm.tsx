"use client";

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BellRing, Phone, Clock, Calendar, X, Check } from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import Link from 'next/link';

interface ScheduledLead {
  id: string;
  name: string;
  phone: string;
  status: string;
  notes?: string;
  followUpDate: string;
}

/**
 * Monitors the logged-in telecaller's Follow-up and Meeting Scheduled leads
 * and pops an alarm modal with sound when a scheduled time arrives.
 */
export function TelecallerFollowUpAlarm() {
  const [scheduledLeads, setScheduledLeads] = useState<ScheduledLead[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<ScheduledLead | null>(null);
  const snoozedUntilRef = useRef<Record<string, number>>({});

  useEffect(() => {
    let unsubLeads: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubLeads) {
        unsubLeads();
        unsubLeads = null;
      }

      if (!user?.email) {
        setScheduledLeads([]);
        setActiveAlarm(null);
        return;
      }

      const q = query(
        collection(db, 'leads'),
        where('createdBy', '==', user.email)
      );

      unsubLeads = onSnapshot(
        q,
        (snapshot) => {
          const items: ScheduledLead[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (
              (d.status === 'Follow-up' || d.status === 'Meeting Scheduled') &&
              d.followUpDate
            ) {
              items.push({
                id: docSnap.id,
                name: d.name || 'Lead',
                phone: d.phone || '',
                status: d.status,
                notes: d.notes || '',
                followUpDate: String(d.followUpDate)
              });
            }
          });
          setScheduledLeads(items);
        },
        () => {}
      );
    });

    return () => {
      unsubAuth();
      if (unsubLeads) unsubLeads();
    };
  }, []);

  useEffect(() => {
    const playAlarmTone = () => {
      try {
        const tone = localStorage.getItem('notificationTone') || '/tones/tone1.wav';
        const audio = new Audio(tone);
        audio.play().catch(() => {});
      } catch {
        // Ignore audio playback errors
      }
    };

    const checkDueAlarms = () => {
      if (activeAlarm) return;
      const now = Date.now();

      for (const lead of scheduledLeads) {
        const targetMs = new Date(lead.followUpDate).getTime();
        if (Number.isNaN(targetMs) || now < targetMs) continue;

        const dismissKey = `telecaller_alarm_dismissed_${lead.id}_${lead.followUpDate}`;
        if (typeof window !== 'undefined' && localStorage.getItem(dismissKey) === '1') {
          continue;
        }

        const snoozeUntil = snoozedUntilRef.current[lead.id] || 0;
        if (now < snoozeUntil) continue;

        setActiveAlarm(lead);
        playAlarmTone();
        break;
      }
    };

    checkDueAlarms();
    const interval = setInterval(checkDueAlarms, 5000);
    return () => clearInterval(interval);
  }, [scheduledLeads, activeAlarm]);

  const handleDismiss = () => {
    if (!activeAlarm) return;
    const dismissKey = `telecaller_alarm_dismissed_${activeAlarm.id}_${activeAlarm.followUpDate}`;
    if (typeof window !== 'undefined') {
      localStorage.setItem(dismissKey, '1');
    }
    setActiveAlarm(null);
  };

  const handleSnooze = () => {
    if (!activeAlarm) return;
    snoozedUntilRef.current[activeAlarm.id] = Date.now() + 5 * 60 * 1000;
    setActiveAlarm(null);
  };

  const formatScheduledTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  const isMeeting = activeAlarm?.status === 'Meeting Scheduled';

  return (
    <AnimatePresence>
      {activeAlarm && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            className="bg-card border-2 border-amber-500/70 p-6 rounded-2xl shadow-2xl max-w-md w-full relative"
          >
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:bg-secondary transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center animate-pulse ${
                isMeeting
                  ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
                  : 'bg-orange-100 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400'
              }`}>
                <BellRing className="w-6 h-6" />
              </div>
              <div>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isMeeting
                    ? 'bg-blue-500 text-white'
                    : 'bg-orange-500 text-white'
                }`}>
                  {activeAlarm.status} Alarm
                </span>
                <h3 className="text-lg font-bold text-foreground mt-1">
                  {isMeeting ? 'Scheduled Meeting Now' : 'Follow-up Call Due'}
                </h3>
              </div>
            </div>

            <div className="bg-secondary/40 border border-border rounded-xl p-4 space-y-2.5 mb-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Lead Name</span>
                <span className="text-sm font-bold text-foreground">{activeAlarm.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> Phone
                </span>
                <span className="text-sm font-mono font-semibold text-foreground">{activeAlarm.phone}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Scheduled
                </span>
                <span className="text-xs font-medium text-foreground">{formatScheduledTime(activeAlarm.followUpDate)}</span>
              </div>
              {activeAlarm.notes && (
                <div className="pt-2 border-t border-border/60">
                  <div className="text-[11px] text-muted-foreground mb-0.5">Notes</div>
                  <div className="text-xs text-foreground">{activeAlarm.notes}</div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleSnooze}
                className="flex-1 px-3 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                Snooze 5m
              </button>
              <Link
                href="/telecaller/leads"
                onClick={handleDismiss}
                className="flex-1 px-3 py-2.5 rounded-xl bg-foreground text-background hover:opacity-90 text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Open Leads
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
