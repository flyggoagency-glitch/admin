"use client";

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export function RoleGuard() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user?.email) {
        const emailLower = user.email.toLowerCase();
        const isFounderEmail = emailLower === 'founder@flyggo.in' || emailLower === 'founder@flyggo.com';

        if (isFounderEmail) {
          if (pathname === '/login' || pathname === '/') {
            router.replace('/founder/dashboard');
          }
          return;
        }

        try {
          const q = query(collection(db, 'team_members'), where("email", "==", user.email));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const memberData = querySnapshot.docs[0].data();
            const role = (memberData.role || '').toLowerCase();
            const status = (memberData.status || 'active').toLowerCase();

            if (status === 'inactive') {
              await signOut(auth);
              router.replace('/login?error=' + encodeURIComponent('kindly contact team'));
              return;
            }

            if (role === 'founder') {
              if (pathname === '/login' || pathname === '/') {
                router.replace('/founder/dashboard');
              }
            } else if (role === 'telecaller') {
              if (pathname.startsWith('/founder') || pathname.startsWith('/developer') || pathname === '/login' || pathname === '/') {
                router.replace('/telecaller/dashboard');
              }
            } else if (role === 'developer') {
              if (pathname.startsWith('/founder') || pathname.startsWith('/telecaller') || pathname === '/login' || pathname === '/') {
                router.replace('/developer/dashboard');
              }
            } else {
              // Any other team member defaults to developer dashboard
              if (pathname.startsWith('/founder') || pathname.startsWith('/telecaller') || pathname === '/login' || pathname === '/') {
                router.replace('/developer/dashboard');
              }
            }
          } else {
            // User not found in team_members and not a founder
            if (pathname.startsWith('/founder') || pathname.startsWith('/developer') || pathname.startsWith('/telecaller')) {
              await signOut(auth);
              router.replace('/login?error=' + encodeURIComponent('kindly contact team'));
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
