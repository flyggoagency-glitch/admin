"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  CheckSquare, 
  CalendarCheck, 
  Calendar, 
  MessageSquare, 
  Settings, 
  LogOut, 
  History, 
  AlertCircle,
  Clock,
  X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs, doc, setDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'framer-motion';
import { useModal } from '@/components/CustomModalProvider';

const navItems = [
  { name: 'Dashboard', href: '/developer/dashboard', icon: LayoutDashboard },
  { name: 'My Tasks', href: '/developer/tasks', icon: CheckSquare },
  { name: 'Attendance', href: '/developer/attendance', icon: CalendarCheck },
  { name: 'Calendar', href: '/developer/calendar', icon: Calendar },
  { name: 'History', href: '/developer/history', icon: History },
  { name: 'Team Chat', href: '/developer/chat', icon: MessageSquare, showBadge: true },
  { name: 'Settings', href: '/developer/settings', icon: Settings },
];

export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { showAlert } = useModal();

  const [unreadCount, setUnreadCount] = useState(0);
  const initialLoad = useRef(true);
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showEarlySignOutModal, setShowEarlySignOutModal] = useState(false);
  const [workNote, setWorkNote] = useState("");
  const [earlyReason, setEarlyReason] = useState("");
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [completedToday, setCompletedToday] = useState(0);
  const [activeProjects, setActiveProjects] = useState(0);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | undefined;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setCurrentUserEmail(currentUser.email);
        const q = query(collection(db, "team_messages"), where("read", "==", false));
        if (unsubscribeSnapshot) unsubscribeSnapshot();
        unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
          let count = 0;
          let hasNew = false;
          snapshot.docChanges().forEach(change => {
            if (change.type === "added") {
              const data = change.doc.data();
              if (data.uid !== currentUser.uid && data.roomId && data.roomId.includes(currentUser.email)) {
                hasNew = true;
              }
            }
          });
          snapshot.forEach(d => {
            const data = d.data();
            if (data.uid !== currentUser.uid && typeof data.read !== "undefined" && data.roomId && data.roomId.includes(currentUser.email)) {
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
        }, (err) => console.warn("Dev snapshot err:", err));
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

  const fetchProjectStats = async () => {
    setIsLoadingStats(true);
    try {
      if (auth.currentUser?.email) {
        const q = query(collection(db, "projects"), where("assignee", "==", auth.currentUser.email));
        const snap = await getDocs(q);
        
        let active = 0;
        let compToday = 0;
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        
        snap.forEach(d => {
          const data = d.data();
          if (data.status !== "Completed") {
            active++;
          } else if (data.completedAt) {
            const compDate = data.completedAt.toDate ? data.completedAt.toDate() : new Date(data.completedAt);
            if (compDate >= startOfToday) {
              compToday++;
            }
          }
        });
        
        setActiveProjects(active);
        setCompletedToday(compToday);
      }
    } catch (e) {
      console.error("Error fetching project stats:", e);
    } finally {
      setIsLoadingStats(false);
    }
  };

  const handleSignOutClick = async () => {
    await fetchProjectStats();
    const currentHour = new Date().getHours();
    
    // Developer designated sign-out time is 6:00 PM (18:00)
    if (currentHour < 18) {
      setShowEarlySignOutModal(true);
    } else {
      setShowSignOutModal(true);
    }
  };

  const getTodayDocId = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const confirmSignOut = async (isEarly: boolean) => {
    if (!workNote.trim()) {
      await showAlert({
        title: "Work Note Required",
        message: "Please write a brief note on what you worked on today.",
        type: "warning"
      });
      return;
    }

    if (isEarly && !earlyReason.trim()) {
      await showAlert({
        title: "Reason Required",
        message: "Please enter your reason for leaving before 6:00 PM.",
        type: "warning"
      });
      return;
    }

    setIsSubmittingNote(true);
    try {
      const now = new Date();
      const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const docId = getTodayDocId();

      // 1. Update Attendance Record in Firestore
      if (auth.currentUser) {
        const attendanceRef = doc(db, 'users', auth.currentUser.uid, 'attendance', docId);
        await setDoc(attendanceRef, {
          checkOutTime: timeString,
          isEarlySignOut: isEarly,
          ...(isEarly ? { earlyReason: earlyReason.trim() } : {}),
          workNote: workNote.trim(),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // 2. Send Sign-out Report message to Founder
        if (currentUserEmail) {
          const usersSnap = await getDocs(collection(db, "users"));
          if (!usersSnap.empty) {
            const founderDoc = usersSnap.docs.find(d => d.data().role === "Founder") || usersSnap.docs[0];
            const founderUid = founderDoc.id;
            const roomId = `${founderUid}_${currentUserEmail}`;
            
            const earlyHeader = isEarly ? `⚠️ **EARLY SIGN-OUT (Reason: ${earlyReason.trim()})**\n\n` : '';
            await addDoc(collection(db, "team_messages"), {
              text: `${earlyHeader}👋 I have signed out for the day.\n\n📊 **Daily Report:**\n• Projects Completed Today: ${completedToday}\n• Active Projects Remaining: ${activeProjects}\n\n📝 **Work Note:**\n${workNote.trim()}`,
              uid: auth.currentUser.uid,
              roomId: roomId,
              createdAt: serverTimestamp(),
              senderName: auth.currentUser.displayName || currentUserEmail.split("@")[0],
              senderRole: "Developer",
              senderPicUrl: auth.currentUser.photoURL || "",
              read: false
            });
          }
        }
      }

      await signOut(auth);
      router.push("/login");
    } catch (error) {
      console.error("Error signing out:", error);
      await showAlert({
        title: "Sign Out Error",
        message: "Failed to complete sign out. Please check your internet connection.",
        type: "error"
      });
    } finally {
      setIsSubmittingNote(false);
    }
  };

  return (
    <>
      <aside className="w-64 h-screen bg-card flex flex-col fixed left-0 top-0 border-r border-border z-50">
        <div className="p-6 flex items-center space-x-3">
          <span className="text-xl font-bold tracking-tight text-foreground">Flyggo Portal</span>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto hide-scrollbar">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-200 group",
                  isActive 
                    ? "bg-secondary text-secondary-foreground shadow-sm" 
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                )}
              >
                <div className="flex items-center space-x-3">
                  <Icon className={cn(
                    "w-5 h-5 transition-colors",
                    isActive ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                  )} />
                  <span className="font-medium text-sm">{item.name}</span>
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

        <div className="p-4 border-t border-border space-y-2">
          <button 
            onClick={handleSignOutClick}
            className="flex items-center space-x-3 px-3 py-2.5 w-full rounded-xl text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-all"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium text-sm">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Standard Sign-Out Modal (6:00 PM or after) */}
      <AnimatePresence>
        {showSignOutModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-md shadow-2xl relative"
            >
              <button 
                onClick={() => setShowSignOutModal(false)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-xl font-bold mb-1">Sign Out For Today</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Please review your daily activity and leave a work note before signing out.
              </p>
              
              <div className="flex gap-4 mb-4">
                <div className="flex-1 bg-secondary/50 rounded-xl p-3 border border-border">
                  <div className="text-xs text-muted-foreground mb-1">Completed Today</div>
                  <div className="text-xl font-bold text-emerald-500">
                    {isLoadingStats ? "..." : completedToday}
                  </div>
                </div>
                <div className="flex-1 bg-secondary/50 rounded-xl p-3 border border-border">
                  <div className="text-xs text-muted-foreground mb-1">Active Projects</div>
                  <div className="text-xl font-bold text-blue-500">
                    {isLoadingStats ? "..." : activeProjects}
                  </div>
                </div>
              </div>
              
              <div className="mb-6">
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Daily Work Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={workNote}
                  onChange={(e) => setWorkNote(e.target.value)}
                  placeholder="Finished the UI for the dashboard, fixed bug in notifications..."
                  className="w-full h-28 px-4 py-3 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none text-foreground"
                />
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowSignOutModal(false)}
                  disabled={isSubmittingNote}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 font-medium transition-colors disabled:opacity-50 text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => confirmSignOut(false)}
                  disabled={isSubmittingNote}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-foreground text-background hover:opacity-90 font-medium transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
                >
                  {isSubmittingNote ? "Saving..." : (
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

      {/* Custom Early Sign-Out Modal (Before 6:00 PM) */}
      <AnimatePresence>
        {showEarlySignOutModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-md shadow-2xl relative"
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
                  <p className="text-xs text-muted-foreground">Standard Developer shift ends at 6:00 PM</p>
                </div>
              </div>

              <div className="flex gap-4 mb-4">
                <div className="flex-1 bg-secondary/50 rounded-xl p-3 border border-border">
                  <div className="text-xs text-muted-foreground mb-1">Completed Today</div>
                  <div className="text-xl font-bold text-emerald-500">
                    {isLoadingStats ? "..." : completedToday}
                  </div>
                </div>
                <div className="flex-1 bg-secondary/50 rounded-xl p-3 border border-border">
                  <div className="text-xs text-muted-foreground mb-1">Active Projects</div>
                  <div className="text-xl font-bold text-blue-500">
                    {isLoadingStats ? "..." : activeProjects}
                  </div>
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
                    placeholder="Medical appointment, personal emergency..."
                    className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    Daily Work Note <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={workNote}
                    onChange={(e) => setWorkNote(e.target.value)}
                    placeholder="Briefly describe what you worked on today..."
                    className="w-full h-24 px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none text-foreground"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowEarlySignOutModal(false)}
                  disabled={isSubmittingNote}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 font-medium transition-colors disabled:opacity-50 text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => confirmSignOut(true)}
                  disabled={isSubmittingNote}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-medium transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
                >
                  {isSubmittingNote ? "Submitting..." : (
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
