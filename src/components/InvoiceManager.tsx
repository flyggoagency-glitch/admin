"use client";

import { useState, useEffect, useMemo } from 'react';
import { db, auth } from '@/lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  query,
  orderBy,
  where
} from 'firebase/firestore';
import {
  Receipt,
  Plus,
  Pencil,
  Trash2,
  Check,
  Download,
  Loader2,
  X,
  FileText,
  IndianRupee
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useModal } from '@/components/CustomModalProvider';

interface PricingItem {
  id: string;
  name: string;
  category?: string;
  description?: string;
  price: number;
  createdAt?: any;
}

interface InvoiceLineItem {
  name: string;
  category?: string;
  price: number;
  qty: number;
}

interface SavedInvoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientPhone?: string;
  notes?: string;
  items: InvoiceLineItem[];
  totalAmount: number;
  createdBy: string;
  createdAt?: any;
}

export function InvoiceManager({ isFounder = false }: { isFounder?: boolean }) {
  const { showAlert, showConfirm } = useModal();
  const [user, setUser] = useState<User | null>(null);
  const [pricingItems, setPricingItems] = useState<PricingItem[]>([]);
  const [savedInvoices, setSavedInvoices] = useState<SavedInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'calculator' | 'saved'>('calculator');

  // Calculator selection: itemId -> qty
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [customItems, setCustomItems] = useState<InvoiceLineItem[]>([]);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');

  // Client details for generating invoice PDF / saving
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [discountAmount, setDiscountAmount] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Founder Add/Edit Pricing Item Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<PricingItem | null>(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    price: '',
    category: '',
    description: ''
  });
  const [savingItem, setSavingItem] = useState(false);

  useEffect(() => {
    let unsubItems: (() => void) | undefined;
    let unsubInvoices: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (unsubItems) unsubItems();
      if (unsubInvoices) unsubInvoices();

      if (!currentUser) {
        setPricingItems([]);
        setSavedInvoices([]);
        setLoading(false);
        return;
      }

      unsubItems = onSnapshot(
        query(collection(db, 'invoice_items'), orderBy('createdAt', 'asc')),
        (snapshot) => {
          const items: PricingItem[] = [];
          snapshot.forEach((d) => {
            items.push({ id: d.id, ...d.data() } as PricingItem);
          });
          setPricingItems(items);
          setLoading(false);
        },
        (err) => {
          console.warn('invoice_items snapshot error:', err);
          setLoading(false);
        }
      );

      const invQuery = isFounder
        ? query(collection(db, 'invoices'))
        : query(collection(db, 'invoices'), where('createdBy', '==', (currentUser.email || '').toLowerCase()));

      unsubInvoices = onSnapshot(
        invQuery,
        (snapshot) => {
          const list: SavedInvoice[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id, ...d.data() } as SavedInvoice);
          });
          list.sort((a, b) => {
            const aMs = a.createdAt?.toMillis?.() || (typeof a.createdAt === 'number' ? a.createdAt : 0);
            const bMs = b.createdAt?.toMillis?.() || (typeof b.createdAt === 'number' ? b.createdAt : 0);
            return bMs - aMs;
          });
          setSavedInvoices(list);
        },
        (err) => {
          console.warn('invoices snapshot error:', err);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubItems) unsubItems();
      if (unsubInvoices) unsubInvoices();
    };
  }, [isFounder]);

  const toggleItem = (itemId: string) => {
    setSelectedQty((prev) => {
      const next = { ...prev };
      if (next[itemId]) {
        delete next[itemId];
      } else {
        next[itemId] = 1;
      }
      return next;
    });
  };

  const updateItemQty = (itemId: string, qty: number) => {
    setSelectedQty((prev) => {
      const next = { ...prev };
      if (qty <= 0 || Number.isNaN(qty)) {
        delete next[itemId];
      } else {
        next[itemId] = qty;
      }
      return next;
    });
  };

  const selectedLineItems = useMemo<InvoiceLineItem[]>(() => {
    const catalogSelected = pricingItems
      .filter((item) => selectedQty[item.id] > 0)
      .map((item) => ({
        name: item.name,
        category: item.category || '',
        price: Number(item.price) || 0,
        qty: selectedQty[item.id]
      }));
    return [...catalogSelected, ...customItems];
  }, [pricingItems, selectedQty, customItems]);

  const subtotalCost = useMemo(() => {
    return selectedLineItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  }, [selectedLineItems]);

  const parsedDiscount = Math.max(0, Number(discountAmount) || 0);
  const totalCost = Math.max(0, subtotalCost - parsedDiscount);

  const handleAddCustomItem = () => {
    const priceNum = Number(customPrice);
    if (!customName.trim() || Number.isNaN(priceNum) || priceNum < 0) return;
    setCustomItems((prev) => [
      ...prev,
      { name: customName.trim(), category: 'Custom', price: priceNum, qty: 1 }
    ]);
    setCustomName('');
    setCustomPrice('');
  };

  const openAddItemModal = () => {
    setEditingItem(null);
    setItemForm({ name: '', price: '', category: '', description: '' });
    setShowItemModal(true);
  };

  const openEditItemModal = (item: PricingItem) => {
    setEditingItem(item);
    setItemForm({
      name: item.name || '',
      price: String(item.price ?? ''),
      category: item.category || '',
      description: item.description || ''
    });
    setShowItemModal(true);
  };

  const handleSavePricingItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFounder || savingItem) return;
    const priceNum = Number(itemForm.price);
    if (!itemForm.name.trim() || Number.isNaN(priceNum) || priceNum < 0) {
      await showAlert({
        title: 'Invalid Item',
        message: 'Please enter a valid item name and non-negative price.',
        type: 'warning'
      });
      return;
    }

    setSavingItem(true);
    try {
      if (editingItem) {
        await updateDoc(doc(db, 'invoice_items', editingItem.id), {
          name: itemForm.name.trim(),
          price: priceNum,
          category: itemForm.category.trim(),
          description: itemForm.description.trim(),
          updatedAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, 'invoice_items'), {
          name: itemForm.name.trim(),
          price: priceNum,
          category: itemForm.category.trim(),
          description: itemForm.description.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      setShowItemModal(false);
      setEditingItem(null);
    } catch (err) {
      console.error('Error saving pricing item:', err);
      await showAlert({
        title: 'Save Failed',
        message: 'Could not save pricing item. Please check permissions.',
        type: 'error'
      });
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeletePricingItem = async (item: PricingItem) => {
    if (!isFounder) return;
    const ok = await showConfirm({
      title: 'Delete Pricing Item',
      message: `Remove "${item.name}" from the pricing catalog?`,
      confirmText: 'Delete',
      isDestructive: true
    });
    if (!ok) return;

    try {
      await deleteDoc(doc(db, 'invoice_items', item.id));
    } catch (err) {
      console.error('Error deleting pricing item:', err);
    }
  };

  const downloadInvoicePdf = (inv: {
    invoiceNumber: string;
    clientName: string;
    clientPhone?: string;
    notes?: string;
    items: InvoiceLineItem[];
    totalAmount: number;
    dateStr?: string;
  }) => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    // Split outer frame: peach top half (#EED4BE) + charcoal bottom half (#1A1A1A)
    pdf.setFillColor(238, 212, 190);
    pdf.rect(0, 0, pageW, pageH / 2, 'F');
    pdf.setFillColor(26, 26, 26);
    pdf.rect(0, pageH / 2, pageW, pageH / 2, 'F');

    // Inner cream card (#FAF8F5)
    pdf.setFillColor(250, 248, 245);
    pdf.rect(9, 9, pageW - 18, pageH - 18, 'F');

    // Header: FLYGGO (left) + INVOICE (right)
    pdf.setTextColor(43, 43, 43);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text('FLYGGO', 20, 30);

    pdf.setFontSize(30);
    pdf.text('INVOICE', pageW - 20, 36, { align: 'right' });

    // Invoice To
    pdf.setFontSize(10.5);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`INVOICE TO:  ${inv.clientName}`, 20, 62);
    if (inv.clientPhone) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(90, 90, 90);
      pdf.text(`Phone: ${inv.clientPhone}`, 20, 68);
    }

    const baseSubtotal = inv.items.reduce((sum, item) => sum + Number(item.price) * item.qty, 0);
    const manualDiscount = Math.max(0, baseSubtotal - inv.totalAmount);
    const displayItems = inv.items.map((item) => {
      const basePrice = Number(item.price) || 0;
      const markup = basePrice > 5000 ? 8000 : 0;
      const displayPrice = basePrice + markup;
      return {
        ...item,
        displayPrice,
        displayTotal: displayPrice * item.qty
      };
    });
    const subtotal = displayItems.reduce((sum, item) => sum + item.displayTotal, 0);
    const discount = (subtotal - baseSubtotal) + manualDiscount;

    autoTable(pdf, {
      startY: inv.clientPhone ? 78 : 74,
      margin: { left: 20, right: 20 },
      theme: 'plain',
      head: [['NO', 'ITEM DESCRIPTIONS', 'PRICE', 'QTY', 'TOTAL']],
      body: displayItems.map((item, idx) => [
        String(idx + 1).padStart(2, '0'),
        item.name,
        `${item.displayPrice.toLocaleString('en-IN')}/-`,
        String(item.qty),
        `${item.displayTotal.toLocaleString('en-IN')}/-`
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        textColor: [60, 60, 60],
        cellPadding: { top: 5, bottom: 5, left: 2, right: 2 },
        valign: 'top'
      },
      headStyles: {
        fontStyle: 'bold',
        fontSize: 9.5,
        textColor: [43, 43, 43],
        cellPadding: { top: 4, bottom: 4, left: 2, right: 2 }
      },
      columnStyles: {
        0: { cellWidth: 16, halign: 'left' },
        1: { cellWidth: 74, halign: 'left' },
        2: { cellWidth: 28, halign: 'center' },
        3: { cellWidth: 20, halign: 'center' },
        4: { cellWidth: 32, halign: 'right' }
      },
      didDrawCell: (data) => {
        if (data.section === 'head' && data.column.index === 0) {
          pdf.setDrawColor(43, 43, 43);
          pdf.setLineWidth(0.45);
          pdf.line(20, data.cell.y + data.cell.height, pageW - 20, data.cell.y + data.cell.height);
        }
      }
    });

    const tableEndY = ((pdf as any).lastAutoTable?.finalY || 140) + 2;
    pdf.setDrawColor(43, 43, 43);
    pdf.setLineWidth(0.45);
    pdf.line(20, tableEndY, pageW - 20, tableEndY);

    // Subtotal / Discount / Total block
    let totalsY = tableEndY + 11;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(43, 43, 43);

    pdf.text('SUBTOTAL', 115, totalsY);
    pdf.text(`${subtotal.toLocaleString('en-IN')}/-`, pageW - 20, totalsY, { align: 'right' });

    if (discount > 0) {
      totalsY += 9;
      pdf.text('DISCOUNT', 115, totalsY);
      pdf.text(`${discount.toLocaleString('en-IN')}/-`, pageW - 20, totalsY, { align: 'right' });
    }

    totalsY += 9;
    pdf.text('TOTAL', 115, totalsY);
    pdf.text(`${inv.totalAmount.toLocaleString('en-IN')}/-`, pageW - 20, totalsY, { align: 'right' });

    if (inv.notes) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(95, 95, 95);
      pdf.text(`Notes: ${inv.notes}`, 20, totalsY + 12, { maxWidth: pageW - 40 });
    }

    // Footer divider & 4-column Flyggo contact info
    const footerLineY = pageH - 42;
    pdf.setDrawColor(80, 80, 80);
    pdf.setLineWidth(0.35);
    pdf.line(20, footerLineY, pageW - 20, footerLineY);

    const footerY = footerLineY + 10;
    pdf.setFontSize(8.5);
    pdf.setTextColor(43, 43, 43);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Contact:', 20, footerY);
    pdf.text('9363190227', 20, footerY + 4.5);

    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(80, 80, 80);
    pdf.text('Website:', 58, footerY);
    pdf.text('www.flyggo.com', 58, footerY + 4.5);

    pdf.text('Email:', 105, footerY);
    pdf.text('sales@flyggo.com', 105, footerY + 4.5);

    pdf.text('Address:', 148, footerY);
    pdf.text('B70 C COLONY POLLACHI.', 148, footerY + 4.5);

    const safeClientName = (inv.clientName || 'Client')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, ' ');
    pdf.save(`${safeClientName} - ${inv.invoiceNumber}.pdf`);
  };

  const handleSaveAndDownloadInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email || selectedLineItems.length === 0) {
      await showAlert({
        title: 'No Items Selected',
        message: 'Please check at least one pricing item to generate an invoice.',
        type: 'warning'
      });
      return;
    }
    if (!clientName.trim()) {
      await showAlert({
        title: 'Client Name Required',
        message: 'Please enter the client name.',
        type: 'warning'
      });
      return;
    }

    setSavingInvoice(true);
    try {
      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
      await addDoc(collection(db, 'invoices'), {
        invoiceNumber,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        notes: invoiceNotes.trim(),
        items: selectedLineItems,
        totalAmount: totalCost,
        createdBy: user.email.trim().toLowerCase(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      downloadInvoicePdf({
        invoiceNumber,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        notes: invoiceNotes.trim(),
        items: selectedLineItems,
        totalAmount: totalCost
      });

      setClientName('');
      setClientPhone('');
      setDiscountAmount('');
      setInvoiceNotes('');
      setSelectedQty({});
      setCustomItems([]);
      await showAlert({
        title: 'Invoice Created',
        message: `Invoice ${invoiceNumber} saved and downloaded.`,
        type: 'success'
      });
    } catch (err) {
      console.error('Error creating invoice:', err);
      await showAlert({
        title: 'Save Failed',
        message: 'Could not save invoice. Please try again.',
        type: 'error'
      });
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleDeleteInvoice = async (inv: SavedInvoice) => {
    const ok = await showConfirm({
      title: 'Delete Invoice',
      message: `Delete invoice ${inv.invoiceNumber} for ${inv.clientName}?`,
      confirmText: 'Delete',
      isDestructive: true
    });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, 'invoices', inv.id));
    } catch (err) {
      console.error('Error deleting invoice:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-primary" />
            Invoice &amp; Pricing
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isFounder
              ? 'Manage service pricing items, check items to calculate total cost, and generate client invoices.'
              : 'Select services/items to calculate total cost and generate client invoices.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-secondary/60 p-1 rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'calculator'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Cost Calculator
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'saved'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Saved Invoices ({savedInvoices.length})
            </button>
          </div>

          {isFounder && (
            <button
              type="button"
              onClick={openAddItemModal}
              className="bg-foreground text-background hover:opacity-90 px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Pricing Item
            </button>
          )}
        </div>
      </div>

      {activeTab === 'calculator' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Pricing Catalog Checklist */}
          <div className="lg:col-span-7 bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-border bg-secondary/30 flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground">
                Pricing Items ({pricingItems.length})
              </h2>
              <span className="text-xs text-muted-foreground">
                Check items to include in total
              </span>
            </div>

            {pricingItems.length === 0 ? (
              <div className="p-10 text-center text-muted-foreground text-sm">
                <IndianRupee className="w-8 h-8 mx-auto mb-2 opacity-20" />
                {isFounder
                  ? 'No pricing items yet. Click "Add Pricing Item" to add services & rates.'
                  : 'No items available.'}
              </div>
            ) : (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {pricingItems.map((item) => {
                  const qty = selectedQty[item.id] || 0;
                  const isChecked = qty > 0;
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleItem(item.id)}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-4 min-h-[170px] transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-primary/5 border-foreground/60 shadow-sm'
                          : 'bg-background border-border hover:border-foreground/30 hover:bg-secondary/20'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? 'bg-foreground border-foreground text-background'
                                  : 'border-muted-foreground/40 bg-background'
                              }`}
                            >
                              {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </div>
                            {item.category && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                                {item.category}
                              </span>
                            )}
                          </div>

                          {isFounder && (
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors cursor-pointer"
                                title="Edit Pricing Item"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePricingItem(item)}
                                className="p-1.5 text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors cursor-pointer"
                                title="Delete Pricing Item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="font-bold text-sm text-foreground">{item.name}</div>
                          {item.description && (
                            <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap break-words line-clamp-4">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className="pt-3 border-t border-border/60 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-base font-bold text-foreground">
                          ₹ {Number(item.price).toLocaleString('en-IN')}
                        </span>
                        {isChecked ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">Qty</span>
                            <input
                              type="number"
                              min={1}
                              value={qty}
                              onChange={(e) => updateItemQty(item.id, Number(e.target.value))}
                              className="w-14 bg-background border border-border rounded-lg px-2 py-1 text-xs text-center font-semibold"
                              title="Quantity"
                            />
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-muted-foreground">Click to select</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Custom One-off Item */}
            <div className="p-4 border-t border-border bg-secondary/20">
              <p className="text-xs font-semibold text-muted-foreground mb-2">Add Custom Item to This Quote</p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Custom item name"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="flex-1 min-w-[160px] bg-background border border-border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Price (₹)"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="w-28 bg-background border border-border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  onClick={handleAddCustomItem}
                  className="px-3.5 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground text-xs font-bold border border-border cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Total Cost & Invoice Form */}
          <div className="lg:col-span-5 bg-card border border-border rounded-2xl shadow-sm p-6 space-y-5 sticky top-6">
            <div className="p-4 rounded-xl bg-foreground text-background flex items-center justify-between">
              <div>
                <p className="text-xs opacity-80 font-medium">Total Calculated Cost</p>
                <p className="text-3xl font-bold mt-0.5">₹ {totalCost.toLocaleString('en-IN')}</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-background/15">
                {selectedLineItems.length} {selectedLineItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {selectedLineItems.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1 border-b border-border pb-4">
                {selectedLineItems.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex items-center justify-between text-xs">
                    <span className="text-foreground font-medium truncate pr-2">
                      {item.name} × {item.qty}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold text-foreground">
                        ₹ {(item.price * item.qty).toLocaleString('en-IN')}
                      </span>
                      {item.category === 'Custom' && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomItems((prev) => prev.filter((_, cIdx) => cIdx !== idx - (selectedLineItems.length - customItems.length)))
                          }
                          className="text-red-500 hover:underline text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveAndDownloadInvoice} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Client Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Enter client name"
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Client Phone
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="Optional phone number"
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Extra Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  placeholder="Optional extra discount (e.g. 1000)"
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Notes / Payment Terms
                </label>
                <textarea
                  rows={2}
                  value={invoiceNotes}
                  onChange={(e) => setInvoiceNotes(e.target.value)}
                  placeholder="Optional notes..."
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingInvoice || selectedLineItems.length === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-foreground text-background font-bold text-sm hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity cursor-pointer"
              >
                {savingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Save &amp; Download Invoice PDF
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
          {savedInvoices.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground text-sm">
              <FileText className="w-10 h-10 mx-auto mb-3 opacity-20" />
              No saved invoices yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary/40 border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3.5">Invoice #</th>
                    <th className="px-5 py-3.5">Client</th>
                    <th className="px-5 py-3.5">Items</th>
                    <th className="px-5 py-3.5">Total</th>
                    <th className="px-5 py-3.5">Created By</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {savedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-secondary/20">
                      <td className="px-5 py-3.5 font-mono font-semibold text-xs">{inv.invoiceNumber}</td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-foreground">{inv.clientName}</div>
                        {inv.clientPhone && <div className="text-xs text-muted-foreground">{inv.clientPhone}</div>}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted-foreground">
                        {inv.items?.map((i) => `${i.name} (×${i.qty})`).join(', ')}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-foreground">
                        ₹ {Number(inv.totalAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted-foreground">{inv.createdBy}</td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              downloadInvoicePdf({
                                invoiceNumber: inv.invoiceNumber,
                                clientName: inv.clientName,
                                clientPhone: inv.clientPhone,
                                notes: inv.notes,
                                items: inv.items || [],
                                totalAmount: inv.totalAmount || 0,
                                dateStr: inv.createdAt?.toDate
                                  ? inv.createdAt.toDate().toLocaleDateString('en-IN')
                                  : undefined
                              })
                            }
                            className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-md cursor-pointer"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv)}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer"
                            title="Delete Invoice"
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
        </div>
      )}

      {/* Founder Add/Edit Pricing Item Modal */}
      <AnimatePresence>
        {showItemModal && isFounder && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
            onClick={() => !savingItem && setShowItemModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                disabled={savingItem}
                className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary"
              >
                <X className="w-4 h-4" />
              </button>

              <h2 className="text-lg font-bold text-foreground mb-4">
                {editingItem ? 'Edit Pricing Item' : 'Add Pricing Item'}
              </h2>

              <form onSubmit={handleSavePricingItem} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Item / Service Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    placeholder="e.g. Business Website, SEO Setup"
                    className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Price (₹) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      value={itemForm.price}
                      onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                      placeholder="15000"
                      className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      value={itemForm.category}
                      onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                      placeholder="Website / App / Add-on"
                      className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={itemForm.description}
                    onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                    placeholder="Optional details about this item..."
                    className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowItemModal(false)}
                    disabled={savingItem}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingItem}
                    className="px-5 py-2 rounded-lg bg-foreground text-background text-sm font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {savingItem && <Loader2 className="w-4 h-4 animate-spin" />}
                    {editingItem ? 'Save Changes' : 'Add Item'}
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
