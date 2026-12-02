"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { FounderSidebar } from '@/components/FounderSidebar';
import { TopNav } from '@/components/TopNav';
import { FounderTaskReminder } from '@/components/FounderTaskReminder';

export default function FounderLayout({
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
        return;
      }

      const email = user.email || '';
      if (email === 'founder@flyggo.in' || email === 'founder@flyggo.com') {
        setIsAuthorized(true);
        return;
      }

      try {
        const q = query(collection(db, 'team_members'), where("email", "==", email));
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          const memberData = querySnapshot.docs[0].data();
          const role = memberData.role?.toLowerCase() || 'developer';

          if (role === 'founder') {
            setIsAuthorized(true);
            return;
          } else if (role === 'telecaller') {
            router.replace('/telecaller/dashboard');
            return;
          } else {
            router.replace('/developer/dashboard');
            return;
          }
        } else {
          router.replace('/login');
        }
      } catch (error) {
        console.error("Founder access verification failed:", error);
        router.replace('/developer/dashboard');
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
    <div className="flex min-h-screen bg-background">
      <FounderSidebar />
      <FounderTaskReminder />
      <div className="flex-1 ml-64 flex flex-col relative">
        <TopNav />
        <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
