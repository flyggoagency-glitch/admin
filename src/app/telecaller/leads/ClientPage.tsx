"use client";

import { useState, useEffect } from 'react';
import { PhoneCall, Plus, Search, X, Loader2, Check, Trash2, AlertCircle, Calendar, Pencil } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { db, auth } from '@/lib/firebase';
import { resolveFounderUid } from '@/lib/chat-notifications';
import { collection, addDoc, query, where, onSnapshot, serverTimestamp, doc, updateDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

interface Lead {
  id: string;
  name: string;
  phone: string;
  status: string;
  notes?: string;
  followUpDate?: string;
  createdAt: any;
}

export default function TelecallerLeadsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'no_date'>('all');
  const [sortBy, setSortBy] = useState<'followup_soonest' | 'followup_latest' | 'newest' | 'oldest' | 'status' | 'name'>('followup_soonest');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Custom Confirmation Modal state
  const [confirmAction, setConfirmAction] = useState<{ type: 'convert' | 'delete', leadId: string } | null>(null);
  const [isConfirmingAction, setIsConfirmingAction] = useState(false);

  // Add Lead Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Schedule Meeting Modal state
  const [meetingModalLead, setMeetingModalLead] = useState<Lead | null>(null);
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingError, setMeetingError] = useState('');
  const [isUpdatingMeeting, setIsUpdatingMeeting] = useState(false);

  // Edit Lead / Follow-up Modal state
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    status: 'Follow-up',
    notes: '',
    followUpDate: ''
  });
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    status: 'Follow-up',
    notes: '',
    followUpDate: ''
  });

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user?.email) {
        setUserEmail(user.email);
        
        try {
          const q = query(
            collection(db, 'leads'),
            where('createdBy', '==', user.email)
          );
          
          const unsubscribeLeads = onSnapshot(q, (snapshot) => {
            const fetched: Lead[] = [];
            snapshot.forEach((doc) => {
              fetched.push({ id: doc.id, ...doc.data() } as Lead);
            });
            // Sort by newest first on client side to avoid needing compound indexes initially
            fetched.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
            setLeads(fetched);
            setLoading(false);
          }, (err: any) => {
            if (err?.code !== 'permission-denied') {
              console.error("Error fetching leads:", err);
            }
            setLoading(false);
          });
          
          return () => unsubscribeLeads();
        } catch (err) {
          console.error("Error setting up snapshot:", err);
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const notifyFounderForConversionApproval = async (leadId: string, leadName: string, leadPhone: string) => {
    if (!auth.currentUser || !auth.currentUser.email) return;
    try {
      const founderUid = await resolveFounderUid();
      if (founderUid) {
        const roomId = `${founderUid}_${auth.currentUser.email}`;

        await addDoc(collection(db, 'team_messages'), {
          text: `I have requested conversion approval for lead: **${leadName || 'Unknown'}** (${leadPhone || 'No phone'}). Please review.`,
          leadId,
          uid: auth.currentUser.uid,
          roomId,
          createdAt: serverTimestamp(),
          senderName: auth.currentUser.displayName || auth.currentUser.email.split('@')[0],
          senderRole: 'Telecaller',
          senderPicUrl: auth.currentUser.photoURL || '',
          read: false
        });
      }
    } catch (msgErr) {
      console.error("Failed to send automatic notification message to founder:", msgErr);
    }
  };

  const getMinDateTimeLocal = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
  };

  const handleScheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingModalLead || isUpdatingMeeting) return;
    setMeetingError('');

    if (!meetingDate) {
      setMeetingError('Please select a meeting date and time.');
      return;
    }

    const selectedTime = new Date(meetingDate).getTime();
    if (Number.isNaN(selectedTime) || selectedTime <= Date.now()) {
      setMeetingError('Please select a future date and time.');
      return;
    }

    setIsUpdatingMeeting(true);
    try {
      await updateDoc(doc(db, 'leads', meetingModalLead.id), {
        status: 'Meeting Scheduled',
        followUpDate: meetingDate
      });
      setMeetingModalLead(null);
      setMeetingDate('');
    } catch (err: any) {
      setMeetingError(err.message || 'Failed to schedule meeting.');
    } finally {
      setIsUpdatingMeeting(false);
    }
  };

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    if (!formData.name || !formData.phone) {
      setError('Please fill in all required fields.');
      setIsSubmitting(false);
      return;
    }

    if (formData.status === 'Follow-up' && !formData.followUpDate) {
      setError('Please select a follow-up date and time.');
      setIsSubmitting(false);
      return;
    }

    if ((formData.status === 'Follow-up' || formData.status === 'Meeting Scheduled') && formData.followUpDate) {
      const selectedTime = new Date(formData.followUpDate).getTime();
      if (Number.isNaN(selectedTime) || selectedTime <= Date.now()) {
        setError('Please select a future date and time.');
        setIsSubmitting(false);
        return;
      }
    }

    try {
      const isDirectConvert = formData.status === 'Converted';
      const payload: any = {
        name: formData.name,
        phone: formData.phone,
        status: isDirectConvert ? 'Pending Conversion' : formData.status,
        notes: formData.notes,
        createdBy: userEmail,
        createdAt: serverTimestamp()
      };
      
      if ((formData.status === 'Follow-up' || formData.status === 'Meeting Scheduled') && formData.followUpDate) {
        payload.followUpDate = formData.followUpDate;
      }

      const newLeadRef = await addDoc(collection(db, 'leads'), payload);

      if (isDirectConvert) {
        await notifyFounderForConversionApproval(newLeadRef.id, formData.name, formData.phone);
      }
      
      setIsModalOpen(false);
      setFormData({ name: '', phone: '', status: 'Follow-up', notes: '', followUpDate: '' });
    } catch (err: any) {
      if (err?.code === 'permission-denied') {
        setError('Permission Denied: Your database rules do not allow creating leads yet. Please contact the administrator.');
      } else {
        setError(err.message || 'Failed to add lead');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setIsConfirmingAction(true);
    
    try {
      if (confirmAction.type === 'convert') {
        await updateDoc(doc(db, 'leads', confirmAction.leadId), {
          status: 'Pending Conversion'
        });

        const leadDetails = leads.find(l => l.id === confirmAction.leadId);
        await notifyFounderForConversionApproval(
          confirmAction.leadId,
          leadDetails?.name || 'Unknown',
          leadDetails?.phone || 'No phone'
        );
      } else if (confirmAction.type === 'delete') {
        const leadDetails = leads.find(l => l.id === confirmAction.leadId);
        await deleteDoc(doc(db, 'leads', confirmAction.leadId));

        // Undo any pending conversion approval messages in Founder Chat for this lead
        if (auth.currentUser) {
          try {
            const msgSnap = await getDocs(
              query(collection(db, 'team_messages'), where('uid', '==', auth.currentUser.uid))
            );
            const expectedTextPrefix = leadDetails
              ? `requested conversion approval for lead: **${leadDetails.name}** (${leadDetails.phone})`
              : '';
            const deletePromises = msgSnap.docs
              .filter((mDoc) => {
                const d = mDoc.data();
                if (d.leadId && d.leadId === confirmAction.leadId) return true;
                if (expectedTextPrefix && typeof d.text === 'string' && d.text.includes(expectedTextPrefix)) {
                  return true;
                }
                return false;
              })
              .map((mDoc) => deleteDoc(doc(db, 'team_messages', mDoc.id)));
            await Promise.all(deletePromises);
          } catch (msgErr) {
            console.error('Failed to withdraw approval message from chat:', msgErr);
          }
        }
      }
    } catch (err: any) {
      if (err?.code === 'permission-denied') {
        alert(`Permission Denied: Your database rules do not allow ${confirmAction.type === 'delete' ? 'deleting' : 'updating'} leads yet.`);
      } else {
        console.error("Error executing action:", err);
      }
    } finally {
      setIsConfirmingAction(false);
      setConfirmAction(null);
    }
  };

  const openEditModal = (lead: Lead) => {
    setEditingLead(lead);
    setEditForm({
      name: lead.name || '',
      phone: lead.phone || '',
      status: lead.status || 'Follow-up',
      notes: lead.notes || '',
      followUpDate: lead.followUpDate || ''
    });
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    setEditError('');

    if (!editForm.name.trim() || !editForm.phone.trim()) {
      setEditError('Please fill in lead name and phone number.');
      return;
    }

    const needsFollowUpDate = editForm.status === 'Follow-up' || editForm.status === 'Meeting Scheduled';
    if (needsFollowUpDate && !editForm.followUpDate) {
      setEditError('Please select a follow-up / meeting date and time.');
      return;
    }

    if (needsFollowUpDate && editForm.followUpDate && editForm.followUpDate !== editingLead.followUpDate) {
      const selectedTime = new Date(editForm.followUpDate).getTime();
      if (Number.isNaN(selectedTime) || selectedTime <= Date.now()) {
        setEditError('Please select a future date and time.');
        return;
      }
    }

    setIsSavingEdit(true);
    try {
      const isDirectConvert = editForm.status === 'Converted';
      const nextStatus = isDirectConvert ? 'Pending Conversion' : editForm.status;

      await updateDoc(doc(db, 'leads', editingLead.id), {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        status: nextStatus,
        notes: editForm.notes,
        followUpDate: needsFollowUpDate ? editForm.followUpDate : '',
        updatedAt: serverTimestamp()
      });

      if (isDirectConvert && editingLead.status !== 'Pending Conversion') {
        await notifyFounderForConversionApproval(editingLead.id, editForm.name.trim(), editForm.phone.trim());
      }

      setEditingLead(null);
    } catch (err: any) {
      if (err?.code === 'permission-denied') {
        setEditError('Permission Denied: Unable to update this lead.');
      } else {
        setEditError(err?.message || 'Failed to update lead.');
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const formatToDDMMYYYY = (dateObj: Date, includeTime = false) => {
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yyyy = dateObj.getFullYear();
    if (!includeTime) return `${dd}/${mm}/${yyyy}`;
    const time = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${dd}/${mm}/${yyyy}, ${time}`;
  };

  const getFollowUpMs = (lead: Lead): number | null => {
    if (!lead.followUpDate) return null;
    const ms = new Date(lead.followUpDate).getTime();
    return Number.isNaN(ms) ? null : ms;
  };

  const activeLeads = leads.filter((lead) => lead.status !== 'Converted');

  const filteredLeads = activeLeads
    .filter((lead) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchesSearch =
          lead.name.toLowerCase().includes(q) ||
          lead.phone.toLowerCase().includes(q) ||
          lead.status.toLowerCase().includes(q) ||
          (lead.notes || '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      if (statusFilter !== 'All' && lead.status !== statusFilter) {
        return false;
      }

      if (dateFilter !== 'all') {
        const ms = getFollowUpMs(lead);
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const tomorrowStart = todayStart + 86400000;
        const dayAfterTomorrowStart = tomorrowStart + 86400000;
        const next7DaysEnd = todayStart + 7 * 86400000;

        if (dateFilter === 'no_date') return ms === null;
        if (ms === null) return false;
        if (dateFilter === 'overdue') return ms < Date.now();
        if (dateFilter === 'today') return ms >= todayStart && ms < tomorrowStart;
        if (dateFilter === 'tomorrow') return ms >= tomorrowStart && ms < dayAfterTomorrowStart;
        if (dateFilter === 'upcoming') return ms >= Date.now() && ms < next7DaysEnd;
      }

      return true;
    })
    .sort((a, b) => {
      const aFollow = getFollowUpMs(a);
      const bFollow = getFollowUpMs(b);
      const aCreated = a.createdAt?.toMillis?.() || 0;
      const bCreated = b.createdAt?.toMillis?.() || 0;

      if (sortBy === 'followup_soonest') {
        if (aFollow === null && bFollow === null) return bCreated - aCreated;
        if (aFollow === null) return 1;
        if (bFollow === null) return -1;
        return aFollow - bFollow;
      }
      if (sortBy === 'followup_latest') {
        if (aFollow === null && bFollow === null) return bCreated - aCreated;
        if (aFollow === null) return 1;
        if (bFollow === null) return -1;
        return bFollow - aFollow;
      }
      if (sortBy === 'newest') return bCreated - aCreated;
      if (sortBy === 'oldest') return aCreated - bCreated;
      if (sortBy === 'status') return (a.status || '').localeCompare(b.status || '');
      return (a.name || '').localeCompare(b.name || '');
    });

  return (
    <div className="max-w-6xl mx-auto pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Leads & Calls
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Manage your daily call list and track lead status.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring w-64"
            />
          </div>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="bg-foreground text-background px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="bg-card border border-border rounded-xl p-3.5 mb-6 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs sm:text-sm bg-background border border-border text-foreground px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
            aria-label="Filter by status"
          >
            <option value="All">All Statuses</option>
            <option value="Follow-up">Follow-up</option>
            <option value="Meeting Scheduled">Meeting Scheduled</option>
            <option value="Interested">Interested</option>
            <option value="Pending Conversion">Pending Conversion</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
            className="text-xs sm:text-sm bg-background border border-border text-foreground px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
            aria-label="Filter by follow-up date"
          >
            <option value="all">All Follow-up Dates</option>
            <option value="overdue">Overdue / Missed</option>
            <option value="today">Due Today</option>
            <option value="tomorrow">Due Tomorrow</option>
            <option value="upcoming">Next 7 Days</option>
            <option value="no_date">No Date Set</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="text-xs sm:text-sm bg-background border border-border text-foreground px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
            aria-label="Sort leads"
          >
            <option value="followup_soonest">Follow-up: Soonest First</option>
            <option value="followup_latest">Follow-up: Latest First</option>
            <option value="newest">Newest Added</option>
            <option value="oldest">Oldest Added</option>
            <option value="status">Status</option>
            <option value="name">Name (A–Z)</option>
          </select>

          {(statusFilter !== 'All' || dateFilter !== 'all' || searchQuery.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('All');
                setDateFilter('all');
                setSearchQuery('');
              }}
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-2.5 py-2 rounded-lg hover:bg-secondary transition-colors cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <span className="text-xs text-muted-foreground font-medium">
          Showing {filteredLeads.length} of {activeLeads.length} leads
        </span>
      </div>

      {loading ? (
        <div className="bg-card border border-border rounded-2xl shadow-sm min-h-[400px] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl shadow-sm min-h-[400px] flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center mb-4">
            <PhoneCall className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-foreground mb-2">No Leads Found</h3>
          <p className="text-muted-foreground max-w-md">
            You don't have any active leads logged right now. Click "Add Lead" to start logging your calls.
          </p>
        </div>
      ) : filteredLeads.length === 0 ? (
         <div className="bg-card border border-border rounded-2xl shadow-sm min-h-[400px] flex flex-col items-center justify-center p-8 text-center">
          <h3 className="text-xl font-bold text-foreground mb-2">No Matches Found</h3>
          <p className="text-muted-foreground max-w-md">
            No leads match your search query "{searchQuery}".
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-secondary/50 border-b border-border text-sm">
                <th className="px-6 py-4 font-medium text-muted-foreground">Name</th>
                <th className="px-6 py-4 font-medium text-muted-foreground">Phone Number</th>
                <th className="px-6 py-4 font-medium text-muted-foreground">Notes</th>
                <th className="px-6 py-4 font-medium text-muted-foreground">Status</th>
                <th className="px-6 py-4 font-medium text-muted-foreground">Added On</th>
                <th className="px-6 py-4 font-medium text-muted-foreground text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredLeads.map((lead) => (
                <tr key={lead.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="px-6 py-4 font-medium text-foreground">{lead.name}</td>
                  <td className="px-6 py-4 text-muted-foreground">{lead.phone}</td>
                  <td className="px-6 py-4 text-muted-foreground text-sm max-w-[300px] whitespace-pre-wrap break-words">
                    {lead.notes || <span className="opacity-50">-</span>}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start gap-1">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold
                        ${lead.status === 'Converted' ? 'bg-emerald-500 text-white dark:bg-emerald-600' : ''}
                        ${lead.status === 'Pending Conversion' ? 'bg-purple-500 text-white dark:bg-purple-600' : ''}
                        ${lead.status === 'Meeting Scheduled' || lead.status === 'Interested' ? 'bg-blue-500 text-white dark:bg-blue-600' : ''}
                        ${lead.status === 'Follow-up' ? 'bg-orange-500 text-white dark:bg-orange-600' : ''}
                      `}>
                        {lead.status}
                      </span>
                      {(lead.status === 'Follow-up' || lead.status === 'Meeting Scheduled') && lead.followUpDate && (() => {
                        const fMs = getFollowUpMs(lead);
                        const isOverdue = fMs !== null && fMs < Date.now();
                        return (
                          <span className={`text-[11px] ml-1 font-medium ${isOverdue ? 'text-red-500' : 'text-muted-foreground'}`}>
                            {formatToDDMMYYYY(new Date(lead.followUpDate), true)}
                            {isOverdue ? ' (Overdue)' : ''}
                          </span>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-muted-foreground text-sm">
                    {lead.createdAt?.toDate ? formatToDDMMYYYY(lead.createdAt.toDate()) : 'Just now'}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {lead.status !== 'Converted' && lead.status !== 'Pending Conversion' && (
                        <>
                          <button
                            onClick={() => openEditModal(lead)}
                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors cursor-pointer"
                            title="Edit Follow-up & Details"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setMeetingModalLead(lead);
                              setMeetingDate(lead.followUpDate || '');
                              setMeetingError('');
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-md transition-colors cursor-pointer"
                            title="Change to Meeting Scheduled"
                          >
                            <Calendar className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setConfirmAction({ type: 'convert', leadId: lead.id })}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-md transition-colors"
                            title="Request Conversion Approval"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setConfirmAction({ type: 'delete', leadId: lead.id })}
                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition-colors"
                        title="Delete Lead"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              onClick={() => !isConfirmingAction && setConfirmAction(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              exit={{ opacity: 0, scale: 0.95, y: 20 }} 
              className="bg-card border border-border shadow-xl rounded-2xl w-full max-w-sm relative z-10 overflow-hidden text-center p-6"
            >
              <div className="flex justify-center mb-4">
                {confirmAction.type === 'delete' ? (
                  <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <Trash2 className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                )}
              </div>
              <h2 className="text-lg font-bold text-foreground mb-2">
                {confirmAction.type === 'delete' ? 'Delete Lead' : 'Request Conversion'}
              </h2>
              <p className="text-muted-foreground text-sm mb-6">
                {confirmAction.type === 'delete' 
                  ? 'Are you sure you want to permanently delete this lead? This action cannot be undone.' 
                  : 'Submit this lead to the team for conversion approval?'}
              </p>
              
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  disabled={isConfirmingAction}
                  className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:bg-secondary/80 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeConfirmAction}
                  disabled={isConfirmingAction}
                  className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-70 flex items-center gap-2 ${
                    confirmAction.type === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isConfirmingAction ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : confirmAction.type === 'delete' ? (
                    'Delete'
                  ) : (
                    'Submit'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Lead Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              onClick={() => !isSubmitting && setIsModalOpen(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              exit={{ opacity: 0, scale: 0.95, y: 20 }} 
              className="bg-card border border-border shadow-xl rounded-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="flex justify-between items-center p-6 border-b border-border">
                <h2 className="text-xl font-bold text-foreground">Add New Lead</h2>
                <button 
                  onClick={() => !isSubmitting && setIsModalOpen(false)}
                  className="p-2 hover:bg-secondary rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              <form onSubmit={handleAddLead} className="p-6 space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm font-medium border border-red-200 dark:border-red-900/50">
                    {error}
                  </div>
                )}
                
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Lead Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder="John Doe"
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Phone Number <span className="text-red-500">*</span></label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                    placeholder="+91 9876543210"
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Initial Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value})}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all appearance-none"
                  >
                    <option value="Follow-up">Follow-up</option>
                    <option value="Meeting Scheduled">Meeting Scheduled</option>
                    <option value="Converted">Converted</option>
                  </select>
                </div>

                <AnimatePresence>
                  {(formData.status === 'Follow-up' || formData.status === 'Meeting Scheduled') && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0, marginTop: 0 }} 
                      animate={{ opacity: 1, height: 'auto', marginTop: 12 }} 
                      exit={{ opacity: 0, height: 0, marginTop: 0 }} 
                      className="space-y-1.5 overflow-hidden"
                    >
                      <label className="text-sm font-medium text-foreground">
                        {formData.status === 'Meeting Scheduled' ? 'Meeting Date & Time' : 'Follow-up Date & Time'} {formData.status === 'Follow-up' && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="datetime-local"
                        min={getMinDateTimeLocal()}
                        required={formData.status === 'Follow-up'}
                        value={formData.followUpDate}
                        onChange={(e) => {
                          setError('');
                          setFormData({...formData, followUpDate: e.target.value});
                        }}
                        className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Notes (Optional)</label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({...formData, notes: e.target.value})}
                    placeholder="Add any extra details or reminders here..."
                    rows={3}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all resize-none"
                  />
                </div>

                <div className="pt-4 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSubmitting}
                    className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-foreground text-background px-6 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition shadow-sm disabled:opacity-70 flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save Lead'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Schedule Meeting Modal */}
      <AnimatePresence>
        {meetingModalLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              onClick={() => !isUpdatingMeeting && setMeetingModalLead(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl overflow-hidden z-10 p-6"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-foreground">Schedule Meeting</h3>
                <button
                  type="button"
                  onClick={() => !isUpdatingMeeting && setMeetingModalLead(null)}
                  className="p-1.5 hover:bg-secondary rounded-full transition-colors"
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Set a meeting time for <span className="font-semibold text-foreground">{meetingModalLead.name}</span> ({meetingModalLead.phone}).
              </p>

              <form onSubmit={handleScheduleMeeting} className="space-y-4">
                {meetingError && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm font-medium border border-red-200 dark:border-red-900/50">
                    {meetingError}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">
                    Meeting Date &amp; Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    min={getMinDateTimeLocal()}
                    required
                    value={meetingDate}
                    onChange={(e) => {
                      setMeetingError('');
                      setMeetingDate(e.target.value);
                    }}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isUpdatingMeeting}
                    onClick={() => setMeetingModalLead(null)}
                    className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingMeeting}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-60"
                  >
                    {isUpdatingMeeting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Meeting
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Lead & Follow-up Modal */}
      <AnimatePresence>
        {editingLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              onClick={() => !isSavingEdit && setEditingLead(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-card border border-border shadow-xl rounded-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="flex justify-between items-center p-6 border-b border-border">
                <h2 className="text-xl font-bold text-foreground">Edit Lead &amp; Follow-up</h2>
                <button
                  type="button"
                  onClick={() => !isSavingEdit && setEditingLead(null)}
                  className="p-2 hover:bg-secondary rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                {editError && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm font-medium border border-red-200 dark:border-red-900/50">
                    {editError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Lead Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Phone Number <span className="text-red-500">*</span></label>
                  <input
                    type="tel"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="Follow-up">Follow-up</option>
                    <option value="Meeting Scheduled">Meeting Scheduled</option>
                    <option value="Interested">Interested</option>
                    <option value="Converted">Converted (Submit for Approval)</option>
                  </select>
                </div>

                {(editForm.status === 'Follow-up' || editForm.status === 'Meeting Scheduled') && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">
                      {editForm.status === 'Meeting Scheduled' ? 'Meeting Date & Time' : 'Follow-up Date & Time'} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      min={getMinDateTimeLocal()}
                      required
                      value={editForm.followUpDate}
                      onChange={(e) => setEditForm({ ...editForm, followUpDate: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Call Notes</label>
                  <textarea
                    rows={3}
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    placeholder="Update follow-up notes..."
                    className="w-full bg-background border border-border rounded-lg py-2.5 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isSavingEdit}
                    onClick={() => setEditingLead(null)}
                    className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="bg-foreground text-background hover:opacity-90 px-5 py-2 rounded-lg text-sm font-semibold transition-opacity flex items-center gap-2 disabled:opacity-60"
                  >
                    {isSavingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
