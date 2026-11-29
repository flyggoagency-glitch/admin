"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { TopNav } from '@/components/TopNav';
import { TelecallerSidebar } from '@/components/TelecallerSidebar';

import { AttendanceProvider } from '@/components/AttendanceProvider';
import { GlobalAttendanceModal } from '@/components/GlobalAttendanceModal';
import { GlobalUpdateBlocker } from '@/components/GlobalUpdateBlocker';
import { GlobalAuthGuard } from '@/components/GlobalAuthGuard';
import { TelecallerFollowUpAlarm } from '@/components/TelecallerFollowUpAlarm';

export default function TelecallerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace('/login');
      } else {
        // Enforce telecaller role protection
        if (user.email === 'founder@flyggo.in' || user.email === 'founder@flyggo.com') {
          router.replace('/founder/dashboard');
          return;
        }
        
        try {
          const q = query(collection(db, 'team_members'), where("email", "==", user.email));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const memberData = querySnapshot.docs[0].data();
            const role = memberData.role?.toLowerCase() || 'developer';
            if (role === 'founder') {
              router.replace('/founder/dashboard');
            } else if (role !== 'telecaller') {
              router.replace('/developer/dashboard');
            } else {
              setIsAuthorized(true);
            }
          } else {
            router.replace('/login');
          }
        } catch (error) {
          console.error("Error verifying telecaller role:", error);
          router.replace('/developer/dashboard');
        }
      }
    });

    return () => unsubscribe();
  }, [router]);

  if (isAuthorized !== true) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <AttendanceProvider>
      <div className="flex min-h-screen bg-background">
        <TelecallerSidebar />
        <div className="flex-1 ml-64 flex flex-col relative">
          <TopNav />
          <main className="flex-1 p-8 overflow-y-auto">
            <div className="max-w-7xl mx-auto">
              {children}
            </div>
          </main>
        </div>
      </div>
      <GlobalAttendanceModal />
      <GlobalUpdateBlocker />
      <GlobalAuthGuard />
      <TelecallerFollowUpAlarm />
    </AttendanceProvider>
  );
}
