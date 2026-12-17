"use client";

import { useState, useEffect } from 'react';
import { db, auth, firebaseConfig } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { UserPlus, ShieldAlert, Ban, Trash2, CheckCircle2, AlertCircle, Eye, Pencil, Loader2, Users, Server, X, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import { useModal } from '@/components/CustomModalProvider';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'Active' | 'Suspended' | 'Blocked';
  dob?: string;
  phone?: string;
  profilePicUrl?: string;
  empId?: string;
}

interface TeamGroup {
  id: string;
  name: string;
  memberEmails: string[];
}

interface ServerAccount {
  uid: string;
  email: string;
  name?: string;
  role?: string;
  updatedAtMs: number;
}

export default function TeamManagementPage() {
  const { showAlert, showConfirm } = useModal();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [teams, setTeams] = useState<TeamGroup[]>([]);
  const [loading, setLoading] = useState(true);

  // Server Accounts Modal state
  const [showServerAccountsModal, setShowServerAccountsModal] = useState(false);
  const [serverAccounts, setServerAccounts] = useState<ServerAccount[]>([]);
  const [loadingServerAccounts, setLoadingServerAccounts] = useState(false);
  const [serverAccountSearch, setServerAccountSearch] = useState('');

  // Team Modal state
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamGroup | null>(null);
  const [teamName, setTeamName] = useState('');
  const [selectedMemberEmails, setSelectedMemberEmails] = useState<string[]>([]);
  const [savingTeam, setSavingTeam] = useState(false);
  
  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('Developer');
  const [newEmpId, setNewEmpId] = useState('');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    role: '',
    dob: '',
    phone: '',
    profilePicUrl: '',
    empId: ''
  });
  const [updating, setUpdating] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', 'website');

      const response = await fetch(`https://api.cloudinary.com/v1_1/iufxukbz/image/upload`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (data.secure_url) {
        setEditForm(prev => ({ ...prev, profilePicUrl: data.secure_url }));
      } else {
        throw new Error('Failed to upload image');
      }
    } catch (error) {
      console.error("Error uploading image to Cloudinary:", error);
      alert("Failed to upload image.");
    } finally {
      setUploadingImage(false);
    }
  };

  const generateRandomEmpId = (usedIds: Set<string>): string => {
    let candidate = '';
    do {
      candidate = `EMP-${Math.floor(1000 + Math.random() * 9000)}`;
    } while (usedIds.has(candidate));
    usedIds.add(candidate);
    return candidate;
  };

  const fetchMembers = async () => {
    try {
      const q = query(collection(db, 'team_members'));
      const querySnapshot = await getDocs(q);
      const fetched: TeamMember[] = [];
      const usedEmpIds = new Set<string>();
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.empId) usedEmpIds.add(String(data.empId).trim());
        fetched.push({ id: docSnap.id, ...data } as TeamMember);
      });

      // Auto-assign random Emp ID to any existing team members without one
      await Promise.all(
        fetched.map(async (m) => {
          if (!m.empId || !String(m.empId).trim()) {
            const assigned = generateRandomEmpId(usedEmpIds);
            m.empId = assigned;
            await updateDoc(doc(db, 'team_members', m.id), { empId: assigned }).catch(() => {});
          }
        })
      );

      setMembers(fetched);
      const teamsSnap = await getDocs(collection(db, 'teams')).catch(() => null);
      if (teamsSnap) {
        setTeams(
          teamsSnap.docs.map((d) => ({
            id: d.id,
            name: d.data().name || 'Unnamed Team',
            memberEmails: Array.isArray(d.data().memberEmails) ? d.data().memberEmails : []
          }))
        );
      }
    } catch (error) {
      console.error("Error fetching team members", error);
    } finally {
      setLoading(false);
    }
  };

  const openServerAccountsModal = async () => {
    setShowServerAccountsModal(true);
    setLoadingServerAccounts(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const list: ServerAccount[] = [];
      usersSnap.forEach((uDoc) => {
        const data = uDoc.data();
        const email = String(data.email || '').trim();
        if (!email) return;
        let updatedAtMs = 0;
        if (data.updatedAt?.toDate) {
          updatedAtMs = data.updatedAt.toDate().getTime();
        } else if (typeof data.updatedAt === 'number') {
          updatedAtMs = data.updatedAt;
        } else if (data.createdAt?.toDate) {
          updatedAtMs = data.createdAt.toDate().getTime();
        } else if (typeof data.createdAt === 'number') {
          updatedAtMs = data.createdAt;
        }
        list.push({
          uid: uDoc.id,
          email,
          name: data.name ? String(data.name) : undefined,
          role: data.role ? String(data.role) : undefined,
          updatedAtMs
        });
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.email.localeCompare(b.email));
      setServerAccounts(list);
    } catch (error) {
      console.error("Error fetching server accounts:", error);
      await showAlert({
        title: "Fetch Failed",
        message: "Could not load Firebase authenticated accounts.",
        type: "error"
      });
    } finally {
      setLoadingServerAccounts(false);
    }
  };

  const handleDeleteServerAccount = async (acc: ServerAccount) => {
    if (auth.currentUser?.uid === acc.uid) {
      await showAlert({
        title: "Cannot Delete Current Account",
        message: "You cannot delete your currently signed-in Founder account.",
        type: "warning"
      });
      return;
    }

    const confirmed = await showConfirm({
      title: "Delete Server Account & All Data",
      message: `Permanently delete ${acc.email} (UID: ${acc.uid}) and all their details (profile, team membership, attendance, tasks, and messages)?`,
      confirmText: "Delete Everything",
      type: "danger"
    });
    if (!confirmed) return;

    try {
      const normEmail = acc.email.trim().toLowerCase();

      // 1. Delete subcollections under users/{uid}
      const subcollections = ['attendance', 'tasks', 'accounts_ledger'];
      for (const sub of subcollections) {
        const subSnap = await getDocs(collection(db, 'users', acc.uid, sub)).catch(() => null);
        if (subSnap && !subSnap.empty) {
          await Promise.all(subSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
        }
      }

      // 2. Delete users/{uid} document
      await deleteDoc(doc(db, 'users', acc.uid));

      // 3. Delete matching team_members records
      const tmSnap = await getDocs(collection(db, 'team_members')).catch(() => null);
      if (tmSnap) {
        const matchingTm = tmSnap.docs.filter((d) => {
          const data = d.data();
          const em = String(data.email || '').trim().toLowerCase();
          return em === normEmail || data.uid === acc.uid;
        });
        await Promise.all(matchingTm.map((d) => deleteDoc(d.ref).catch(() => {})));
      }

      // 4. Remove from any teams' memberEmails
      const teamsSnap = await getDocs(collection(db, 'teams')).catch(() => null);
      if (teamsSnap) {
        await Promise.all(
          teamsSnap.docs.map(async (tDoc) => {
            const list = Array.isArray(tDoc.data().memberEmails) ? tDoc.data().memberEmails : [];
            const filtered = list.filter((e: unknown) => String(e || '').trim().toLowerCase() !== normEmail);
            if (filtered.length !== list.length) {
              await updateDoc(tDoc.ref, { memberEmails: filtered }).catch(() => {});
            }
          })
        );
      }

      // 5. Delete their chat messages in team_messages
      const msgSnap = await getDocs(query(collection(db, 'team_messages'), where('uid', '==', acc.uid))).catch(() => null);
      if (msgSnap && !msgSnap.empty) {
        await Promise.all(msgSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      }

      setServerAccounts((prev) => prev.filter((item) => item.uid !== acc.uid));
      await fetchMembers();
    } catch (error) {
      console.error("Error deleting server account:", error);
      await showAlert({
        title: "Delete Failed",
        message: "Failed to remove server account record.",
        type: "error"
      });
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setErrorMsg('');

    const cleanEmail = newEmail.trim().toLowerCase();
    const cleanName = newName.trim();
    const secondaryAppName = `SecondaryApp_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      // Check if already in team_members first
      const alreadyInTeam = members.some((m) => m.email.trim().toLowerCase() === cleanEmail);
      if (alreadyInTeam) {
        throw new Error('This email is already in Team Management.');
      }

      let uid = '';
      let readdedWithReset = false;
      try {
        // 1. Create the user in Firebase Auth using a secondary instance
        // This prevents the Founder from being logged out!
        const userCred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, newPassword);
        uid = userCred.user.uid;
      } catch (authErr: any) {
        if (authErr?.code === 'auth/email-already-in-use') {
          try {
            // Re-link existing Firebase Auth account if password matches
            const existingCred = await signInWithEmailAndPassword(secondaryAuth, cleanEmail, newPassword);
            uid = existingCred.user.uid;
          } catch {
            // Different password in Firebase Auth: still re-add to team_members and send password reset email
            await sendPasswordResetEmail(secondaryAuth, cleanEmail).catch(() => {});
            readdedWithReset = true;
          }
        } else {
          throw authErr;
        }
      }

      // Ensure the secondary instance logs out (just to be safe)
      await signOut(secondaryAuth).catch(() => {});

      const usedIds = new Set(members.map((m) => String(m.empId || '').trim()).filter(Boolean));
      const finalEmpId = newEmpId.trim() || generateRandomEmpId(usedIds);

      // 2. Add them to our Firestore database
      await addDoc(collection(db, 'team_members'), {
        name: cleanName,
        email: cleanEmail,
        role: newRole,
        empId: finalEmpId,
        ...(uid ? { uid } : {}),
        status: 'Active'
      });

      setShowModal(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewEmpId('');
      fetchMembers();

      if (readdedWithReset) {
        await showAlert({
          title: "Member Re-Added",
          message: `${cleanEmail} already existed in Firebase Auth with a different password. They have been added back to Team Management and a password reset email has been sent.`,
          type: "info"
        });
      }
    } catch (error: any) {
      console.error("Error creating user", error);
      setErrorMsg(error.message || "Failed to create user");
    } finally {
      await deleteApp(secondaryApp).catch(() => {});
      setCreating(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      const memberRef = doc(db, 'team_members', id);
      await updateDoc(memberRef, { status: newStatus });
      fetchMembers();
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await showConfirm({
      title: "Delete Team Member",
      message: "Are you sure you want to delete this member? Their account will be revoked.",
      confirmText: "Delete",
      isDestructive: true
    });
    if (ok) {
      try {
        await deleteDoc(doc(db, 'team_members', id));
        fetchMembers();
      } catch (error) {
        console.error("Error deleting member", error);
      }
    }
  };

  const openEditModal = (member: TeamMember) => {
    setEditingMember(member);
    setEditForm({
      name: member.name || '',
      role: member.role || '',
      dob: member.dob || '',
      phone: member.phone || '',
      profilePicUrl: member.profilePicUrl || '',
      empId: member.empId || ''
    });
    setShowEditModal(true);
  };

  const handleUpdateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || updating) return;
    setUpdating(true);

    try {
      const memberRef = doc(db, 'team_members', editingMember.id);
      await updateDoc(memberRef, {
        name: editForm.name,
        role: editForm.role,
        dob: editForm.dob,
        phone: editForm.phone,
        profilePicUrl: editForm.profilePicUrl,
        empId: editForm.empId.trim()
      });
      setShowEditModal(false);
      fetchMembers();
    } catch (error) {
      console.error("Error updating member:", error);
      alert("Failed to update member.");
    } finally {
      setUpdating(false);
    }
  };

  const openCreateTeamModal = () => {
    setEditingTeam(null);
    setTeamName('');
    setSelectedMemberEmails([]);
    setShowTeamModal(true);
  };

  const openEditTeamModal = (team: TeamGroup) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setSelectedMemberEmails(team.memberEmails.map((e) => e.trim().toLowerCase()));
    setShowTeamModal(true);
  };

  const toggleTeamMemberSelection = (email: string) => {
    const norm = email.trim().toLowerCase();
    setSelectedMemberEmails((prev) =>
      prev.includes(norm) ? prev.filter((e) => e !== norm) : [...prev, norm]
    );
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || savingTeam) return;
    setSavingTeam(true);
    try {
      const payload = {
        name: teamName.trim(),
        memberEmails: selectedMemberEmails,
        updatedAt: serverTimestamp()
      };
      if (editingTeam) {
        await updateDoc(doc(db, 'teams', editingTeam.id), payload);
      } else {
        await addDoc(collection(db, 'teams'), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }
      setShowTeamModal(false);
      setTeamName('');
      setSelectedMemberEmails([]);
      setEditingTeam(null);
      fetchMembers();
    } catch (error) {
      console.error('Error saving team:', error);
      await showAlert({ title: 'Error', message: 'Failed to save team.', type: 'error' });
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = async (teamId: string) => {
    const ok = await showConfirm({
      title: 'Delete Team',
      message: 'Members in this team will no longer be able to chat with each other (unless they share another team).',
      confirmText: 'Delete',
      isDestructive: true
    });
    if (ok) {
      try {
        await deleteDoc(doc(db, 'teams', teamId));
        fetchMembers();
      } catch (error) {
        console.error('Error deleting team:', error);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-1">
            Team Management
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage your developers and their access levels.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openServerAccountsModal}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <Server className="w-4 h-4" /> Server Accounts
          </button>
          <button
            type="button"
            onClick={openCreateTeamModal}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <Users className="w-4 h-4" /> Create Team
          </button>
          <button 
            onClick={() => setShowModal(true)}
            className="bg-foreground text-background hover:opacity-90 px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Add Team Member
          </button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/50 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold text-muted-foreground uppercase tracking-wider text-xs">Emp ID</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground uppercase tracking-wider text-xs">Name</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground uppercase tracking-wider text-xs">Email</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground uppercase tracking-wider text-xs">Role</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground uppercase tracking-wider text-xs text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Loading team members...</td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">No team members found. Click 'Add Team Member' to create one.</td>
                </tr>
              ) : (
                members.map((member) => (
                  <tr key={member.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs font-semibold px-2 py-1 rounded bg-secondary text-foreground border border-border">
                        {member.empId || '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-foreground flex items-center gap-3">
                      {member.profilePicUrl ? (
                        <img src={member.profilePicUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold text-muted-foreground">
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {member.name}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">{member.email}</td>
                    <td className="px-6 py-4 text-muted-foreground">{member.role}</td>
                    <td className="px-6 py-4 text-right space-x-1">
                      
                      <button onClick={() => openEditModal(member)} className="text-muted-foreground hover:text-foreground p-1.5 hover:bg-secondary rounded-md transition-colors" title="Edit Profile">
                        <Pencil className="w-4 h-4" />
                      </button>

                      <Link href={`/founder/team/${encodeURIComponent(member.email)}`}>
                        <button className="text-blue-600 hover:text-blue-700 p-1.5 hover:bg-blue-50 rounded-md transition-colors" title="View Progress">
                          <Eye className="w-4 h-4" />
                        </button>
                      </Link>

                      <button onClick={() => handleDelete(member.id)} className="text-muted-foreground hover:text-red-600 p-1.5 hover:bg-red-50 rounded-md transition-colors" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border p-6 rounded-2xl shadow-2xl max-w-md w-full"
            >
              <h2 className="text-xl font-bold text-foreground mb-4">Add Team Member</h2>
              
              <div className="mb-6 p-3 bg-green-50 border border-green-200 rounded-lg flex gap-3 text-green-800">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-green-600" />
                <p className="text-xs">
                  This will securely create their authentication account in Firebase and add them to your dashboard in one step!
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreateUser} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Name</label>
                  <input type="text" value={newName} onChange={e => setNewName(e.target.value)} required className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Alex Doe" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Email</label>
                  <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" placeholder="alex@flyggo.in" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Password</label>
                  <input type="text" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={8} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Min 8 characters" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Emp ID</label>
                  <input type="text" value={newEmpId} onChange={e => setNewEmpId(e.target.value)} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Auto-generated if blank (e.g. EMP-1042)" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Role</label>
                  <select value={newRole} onChange={e => setNewRole(e.target.value)} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="Developer">Developer</option>
                    <option value="Designer">Designer</option>
                    <option value="Telecaller">Telecaller</option>
                  </select>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="flex-1 px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary rounded-lg transition-colors">Cancel</button>
                  <button type="submit" disabled={creating} className="flex-1 bg-foreground text-background hover:opacity-90 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex justify-center items-center gap-2">
                    {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                    {creating ? 'Creating...' : 'Create Account'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showEditModal && editingMember && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border p-6 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto"
            >
              <h2 className="text-xl font-bold text-foreground mb-4">Edit Profile: {editingMember.email}</h2>

              <form onSubmit={handleUpdateMember} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Profile Picture</label>
                  <div className="flex items-center gap-4">
                    {editForm.profilePicUrl ? (
                      <img src={editForm.profilePicUrl} alt="Preview" className="w-12 h-12 rounded-full object-cover border border-border" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-secondary border border-border flex items-center justify-center text-muted-foreground text-xs">
                        None
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploadingImage}
                      className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-secondary file:text-secondary-foreground hover:file:bg-secondary/80 disabled:opacity-50" 
                    />
                  </div>
                  {uploadingImage && <p className="text-xs text-blue-500 mt-2">Uploading image...</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Emp ID</label>
                  <input type="text" value={editForm.empId} onChange={e => setEditForm({...editForm, empId: e.target.value})} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring" placeholder="e.g. EMP-1042" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Name</label>
                  <input type="text" value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} required className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Role</label>
                  <select value={editForm.role} onChange={e => setEditForm({...editForm, role: e.target.value})} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="Developer">Developer</option>
                    <option value="Designer">Designer</option>
                    <option value="Telecaller">Telecaller</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Date of Birth</label>
                  <input type="date" value={editForm.dob} onChange={e => setEditForm({...editForm, dob: e.target.value})} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Phone Number</label>
                  <input type="tel" value={editForm.phone} onChange={e => setEditForm({...editForm, phone: e.target.value})} className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" placeholder="+1..." />
                </div>
                
                <div className="pt-2">
                  <button 
                    type="button" 
                    onClick={async () => {
                      if (!editingMember?.email) return;
                      try {
                        const { sendPasswordResetEmail } = await import('firebase/auth');
                        await sendPasswordResetEmail(auth, editingMember.email);
                        await showAlert({
                          title: "Email Sent",
                          message: `Password reset email has been sent to ${editingMember.email}.`,
                          type: "success"
                        });
                      } catch (error: any) {
                        await showAlert({
                          title: "Failed to Send Email",
                          message: `Failed to send password reset email: ${error.message}`,
                          type: "error"
                        });
                      }
                    }}
                    className="w-full bg-secondary text-foreground hover:bg-secondary/80 border border-border px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  >
                    Send Password Reset Email
                  </button>
                  <p className="text-xs text-muted-foreground mt-1.5 text-center">
                    Sends a secure link to allow this user to change their password.
                  </p>
                </div>

                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setShowEditModal(false)} className="flex-1 px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary rounded-lg transition-colors">Cancel</button>
                  <button type="submit" disabled={updating} className="flex-1 bg-foreground text-background hover:opacity-90 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex justify-center items-center gap-2">
                    {updating && <Loader2 className="w-4 h-4 animate-spin" />}
                    {updating ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showTeamModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border p-6 rounded-2xl shadow-2xl max-w-md w-full max-h-[85vh] overflow-y-auto"
            >
              <h2 className="text-lg font-bold text-foreground mb-1">
                {editingTeam ? 'Edit Team' : 'Create Team'}
              </h2>
              <p className="text-xs text-muted-foreground mb-4">
                Members added to the same team can chat with each other in addition to the Founder.
              </p>

              <form onSubmit={handleSaveTeam} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Team Name</label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Web Dev & Sales Team"
                    className="w-full bg-background border border-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Select Team Members ({selectedMemberEmails.length} selected)
                  </label>
                  <div className="space-y-2 max-h-56 overflow-y-auto border border-border rounded-xl p-2 bg-secondary/20">
                    {members.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-2">No team members available.</p>
                    ) : (
                      members.map((m) => {
                        const norm = m.email.trim().toLowerCase();
                        const checked = selectedMemberEmails.includes(norm);
                        return (
                          <label
                            key={m.id}
                            className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-background border-foreground/40'
                                : 'border-transparent hover:bg-secondary/50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleTeamMemberSelection(m.email)}
                                className="w-4 h-4 rounded border-border"
                              />
                              <div>
                                <div className="text-sm font-semibold text-foreground">{m.name}</div>
                                <div className="text-xs text-muted-foreground">{m.email}</div>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border">
                              {m.role}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowTeamModal(false)}
                    className="flex-1 px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTeam}
                    className="flex-1 bg-foreground text-background hover:opacity-90 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm flex justify-center items-center gap-2"
                  >
                    {savingTeam && <Loader2 className="w-4 h-4 animate-spin" />}
                    {editingTeam ? 'Save Team' : 'Create Team'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Teams & Chat Access Section */}
      <div className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              Teams &amp; Chat Access
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Only members assigned to the same team can message each other. Everyone can still message the Founder.
            </p>
          </div>
        </div>

        {teams.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-6 text-center text-sm text-muted-foreground">
            No teams created yet. Click &quot;Create Team&quot; to group members who should chat together.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teams.map((team) => (
              <div key={team.id} className="border border-border rounded-xl p-4 bg-secondary/20 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-foreground">{team.name}</h3>
                    <p className="text-xs text-muted-foreground">{team.memberEmails.length} member(s)</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditTeamModal(team)}
                      className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors"
                      title="Edit Team"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTeam(team.id)}
                      className="p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="Delete Team"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {team.memberEmails.map((em) => {
                    const m = members.find((mem) => mem.email.trim().toLowerCase() === em.trim().toLowerCase());
                    return (
                      <span
                        key={em}
                        className="text-xs px-2.5 py-1 rounded-full bg-background border border-border text-foreground font-medium"
                      >
                        {m ? `${m.name} (${m.role})` : em}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Server Accounts Modal */}
      <AnimatePresence>
        {showServerAccountsModal && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
            onClick={() => setShowServerAccountsModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border p-6 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                    <Server className="w-5 h-5" /> Server Accounts
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    All email accounts logged in with Firebase Authentication ({serverAccounts.length} total).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowServerAccountsModal(false)}
                  className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative mb-4">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={serverAccountSearch}
                  onChange={(e) => setServerAccountSearch(e.target.value)}
                  placeholder="Search by email, name, or role..."
                  className="w-full bg-secondary/40 border border-border rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="flex-1 overflow-y-auto border border-border rounded-xl divide-y divide-border">
                {loadingServerAccounts ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading accounts...
                  </div>
                ) : (
                  (() => {
                    const q = serverAccountSearch.trim().toLowerCase();
                    const filtered = serverAccounts.filter((acc) => {
                      if (!q) return true;
                      return (
                        acc.email.toLowerCase().includes(q) ||
                        (acc.name || '').toLowerCase().includes(q) ||
                        (acc.role || '').toLowerCase().includes(q)
                      );
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                          No Firebase authenticated accounts found.
                        </div>
                      );
                    }

                    return filtered.map((acc) => {
                      const normEmail = acc.email.trim().toLowerCase();
                      const isFounderAcc =
                        normEmail === 'founder@flyggo.in' ||
                        normEmail === 'founder@flyggo.com' ||
                        (acc.role || '').toLowerCase() === 'founder';
                      const inTeam = members.some((m) => m.email.trim().toLowerCase() === normEmail);
                      const lastSeen = acc.updatedAtMs
                        ? new Date(acc.updatedAtMs).toLocaleString([], {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : 'Recorded';

                      return (
                        <div key={acc.uid} className="p-3.5 flex items-center justify-between gap-3 hover:bg-secondary/20 transition-colors">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-foreground truncate">{acc.email}</span>
                              {isFounderAcc ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                  Founder
                                </span>
                              ) : inTeam ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                  In Team
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                  Auth Only
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                              {acc.name && <span>{acc.name}</span>}
                              {acc.role && <span>Role: {acc.role}</span>}
                              <span className="font-mono text-[11px] opacity-75">UID: {acc.uid}</span>
                              <span>Last Login: {lastSeen}</span>
                            </div>
                          </div>
                          {auth.currentUser?.uid !== acc.uid && (
                            <button
                              type="button"
                              onClick={() => handleDeleteServerAccount(acc)}
                              className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors shrink-0 cursor-pointer"
                              title="Delete Server Account"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    });
                  })()
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
