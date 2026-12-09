import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from '@/lib/firebase';

export const NOTIFICATION_TONES = [
  { value: '/tones/tone1.wav', label: 'Tone 1 (Standard Pop)' },
  { value: '/tones/tone2.wav', label: 'Tone 2 (Double Chime)' },
  { value: '/tones/tone3.wav', label: 'Tone 3 (Soft Pluck)' },
  { value: '/tones/tone4.wav', label: 'Tone 4 (Crystal Bell)' },
  { value: '/tones/tone5.wav', label: 'Tone 5 (Ascending Arp)' },
  { value: '/tones/tone6.wav', label: 'Tone 6 (Warm Marimba)' },
  { value: '/tones/tone7.wav', label: 'Tone 7 (Digital Ping)' },
  { value: '/tones/tone8.wav', label: 'Tone 8 (Gentle Triad)' }
] as const;

export function getStartOfTodayMs(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getMessageCreatedAtMs(createdAt: unknown): number | null {
  if (!createdAt) return null;
  if (typeof (createdAt as { toDate?: () => Date }).toDate === 'function') {
    return (createdAt as { toDate: () => Date }).toDate().getTime();
  }
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'number') return createdAt;
  return null;
}

export function formatChatDateDivider(createdAt: unknown): string {
  const ms = getMessageCreatedAtMs(createdAt);
  if (!ms) return 'Today';
  const msgDate = new Date(ms);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (msgDate.toDateString() === today.toDateString()) return 'Today';
  if (msgDate.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return msgDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function isExpiredPeerMessage(
  roomId: unknown,
  createdAt: unknown,
  startOfTodayMs = getStartOfTodayMs()
): boolean {
  if (typeof roomId !== 'string' || !roomId.startsWith('peer_')) return false;
  const ms = getMessageCreatedAtMs(createdAt);
  return ms !== null && ms < startOfTodayMs;
}

/**
 * Resolves the Founder's UID using rule-compliant scoped queries.
 */
export async function resolveFounderUid(): Promise<string | null> {
  try {
    let founderSnap = await getDocs(
      query(collection(db, 'users'), where('role', 'in', ['Founder', 'founder']))
    );
    if (founderSnap.empty) {
      founderSnap = await getDocs(
        query(collection(db, 'users'), where('email', 'in', ['founder@flyggo.in', 'founder@flyggo.com']))
      );
    }
    if (!founderSnap.empty) {
      return founderSnap.docs[0].id;
    }
  } catch {
    // Fallback to team_members if users query is restricted
  }

  try {
    const tmSnap = await getDocs(collection(db, 'team_members'));
    const fDoc = tmSnap.docs.find((d) => {
      const data = d.data();
      const email = String(data.email || '').trim().toLowerCase();
      const role = String(data.role || '').trim().toLowerCase();
      return role === 'founder' || email === 'founder@flyggo.in' || email === 'founder@flyggo.com';
    });
    if (fDoc?.data()?.uid) {
      return String(fDoc.data().uid);
    }
  } catch {
    // Ignore fallback error
  }

  return null;
}

/**
 * Subscribes to unread chat messages for a non-founder team member
 * using roomId-scoped queries permitted by Firestore Security Rules.
 */
export async function subscribeToMemberUnreadMessages(
  currentUser: User,
  initialLoadRef: { current: boolean },
  onCountChange: (count: number) => void
): Promise<() => void> {
  if (!currentUser.email) {
    onCountChange(0);
    return () => {};
  }

  const rawEmail = currentUser.email.trim();
  const myEmail = rawEmail.toLowerCase();
  const roomIds = new Set<string>();

  // 1. Resolve Founder UID room(s)
  try {
    let founderSnap = await getDocs(
      query(collection(db, 'users'), where('role', 'in', ['Founder', 'founder']))
    );
    if (founderSnap.empty) {
      founderSnap = await getDocs(
        query(collection(db, 'users'), where('email', 'in', ['founder@flyggo.in', 'founder@flyggo.com']))
      );
    }
    founderSnap.docs.forEach((fDoc) => {
      roomIds.add(`${fDoc.id}_${rawEmail}`);
      roomIds.add(`${fDoc.id}_${myEmail}`);
    });
  } catch {
    // Ignore founder lookup failure
  }

  // 2. Resolve same-team peer rooms
  try {
    const teamsSnap = await getDocs(
      query(collection(db, 'teams'), where('memberEmails', 'array-contains', myEmail))
    );
    teamsSnap.docs.forEach((tDoc) => {
      const members = Array.isArray(tDoc.data().memberEmails) ? tDoc.data().memberEmails : [];
      members.forEach((m: unknown) => {
        const peerEmail = String(m || '').trim().toLowerCase();
        if (peerEmail && peerEmail !== myEmail) {
          const pair = [myEmail, peerEmail].sort().join('_');
          roomIds.add(`peer_${pair}`);
        }
      });
    });
  } catch {
    // Ignore teams lookup failure
  }

  const targetRooms = Array.from(roomIds).slice(0, 30);
  if (targetRooms.length === 0) {
    onCountChange(0);
    return () => {};
  }

  const q = query(
    collection(db, 'team_messages'),
    where('roomId', 'in', targetRooms)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const startOfTodayMs = getStartOfTodayMs();
      let count = 0;
      let hasNew = false;

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          if (
            data.uid !== currentUser.uid &&
            data.read === false &&
            !isExpiredPeerMessage(data.roomId, data.createdAt, startOfTodayMs)
          ) {
            hasNew = true;
          }
        }
      });

      snapshot.forEach((d) => {
        const data = d.data();
        if (
          data.uid !== currentUser.uid &&
          data.read === false &&
          !isExpiredPeerMessage(data.roomId, data.createdAt, startOfTodayMs)
        ) {
          count++;
        }
      });

      onCountChange(count);

      if (initialLoadRef.current) {
        initialLoadRef.current = false;
      } else if (hasNew) {
        const tone = localStorage.getItem('notificationTone') || '/tones/tone1.wav';
        const audio = new Audio(tone);
        audio.play().catch(() => {});
      }
    },
    (err) => {
      console.warn('Member unread snapshot error:', err);
    }
  );
}
