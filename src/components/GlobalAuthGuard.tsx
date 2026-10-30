"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

export function GlobalAuthGuard() {
  const router = useRouter();

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = undefined;
      }

      if (user && user.email) {
        const emailLower = user.email.toLowerCase();
        // Built-in founder accounts bypass the team_members removal check
        if (emailLower === 'founder@flyggo.in' || emailLower === 'founder@flyggo.com') {
          return;
        }

        const q = query(collection(db, 'team_members'), where("email", "==", user.email));
        
        unsubscribeSnapshot = onSnapshot(q, async (snapshot) => {
          if (snapshot.empty) {
            console.warn("Account removed from team_members. Forcing sign out.");
            try {
              await signOut(auth);
            } catch (err) {
              console.error(err);
            }
            router.push('/login?error=' + encodeURIComponent('kindly contact team'));
          } else {
            const memberData = snapshot.docs[0].data();
            const status = (memberData.status || 'active').toLowerCase();
            if (status === 'inactive') {
              console.warn("Account marked inactive in team_members. Forcing sign out.");
              try {
                await signOut(auth);
              } catch (err) {
                console.error(err);
              }
              router.push('/login?error=' + encodeURIComponent('kindly contact team'));
            }
          }
        }, async (error) => {
          console.warn("Auth guard listener error (likely account deleted):", error);
          try {
            await signOut(auth);
          } catch (err) {}
          router.push('/login?error=' + encodeURIComponent('kindly contact team'));
        });
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [router]);

  return null;
}
