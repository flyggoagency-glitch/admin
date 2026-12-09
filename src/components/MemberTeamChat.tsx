"use client";

import { useState, useEffect, useRef, useMemo } from 'react';
import { Send, Loader2, Trash2, Users, MessageSquare } from 'lucide-react';
import { db, auth } from '@/lib/firebase';
import { collection, query, onSnapshot, addDoc, serverTimestamp, doc, getDocs, where, deleteDoc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import Link from 'next/link';
import { useModal } from '@/components/CustomModalProvider';
import { getStartOfTodayMs, isExpiredPeerMessage, formatChatDateDivider } from '@/lib/chat-notifications';

interface Message {
  id: string;
  text: string;
  uid: string;
  roomId: string;
  createdAt: any;
  senderName: string;
  senderRole: string;
  senderPicUrl: string;
  actionText?: string;
  actionUrl?: string;
}

interface ChatTarget {
  key: string;
  roomId: string;
  name: string;
  role: string;
  picUrl: string;
  isGroup?: boolean;
  subtitle?: string;
}

interface TeamDoc {
  id: string;
  name: string;
  memberEmails: string[];
}

interface MemberDoc {
  email: string;
  name: string;
  role: string;
  picUrl: string;
  status: string;
}

export function MemberTeamChat({ defaultRoleLabel = 'Member' }: { defaultRoleLabel?: string }) {
  const { showAlert, showConfirm } = useModal();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [founderUid, setFounderUid] = useState<string | null>(null);
  const [founderInfo, setFounderInfo] = useState({ name: 'Founder', role: 'Founder', picUrl: '' });
  const [teams, setTeams] = useState<TeamDoc[]>([]);
  const [allMembers, setAllMembers] = useState<MemberDoc[]>([]);
  const [selectedRoomKey, setSelectedRoomKey] = useState<string | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [todayStartMs, setTodayStartMs] = useState<number>(() => getStartOfTodayMs());
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [currentUserInfo, setCurrentUserInfo] = useState({
    name: 'Unknown',
    role: defaultRoleLabel,
    picUrl: ''
  });

  useEffect(() => {
    const fetchFounder = async () => {
      try {
        let usersSnap = await getDocs(
          query(collection(db, 'users'), where('role', 'in', ['Founder', 'founder']))
        );
        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(collection(db, 'users'), where('email', 'in', ['founder@flyggo.in', 'founder@flyggo.com']))
          );
        }
        if (!usersSnap.empty) {
          const founderDoc = usersSnap.docs[0];
          setFounderUid(founderDoc.id);
          const fData = founderDoc.data();
          setFounderInfo({
            name: fData.name || 'Founder',
            role: 'Founder',
            picUrl: fData.profilePicUrl || ''
          });
          return;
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
        if (fDoc) {
          const fData = fDoc.data();
          setFounderUid(fData.uid || 'founder');
          setFounderInfo({
            name: fData.name || 'Founder',
            role: 'Founder',
            picUrl: fData.profilePicUrl || ''
          });
        }
      } catch {
        // Ignore fallback error
      }
    };
    fetchFounder();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser?.email) {
        const snap = await getDocs(collection(db, 'team_members'));
        const normEmail = currentUser.email.trim().toLowerCase();
        const match = snap.docs.find((d) => (d.data().email || '').trim().toLowerCase() === normEmail);
        if (match) {
          const data = match.data();
          setCurrentUserInfo({
            name: data.name || 'Team Member',
            role: data.role || defaultRoleLabel,
            picUrl: data.profilePicUrl || ''
          });
        }
      }
    });
    return () => unsubscribe();
  }, [defaultRoleLabel]);

  useEffect(() => {
    const unsubTeams = onSnapshot(
      collection(db, 'teams'),
      (snap) => {
        setTeams(
          snap.docs.map((d) => ({
            id: d.id,
            name: d.data().name || 'Team',
            memberEmails: Array.isArray(d.data().memberEmails)
              ? d.data().memberEmails.map((e: string) => String(e).trim().toLowerCase())
              : []
          }))
        );
      },
      () => {}
    );

    const unsubMembers = onSnapshot(
      collection(db, 'team_members'),
      (snap) => {
        setAllMembers(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                email: String(data.email || '').trim().toLowerCase(),
                name: data.name || data.email || 'Member',
                role: data.role || 'Member',
                picUrl: data.profilePicUrl || '',
                status: (data.status || 'Active').trim().toLowerCase()
              };
            })
            .filter((m) => m.email && m.status !== 'suspended' && m.status !== 'blocked' && m.status !== 'inactive')
        );
      },
      () => {}
    );

    return () => {
      unsubTeams();
      unsubMembers();
    };
  }, []);

  const chatTargets = useMemo<ChatTarget[]>(() => {
    if (!user?.email) return [];
    const myEmail = user.email.trim().toLowerCase();

    const list: ChatTarget[] = [];
    if (founderUid) {
      list.push({
        key: 'founder',
        roomId: `${founderUid}_${user.email}`,
        name: founderInfo.name,
        role: 'Founder',
        picUrl: founderInfo.picUrl,
        subtitle: 'Direct Message'
      });
    }

    // Strict same-team access: collect only teammates who share a team with the current user (1-on-1 chats, no group room)
    const myTeams = teams.filter((t) => t.memberEmails.includes(myEmail));
    const peerEmails = new Set<string>();

    myTeams.forEach((team) => {
      team.memberEmails.forEach((em) => {
        if (em !== myEmail) {
          peerEmails.add(em);
        }
      });
    });

    peerEmails.forEach((peerEmail) => {
      const mem = allMembers.find((m) => m.email === peerEmail);
      const pair = [myEmail, peerEmail].sort().join('_');
      list.push({
        key: `peer_${pair}`,
        roomId: `peer_${pair}`,
        name: mem?.name || peerEmail,
        role: mem?.role || 'Member',
        picUrl: mem?.picUrl || '',
        subtitle: mem?.role || 'Teammate'
      });
    });

    return list;
  }, [user, founderUid, founderInfo, teams, allMembers]);

  const activeTarget = useMemo(() => {
    return selectedRoomKey ? chatTargets.find((t) => t.key === selectedRoomKey) || null : null;
  }, [chatTargets, selectedRoomKey]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedRoomKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 0, 50);
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
      return setTimeout(() => {
        setTodayStartMs(getStartOfTodayMs());
        timerId = scheduleMidnightRefresh();
      }, msUntilMidnight);
    };
    let timerId = scheduleMidnightRefresh();
    return () => clearTimeout(timerId);
  }, []);

  useEffect(() => {
    if (!user || chatTargets.length === 0) {
      setUnreadCounts({});
      return;
    }

    const roomIds = Array.from(new Set(chatTargets.map((t) => t.roomId))).slice(0, 30);
    if (roomIds.length === 0) {
      setUnreadCounts({});
      return;
    }

    const q = query(
      collection(db, 'team_messages'),
      where('roomId', 'in', roomIds)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const counts: Record<string, number> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (
            data.uid !== user.uid &&
            data.read === false &&
            typeof data.roomId === 'string' &&
            !isExpiredPeerMessage(data.roomId, data.createdAt, todayStartMs)
          ) {
            counts[data.roomId] = (counts[data.roomId] || 0) + 1;
          }
        });
        setUnreadCounts(counts);
      },
      (err) => {
        console.warn('Conversation unread counts error:', err);
      }
    );

    return () => unsubscribe();
  }, [user, chatTargets, todayStartMs]);

  useEffect(() => {
    if (!user || !activeTarget) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'team_messages'),
      where('roomId', '==', activeTarget.roomId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const msgs: Message[] = [];
        const unreadPromises: any[] = [];

        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (isExpiredPeerMessage(activeTarget.roomId, data.createdAt, todayStartMs)) {
            if (data.uid === user.uid) {
              deleteDoc(doc(db, 'team_messages', docSnap.id)).catch(() => {});
            }
            return;
          }
          msgs.push({ id: docSnap.id, ...data } as Message);

          if (data.read === false && data.uid !== user.uid) {
            unreadPromises.push(updateDoc(doc(db, 'team_messages', docSnap.id), { read: true }));
          }
        });

        Promise.all(unreadPromises).catch((err) => console.error('Error marking read:', err));

        msgs.sort((a, b) => {
          const timeA = a.createdAt?.toMillis() || 0;
          const timeB = b.createdAt?.toMillis() || 0;
          return timeA - timeB;
        });
        setMessages(msgs);
        setLoading(false);
      },
      (err) => {
        console.warn('Team chat snapshot error:', err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, activeTarget?.roomId, todayStartMs]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !activeTarget) return;

    setSending(true);
    const msgText = newMessage.trim();
    setNewMessage('');

    try {
      await addDoc(collection(db, 'team_messages'), {
        text: msgText,
        uid: user.uid,
        roomId: activeTarget.roomId,
        createdAt: serverTimestamp(),
        senderName: currentUserInfo.name,
        senderRole: currentUserInfo.role,
        senderPicUrl: currentUserInfo.picUrl,
        read: false
      });
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const ok = await showConfirm({
      title: 'Delete Message',
      message: 'Are you sure you want to delete this message?',
      confirmText: 'Delete',
      isDestructive: true
    });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, 'team_messages', messageId));
    } catch (error) {
      console.error('Error deleting message:', error);
      await showAlert('Failed to delete message.');
    }
  };

  const formatTime = (timestamp: any) => {
    if (!timestamp) return 'Sending...';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Team Chat
          </h1>
          <p className="text-muted-foreground text-sm">
            Direct communication with the Founder and your assigned team members.
          </p>
        </div>
      </div>

      <div className="flex-1 bg-card border border-border rounded-xl shadow-sm flex overflow-hidden">
        {/* Left Contacts / Teams Sidebar */}
        <div className="w-64 border-r border-border bg-secondary/20 flex flex-col shrink-0">
          <div className="p-3.5 border-b border-border text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Conversations
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-border/50">
            {chatTargets.map((target) => {
              const isSelected = activeTarget?.key === target.key;
              return (
                <button
                  key={target.key}
                  type="button"
                  onClick={() => setSelectedRoomKey(target.key)}
                  className={`w-full text-left p-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-secondary font-medium' : 'hover:bg-secondary/50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-background border border-border flex items-center justify-center overflow-hidden shrink-0">
                    {target.isGroup ? (
                      <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    ) : target.picUrl ? (
                      <img src={target.picUrl} alt={target.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs font-bold text-foreground">{target.name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-foreground truncate">{target.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {target.subtitle || target.role}
                    </div>
                  </div>
                  {unreadCounts[target.roomId] > 0 && !isSelected && (
                    <div className="shrink-0 bg-red-500 text-white text-[10px] font-bold h-5 min-w-[20px] px-1.5 rounded-full flex items-center justify-center">
                      {unreadCounts[target.roomId] > 99 ? '99+' : unreadCounts[target.roomId]}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {activeTarget ? (
            <>
              <div className="p-4 border-b border-border bg-secondary/30 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-secondary border border-border flex items-center justify-center overflow-hidden shrink-0">
              {activeTarget?.isGroup ? (
                <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              ) : activeTarget?.picUrl ? (
                <img src={activeTarget.picUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs font-bold text-foreground">
                  {(activeTarget?.name || 'F').charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <h2 className="font-semibold text-sm text-foreground">{activeTarget?.name || founderInfo.name}</h2>
              <p className="text-xs text-muted-foreground">{activeTarget?.role || 'Founder'}</p>
            </div>
          </div>

          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            {loading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                No messages here yet. Say hello!
              </div>
            ) : (
              messages.map((msg, index) => {
                const isMe = user?.uid === msg.uid;
                const displaySenderName = msg.senderName === 'System (Founder)' ? `${founderInfo.name} (Founder)` : msg.senderName;
                const initial = displaySenderName ? displaySenderName.charAt(0).toUpperCase() : '?';
                const dateLabel = formatChatDateDivider(msg.createdAt);
                const prevDateLabel = index > 0 ? formatChatDateDivider(messages[index - 1].createdAt) : null;
                const showDateDivider = dateLabel !== prevDateLabel;

                return (
                  <div key={msg.id}>
                    {showDateDivider && (
                      <div className="flex justify-center my-3">
                        <span className="px-3 py-1 rounded-full bg-secondary/80 border border-border/60 text-[11px] font-semibold text-muted-foreground">
                          {dateLabel}
                        </span>
                      </div>
                    )}
                  <div className={`flex items-start gap-3 group/message ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className="w-8 h-8 rounded-full bg-secondary border border-border flex items-center justify-center overflow-hidden shrink-0 mt-1">
                      {msg.senderPicUrl ? (
                        <img src={msg.senderPicUrl} alt={msg.senderName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs font-bold text-muted-foreground">{initial}</span>
                      )}
                    </div>

                    <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[70%]`}>
                      <div className="flex items-baseline gap-2 mb-1 px-1">
                        <span className="text-[10px] text-muted-foreground">{displaySenderName}</span>
                        <span className="text-[10px] text-muted-foreground opacity-70">{formatTime(msg.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {isMe && (
                          <button
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="p-1.5 text-muted-foreground hover:text-red-500 rounded-full hover:bg-secondary opacity-0 group-hover/message:opacity-100 transition-all"
                            title="Delete message"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <div className={`px-4 py-2.5 rounded-2xl text-sm shadow-sm flex flex-col gap-2 ${isMe ? 'bg-foreground text-background rounded-tr-sm' : 'bg-secondary text-foreground rounded-tl-sm border border-border/50'}`}>
                          <div className="whitespace-pre-wrap">{msg.text}</div>
                          {msg.actionUrl && msg.actionText && (
                            <Link
                              href={msg.actionUrl}
                              className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg text-center transition-colors shadow-sm w-max"
                            >
                              {msg.actionText}
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="p-4 border-t border-border bg-secondary/30 flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={`Message ${activeTarget?.name || 'Founder'}...`}
              className="flex-1 bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={!newMessage.trim() || sending || !activeTarget}
              className="bg-foreground text-background hover:opacity-90 disabled:opacity-50 px-5 py-2.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-all shadow-sm"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send
            </button>
          </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center bg-card text-muted-foreground">
              <MessageSquare className="w-12 h-12 mb-4 opacity-20" />
              <p className="text-sm font-medium">Select a conversation</p>
              <p className="text-xs opacity-70 mt-1">Choose someone from the list to view messages</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
