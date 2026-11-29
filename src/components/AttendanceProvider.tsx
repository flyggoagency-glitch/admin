"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, query, collection, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { isAttendanceForDate } from '@/lib/attendance';

interface AttendanceContextType {
  hasMarkedAttendance: boolean;
  attendanceData: any | null;
  markAttendance: (task: string, description: string, otherTaskName?: string) => Promise<void>;
  isLoading: boolean;
  deliveredProjects: number;
  handleDeliverProject: () => void;
  user: User | null;
  userRole: string | null;
}

const AttendanceContext = createContext<AttendanceContextType | undefined>(undefined);

export function AttendanceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [hasMarkedAttendance, setHasMarkedAttendance] = useState(false);
  const [attendanceData, setAttendanceData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [deliveredProjects, setDeliveredProjects] = useState(0);

  const getTodayDocId = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const getTodayDateFormatted = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy}`;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          if (currentUser.email) {
            const q = query(collection(db, 'team_members'), where("email", "==", currentUser.email));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
              setUserRole(querySnapshot.docs[0].data().role?.toLowerCase() || 'developer');
            }
          }

          const primaryDocId = getTodayDocId();
          const attendanceRef = doc(db, 'users', currentUser.uid, 'attendance', primaryDocId);
          let docSnap = await getDoc(attendanceRef);
          
          if (!docSnap.exists()) {
            const today = new Date();
            const unpadded = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
            if (unpadded !== primaryDocId) {
              docSnap = await getDoc(doc(db, 'users', currentUser.uid, 'attendance', unpadded));
            }
          }

          // Fallback: check all docs in user's attendance collection if ID wasn't matched directly
          if (!docSnap.exists()) {
            try {
              const allAttSnap = await getDocs(collection(db, 'users', currentUser.uid, 'attendance'));
              const todayDoc = allAttSnap.docs.find(d => isAttendanceForDate(d));
              if (todayDoc) {
                docSnap = todayDoc as any;
              }
            } catch {
              // Ignore fallback error
            }
          }

          if (docSnap.exists()) {
            const data = docSnap.data();
            setHasMarkedAttendance(true);
            setAttendanceData(data);
            if (currentUser.email) {
              await setDoc(doc(db, 'users', currentUser.uid), {
                email: currentUser.email.trim().toLowerCase(),
                lastAttendanceDate: data.dateId || getTodayDocId(),
                lastAttendanceStatus: data.status || 'Present',
                lastCheckInTime: data.timeString || data.checkInTime || '--:--',
                lastTask: data.task || 'N/A',
                lastDescription: data.description || '',
                lastAttendanceTimestamp: data.timestamp || Date.now(),
                updatedAt: serverTimestamp()
              }, { merge: true }).catch(() => {});
            }
          } else {
            setHasMarkedAttendance(false);
          }
        } catch (error) {
          console.error("Failed to load attendance from Firebase:", error);
          setHasMarkedAttendance(false);
        }
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const markAttendance = async (task: string, description: string, otherTaskName?: string) => {
    if (!user) return;
    
    const attendanceRef = doc(db, 'users', user.uid, 'attendance', getTodayDocId());
    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // Check if late (after 9:30 AM), BUT ignore for telecallers
    const cutoff = new Date();
    cutoff.setHours(9, 30, 0, 0);
    const isLate = userRole !== 'telecaller' && now > cutoff;

    const finalTaskName = task === 'Other' ? otherTaskName || 'Unspecified' : task;

    const unpaddedDate = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const paddedDate = getTodayDocId();
    const formattedDate = getTodayDateFormatted();

    const newData = {
      task: finalTaskName,
      description,
      timestamp: Date.now(),
      timeString,
      checkInTime: timeString,
      isLate,
      status: isLate ? 'Late' : 'Present',
      date: formattedDate,
      dateId: paddedDate,
      isoDate: paddedDate,
      unpaddedDate,
      email: (user.email || 'Unknown').trim().toLowerCase(),
      uid: user.uid,
      role: userRole || 'developer',
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(attendanceRef, newData, { merge: true });
      setHasMarkedAttendance(true);
      setAttendanceData(newData);

      // Sync uid and today's attendance summary onto users/{uid} (always writable by the signed-in user) and team_members
      if (user.email) {
        const normEmail = user.email.trim().toLowerCase();
        await setDoc(doc(db, 'users', user.uid), {
          email: normEmail,
          role: userRole || 'developer',
          lastAttendanceDate: paddedDate,
          lastAttendanceStatus: newData.status,
          lastCheckInTime: timeString,
          lastTask: finalTaskName,
          lastDescription: description,
          lastAttendanceTimestamp: newData.timestamp,
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => {});

        try {
          const tmSnap = await getDocs(collection(db, 'team_members'));
          const matchingDoc = tmSnap.docs.find(
            (d) => (d.data().email || '').trim().toLowerCase() === normEmail
          );
          if (matchingDoc) {
            await updateDoc(doc(db, 'team_members', matchingDoc.id), {
              uid: user.uid,
              lastAttendanceDate: paddedDate,
              lastAttendanceStatus: newData.status,
              lastCheckInTime: timeString,
              lastTask: finalTaskName,
              lastDescription: description,
              lastAttendanceTimestamp: newData.timestamp
            });
          }
        } catch {
          // Ignore team_members sync error if permissions restrict it
        }
      }
    } catch (error) {
      console.error("Failed to mark attendance:", error);
      throw error;
    }
  };

  const handleDeliverProject = () => {
    setDeliveredProjects(prev => prev + 1);
  };

  return (
    <AttendanceContext.Provider 
      value={{ 
        hasMarkedAttendance, 
        attendanceData,
        markAttendance,
        isLoading,
        deliveredProjects,
        handleDeliverProject,
        user,
        userRole
      }}
    >
      {children}
    </AttendanceContext.Provider>
  );
}

export function useAttendance() {
  const context = useContext(AttendanceContext);
  if (context === undefined) {
    throw new Error('useAttendance must be used within an AttendanceProvider');
  }
  return context;
}
