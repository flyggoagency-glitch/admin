/**
 * Shared Attendance Utilities
 * Handles all date formatting variants, status normalization, and attendance record matching.
 */

/**
 * Returns all common string representations of a given date
 * e.g. "2026-11-03", "2026-11-3", "03/11/2026", "3/11/2026", "11/03/2026", "11/3/2026", etc.
 */
export function getDateKeys(date: Date = new Date()): string[] {
  const yyyy = date.getFullYear();
  const monthNum = date.getMonth() + 1;
  const dayNum = date.getDate();

  const mm = String(monthNum).padStart(2, '0');
  const m = String(monthNum);
  const dd = String(dayNum).padStart(2, '0');
  const d = String(dayNum);

  return [
    `${yyyy}-${mm}-${dd}`,     // "2026-11-03" (standard ISO date / padded)
    `${yyyy}-${m}-${d}`,       // "2026-11-3" (unpadded)
    `${dd}/${mm}/${yyyy}`,     // "03/11/2026" (UK/Indian format used by AttendanceProvider)
    `${d}/${m}/${yyyy}`,       // "3/11/2026"
    `${mm}/${dd}/${yyyy}`,     // "11/03/2026" (US format)
    `${m}/${d}/${yyyy}`,       // "11/3/2026"
    `${yyyy}/${mm}/${dd}`,     // "2026/11/03"
    `${yyyy}/${m}/${d}`,       // "2026/11/3"
    `${dd}-${mm}-${yyyy}`,     // "03-11-2026"
    `${d}-${m}-${yyyy}`        // "3-11-2026"
  ];
}

/**
 * Formats a Date as YYYY-MM-DD (padded)
 */
export function formatIsoDate(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats a Date as DD/MM/YYYY (display)
 */
export function formatDisplayDate(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Checks whether an attendance record (or Firestore DocumentSnapshot) matches a target date
 */
export function isAttendanceForDate(docOrSnap: any, targetDate: Date = new Date()): boolean {
  if (!docOrSnap) return false;

  const data = typeof docOrSnap.data === 'function' ? docOrSnap.data() : docOrSnap;
  const docId = docOrSnap.id || '';

  const validKeys = new Set(getDateKeys(targetDate));

  // 1. Check doc ID (e.g. "2026-11-03" or "2026-11-3")
  if (docId && validKeys.has(docId)) {
    return true;
  }

  // 2. Check data.dateId
  if (data?.dateId && validKeys.has(String(data.dateId))) {
    return true;
  }

  // 3. Check data.date
  if (data?.date && validKeys.has(String(data.date))) {
    return true;
  }

  // 4. Check data.isoDate or data.unpaddedDate
  if (data?.isoDate && validKeys.has(String(data.isoDate))) {
    return true;
  }
  if (data?.unpaddedDate && validKeys.has(String(data.unpaddedDate))) {
    return true;
  }

  const ty = targetDate.getFullYear();
  const tm = targetDate.getMonth();
  const td = targetDate.getDate();

  // 5. Check timestamp (ms, Firestore Timestamp, or seconds)
  if (data?.timestamp) {
    let tMs: number | null = null;
    if (typeof data.timestamp === 'number' && data.timestamp > 0) {
      tMs = data.timestamp;
    } else if (typeof data.timestamp.toMillis === 'function') {
      tMs = data.timestamp.toMillis();
    } else if (typeof data.timestamp.toDate === 'function') {
      tMs = data.timestamp.toDate().getTime();
    } else if (typeof data.timestamp.seconds === 'number') {
      tMs = data.timestamp.seconds * 1000;
    }
    if (tMs) {
      const t = new Date(tMs);
      if (t.getFullYear() === ty && t.getMonth() === tm && t.getDate() === td) {
        return true;
      }
    }
  }

  // 6. Check Firestore Timestamp updatedAt
  if (data?.updatedAt) {
    let uMs: number | null = null;
    if (typeof data.updatedAt === 'number' && data.updatedAt > 0) {
      uMs = data.updatedAt;
    } else if (typeof data.updatedAt.toMillis === 'function') {
      uMs = data.updatedAt.toMillis();
    } else if (typeof data.updatedAt.toDate === 'function') {
      uMs = data.updatedAt.toDate().getTime();
    } else if (typeof data.updatedAt.seconds === 'number') {
      uMs = data.updatedAt.seconds * 1000;
    }
    if (uMs) {
      const u = new Date(uMs);
      if (u.getFullYear() === ty && u.getMonth() === tm && u.getDate() === td) {
        return true;
      }
    }
  }

  // 7. Check Firestore Timestamp createdAt
  if (data?.createdAt) {
    let cMs: number | null = null;
    if (typeof data.createdAt === 'number' && data.createdAt > 0) {
      cMs = data.createdAt;
    } else if (typeof data.createdAt.toMillis === 'function') {
      cMs = data.createdAt.toMillis();
    } else if (typeof data.createdAt.toDate === 'function') {
      cMs = data.createdAt.toDate().getTime();
    } else if (typeof data.createdAt.seconds === 'number') {
      cMs = data.createdAt.seconds * 1000;
    }
    if (cMs) {
      const c = new Date(cMs);
      if (c.getFullYear() === ty && c.getMonth() === tm && c.getDate() === td) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Extracts and normalizes attendance status: 'Present' | 'Late' | 'Absent'
 */
export function getAttendanceStatus(data: any): 'Present' | 'Late' | 'Absent' {
  if (!data) return 'Absent';

  // Check if late
  if (data.isLate === true) return 'Late';
  const rawStatus = (data.status || '').toString().trim().toLowerCase();
  if (rawStatus === 'late') return 'Late';

  // Check if marked / present
  const hasTime = (data.timeString && data.timeString !== '--:--') ||
                  (data.checkInTime && data.checkInTime !== '--:--');
  const hasTimestamp = typeof data.timestamp === 'number' && data.timestamp > 0;

  if (rawStatus === 'present' || hasTime || hasTimestamp) {
    return 'Present';
  }

  return 'Absent';
}

/**
 * Extracts formatted time string for check-in
 */
export function getAttendanceTime(data: any): string {
  if (!data) return '--:--';
  if (data.timeString && data.timeString !== '--:--') return data.timeString;
  if (data.checkInTime && data.checkInTime !== '--:--') return data.checkInTime;

  if (typeof data.timestamp === 'number' && data.timestamp > 0) {
    return new Date(data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return '--:--';
}
