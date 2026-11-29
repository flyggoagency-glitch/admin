"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  PhoneCall, 
  CalendarCheck, 
  CalendarDays, 
  History, 
  MessageSquareText, 
  Settings, 
  LogOut,
  X,
  AlertCircle,
  Clock
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { signOut, onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, getDocs, addDoc, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'framer-motion';
import { useModal } from '@/components/CustomModalProvider';

export function TelecallerSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { showAlert } = useModal();

  const [user, setUser] = useState<User | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const initialLoad = useRef(true);

  // Sign out modal states
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showEarlySignOutModal, setShowEarlySignOutModal] = useState(false);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportData, setReportData] = useState({ interested: 0, converted: 0 });
  const [workNote, setWorkNote] = useState('');
  const [earlyReason, setEarlyReason] = useState('');

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | undefined;
    
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        const q = query(
          collection(db, 'team_messages'),
          where('read', '==', false)
        );

        if (unsubscribeSnapshot) unsubscribeSnapshot();

        unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
          let count = 0;
          let hasNew = false;
          
          snapshot.docChanges().forEach(change => {
            if (change.type === "added") {
              const data = change.doc.data();
              if (data.uid !== currentUser.uid && data.roomId && data.roomId.includes(currentUser.email!)) {
                hasNew = true;
              }
            }
          });

          snapshot.forEach((doc) => {
            const data = doc.data();
            if (data.uid !== currentUser.uid && data.roomId && data.roomId.includes(currentUser.email!)) {
              count++;
            }
          });

          setUnreadCount(count);

          if (initialLoad.current) {
            initialLoad.current = false;
          } else if (hasNew) {
            const tone = localStorage.getItem("notificationTone") || "/tones/tone1.wav";
            const audio = new Audio(tone);
            audio.play().catch(() => {});
          }
        }, (err) => console.warn("Telecaller snapshot err:", err));
      } else {
        if (unsubscribeSnapshot) unsubscribeSnapshot();
        setUnreadCount(0);
      }
    });
    
    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const menuItems = [
    { name: 'Dashboard', href: '/telecaller/dashboard', icon: LayoutDashboard },
    { name: 'Leads & Calls', href: '/telecaller/leads', icon: PhoneCall },
    { name: 'Attendance', href: '/telecaller/attendance', icon: CalendarCheck },
    { name: 'Calendar', href: '/telecaller/calendar', icon: CalendarDays },
    { name: 'History', href: '/telecaller/history', icon: History },
    { name: 'Team Chat', href: '/telecaller/chat', icon: MessageSquareText, showBadge: true },
    { name: 'Settings', href: '/telecaller/settings', icon: Settings },
  ];

  const fetchDailyReport = async () => {
    setIsLoadingReport(true);
    if (user?.email) {
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const q = query(collection(db, 'leads'), where('createdBy', '==', user.email));
        const querySnapshot = await getDocs(q);
        
        let newInterested = 0;
        let convertedToday = 0;

        querySnapshot.forEach((doc) => {
          const data = doc.data();
          const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : (data.createdAt ? new Date(data.createdAt) : null);
          const completedAt = data.completedAt?.toDate ? data.completedAt.toDate() : (data.completedAt ? new Date(data.completedAt) : null);
          
          if (createdAt && createdAt >= today && data.status !== 'Converted' && data.status !== 'Dead') {
            newInterested++;
          }
          
          if (completedAt && completedAt >= today && data.status === 'Converted') {
            convertedToday++;
          }
        });

        setReportData({ interested: newInterested, converted: convertedToday });
      } catch (error) {
        console.error("Failed to fetch report data", error);
      }
    }
    setIsLoadingReport(false);
  };

  const handleSignOutClick = async () => {
    // Temporarily disabled for testing: re-enable 6:00 PM shift guard after testing
    // const currentHour = new Date().getHours();
    // if (currentHour < 18) {
    //   await showAlert({
    //     title: "Shift Active",
    //     message: "Can't sign out before shift ends (6:00 PM).",
    //     type: "warning"
    //   });
    //   return;
    // }

    await fetchDailyReport();
    setShowSignOutModal(true);
  };

  const getTodayDocId = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const confirmSignOut = async (isEarly: boolean) => {
    if (!workNote.trim() || Number.isNaN(Number(workNote.trim())) || Number(workNote.trim()) < 0) {
      await showAlert({
        title: "Messages Count Required",
        message: "Please enter the number of messages received today.",
        type: "warning"
      });
      return;
    }

    if (isEarly && !earlyReason.trim()) {
      await showAlert({
        title: "Reason Required",
        message: "Please enter your reason for signing out before 5:00 PM.",
        type: "warning"
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = new Date();
      const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const docId = getTodayDocId();

      // 1. Update Attendance Record in Firestore
      if (user) {
        const attendanceRef = doc(db, 'users', user.uid, 'attendance', docId);
        await setDoc(attendanceRef, {
          checkOutTime: timeString,
          isEarlySignOut: isEarly,
          ...(isEarly ? { earlyReason: earlyReason.trim() } : {}),
          workNote: workNote.trim(),
          messagesReceivedToday: Number(workNote.trim()),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // 2. Send Sign-out Report message to Founder
        if (user.email) {
          try {
            const usersSnap = await getDocs(collection(db, 'users'));
            if (!usersSnap.empty) {
              const founderDoc = usersSnap.docs.find(d => d.data().role === 'Founder') || usersSnap.docs[0];
              const founderUid = founderDoc.id;
              const roomId = `${founderUid}_${user.email}`;
              
              const earlyHeader = isEarly ? `⚠️ **EARLY SIGN-OUT (Reason: ${earlyReason.trim()})**\n\n` : '';
              await addDoc(collection(db, 'team_messages'), {
                text: `${earlyHeader}👋 I have signed out for the day. \n\n📊 **Daily Summary:**\n- Total New Interested: **${reportData.interested}**\n- Converted Today: **${reportData.converted}**\n- Messages Received Today: **${workNote.trim()}**`,
                uid: user.uid,
                roomId: roomId,
                createdAt: serverTimestamp(),
                senderName: user.displayName || user.email.split('@')[0],
                senderRole: 'Telecaller',
                senderPicUrl: user.photoURL || '',
                read: false
              });
            }
          } catch (msgErr) {
            console.error("Failed to send sign-out message to founder:", msgErr);
          }
        }
      }

      await signOut(auth);
      router.push('/login');
    } catch (error) {
      console.error("Error signing out:", error);
      await showAlert({
        title: "Sign Out Error",
        message: "Failed to complete sign out. Please check your connection.",
        type: "error"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <aside className="w-64 h-screen bg-card flex flex-col fixed left-0 top-0 border-r border-border z-50">
        <div className="p-6 flex items-center space-x-3">
          <span className="text-xl font-bold tracking-tight text-foreground">Flyggo Portal</span>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto hide-scrollbar">
          {menuItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "flex items-center justify-between px-4 py-3 rounded-xl transition-all group",
                  isActive 
                    ? "bg-foreground/5 text-foreground font-semibold" 
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground hover:translate-x-1"
                )}
              >
                <div className="flex items-center">
                  <Icon className={cn(
                    "w-5 h-5 mr-3 transition-colors",
                    isActive ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                  )} />
                  {item.name}
                </div>
                {item.showBadge && unreadCount > 0 && (
                  <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        
        <div className="mt-auto p-4 border-t border-border space-y-4">
          <div className="px-4 py-3 text-xs text-muted-foreground bg-secondary/30 rounded-xl">
            <p className="font-semibold mb-1 text-foreground">Telecaller Portal</p>
            <p>Manage leads, follow-ups, and track your call performance.</p>
          </div>
          
          <button 
            onClick={handleSignOutClick}
            className="flex items-center justify-center space-x-2 px-4 py-2 w-full rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="font-medium text-sm">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Standard Sign-Out Modal (5:00 PM or after) */}
      <AnimatePresence>
        {showSignOutModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border p-6 rounded-2xl shadow-xl max-w-sm w-full relative"
            >
              <button 
                onClick={() => setShowSignOutModal(false)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-xl font-bold text-foreground mb-4">Daily Report & Sign Out</h2>
              
              {isLoadingReport ? (
                <div className="flex justify-center items-center h-24">
                  <p className="text-sm text-muted-foreground">Generating report...</p>
                </div>
              ) : (
                <div className="space-y-4 mb-4">
                  <div className="flex justify-between items-center p-3 bg-secondary/30 rounded-xl border border-border">
                    <span className="text-sm font-medium text-muted-foreground">Total New Interested:</span>
                    <span className="text-xl font-bold text-foreground">{reportData.interested}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                    <span className="text-sm font-medium text-emerald-700">Converted Today:</span>
                    <span className="text-xl font-bold text-emerald-700">{reportData.converted}</span>
                  </div>
                </div>
              )}

              <div className="mb-6">
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  No. of Messages Received Today <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={workNote}
                  onChange={(e) => setWorkNote(e.target.value)}
                  placeholder="Enter number of messages received today..."
                  className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                />
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => setShowSignOutModal(false)}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 rounded-xl border border-border text-foreground hover:bg-secondary/50 font-medium transition-colors text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => confirmSignOut(false)}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 rounded-xl bg-foreground text-background hover:opacity-90 font-medium transition-opacity flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                >
                  {isSubmitting ? "Signing out..." : (
                    <>
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Early Sign-Out Modal (Before 5:00 PM) */}
      <AnimatePresence>
        {showEarlySignOutModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl relative"
            >
              <button 
                onClick={() => setShowEarlySignOutModal(false)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">Early Sign Out</h2>
                  <p className="text-xs text-muted-foreground">Standard Telecaller shift ends at 5:00 PM</p>
                </div>
              </div>

              <div className="space-y-3 mb-4">
                <div className="flex justify-between items-center p-3 bg-secondary/30 rounded-xl border border-border">
                  <span className="text-xs font-medium text-muted-foreground">Total New Interested:</span>
                  <span className="text-lg font-bold text-foreground">{reportData.interested}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                  <span className="text-xs font-medium text-emerald-700">Converted Today:</span>
                  <span className="text-lg font-bold text-emerald-700">{reportData.converted}</span>
                </div>
              </div>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    Reason for Leaving Early <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={earlyReason}
                    onChange={(e) => setEarlyReason(e.target.value)}
                    placeholder="Doctor appointment, emergency..."
                    className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    No. of Messages Received Today <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={workNote}
                    onChange={(e) => setWorkNote(e.target.value)}
                    placeholder="Enter number of messages received today..."
                    className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowEarlySignOutModal(false)}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 font-medium transition-colors disabled:opacity-50 text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => confirmSignOut(true)}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-medium transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
                >
                  {isSubmitting ? "Submitting..." : (
                    <>
                      <LogOut className="w-4 h-4" />
                      Confirm Early Exit
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export default TelecallerSidebar;
