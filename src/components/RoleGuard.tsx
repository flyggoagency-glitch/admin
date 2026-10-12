"use client";

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export function RoleGuard() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user?.email) {
        const isFounderEmail = user.email === 'founder@flyggo.in' || user.email === 'founder@flyggo.com';
        if (isFounderEmail) {
          if (!pathname.startsWith('/founder')) {
             router.replace('/founder/dashboard');
          }
          return;
        }

        try {
          const q = query(collection(db, 'team_members'), where("email", "==", user.email));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const memberData = querySnapshot.docs[0].data();
            const role = memberData.role?.toLowerCase() || 'developer';
            
            if (role === 'founder') {
              if (!pathname.startsWith('/founder')) {
                router.replace('/founder/dashboard');
              }
            } else if (role === 'telecaller') {
              if (pathname.startsWith('/founder') || pathname.startsWith('/developer')) {
                router.replace('/telecaller/dashboard');
              }
            } else {
              // Developer or other non-founder roles
              if (pathname.startsWith('/founder') || pathname.startsWith('/telecaller')) {
                router.replace('/developer/dashboard');
              }
            }
          } else {
            // User not found in team_members and not a founder
            if (pathname.startsWith('/founder') || pathname.startsWith('/developer') || pathname.startsWith('/telecaller')) {
              router.replace('/login');
            }
          }
        } catch (error) {
          console.error("RoleGuard Error:", error);
        }
      } else {
        if (pathname.startsWith('/founder') || pathname.startsWith('/developer') || pathname.startsWith('/telecaller')) {
          router.replace('/login');
        }
      }
    });

    return () => unsubscribe();
  }, [pathname, router]);

  return null;
}
