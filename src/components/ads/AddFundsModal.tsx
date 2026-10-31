"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  Wallet, 
  CreditCard, 
  ArrowUpRight, 
  CheckCircle2, 
  RefreshCw, 
  AlertCircle, 
  X, 
  Sparkles, 
  ShieldCheck, 
  ExternalLink,
  QrCode
} from 'lucide-react';
import { formatCurrency } from '@/lib/meta';
import { triggerMetaSync, fetchMetaPayments } from '@/lib/meta-client';
import { cn } from '@/lib/utils';

export interface AddFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountId?: string;
  accountName?: string;
  currentBalance?: number;
  currency?: string;
  onSuccess?: (newBalance: number) => void;
}

const PRESET_AMOUNTS = [500, 1000, 2000, 5000];

export function AddFundsModal({
  isOpen,
  onClose,
  accountId = '',
  accountName = 'Meta Ad Account',
  currentBalance = 0,
  currency = 'INR',
  onSuccess,
}: AddFundsModalProps) {
  const [selectedAmount, setSelectedAmount] = useState<number>(1000);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [pollCount, setPollCount] = useState<number>(0);
  const [verifiedDeposit, setVerifiedDeposit] = useState<{ amount: number; newBalance: number } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const initialBalanceRef = useRef<number>(currentBalance);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  const cleanAccountId = accountId.replace('act_', '');
  const activeAmount = isCustom ? (parseFloat(customAmount) || 0) : selectedAmount;
  const projectedBalance = currentBalance + activeAmount;

  useEffect(() => {
    if (isOpen) {
      initialBalanceRef.current = currentBalance;
      setVerifiedDeposit(null);
      setIsVerifying(false);
      setVerifyError(null);
      setPollCount(0);
    } else {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    }
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [isOpen, currentBalance]);

  if (!isOpen) return null;

  const handleLaunchPayment = () => {
    setIsVerifying(true);
    setVerifyError(null);
    setPollCount(0);
    initialBalanceRef.current = currentBalance;

    // Target Meta Billing Hub Payment Settings directly for this ad account
    const metaBillingUrl = cleanAccountId 
      ? `https://business.facebook.com/billing_hub/payment_settings?act=${cleanAccountId}`
      : 'https://business.facebook.com/billing_hub/payment_settings';

    // Open Meta Billing Hub in a popup window
    const popupWidth = 1000;
    const popupHeight = 750;
    const left = window.screenX + (window.outerWidth - popupWidth) / 2;
    const top = window.screenY + (window.outerHeight - popupHeight) / 2;

    window.open(
      metaBillingUrl,
      'MetaAddFundsWindow',
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},scrollbars=yes,status=yes`
    );

    // Start auto-polling Meta Graph API to detect the completed payment
    startAutoPolling();
  };

  const checkPaymentStatus = async (): Promise<boolean> => {
    try {
      // Trigger a sync from Meta to refresh tokens & cache
      await triggerMetaSync().catch(() => {});
      const res = await fetchMetaPayments();
      
      const newBal = res.walletBalance ?? 0;
      // If wallet balance increased OR present month deposits increased
      if (newBal > initialBalanceRef.current) {
        const added = parseFloat((newBal - initialBalanceRef.current).toFixed(2));
        setVerifiedDeposit({
          amount: added > 0 ? added : activeAmount,
          newBalance: newBal,
        });
        setIsVerifying(false);
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        if (onSuccess) onSuccess(newBal);
        return true;
      }
    } catch (err: any) {
      console.warn('Polling check error:', err);
    }
    return false;
  };

  const startAutoPolling = () => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);

    let attempts = 0;
    const maxAttempts = 30; // 30 * 3s = 90 seconds

    pollTimerRef.current = setInterval(async () => {
      attempts++;
      setPollCount(attempts);

      const detected = await checkPaymentStatus();
      if (detected || attempts >= maxAttempts) {
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        if (!detected && attempts >= maxAttempts) {
          setIsVerifying(false);
          setVerifyError(
            'Payment detection timed out. If you already completed UPI payment, click "Check Again" below.'
          );
        }
      }
    }, 3000);
  };

  const handleManualCheck = async () => {
    setIsVerifying(true);
    setVerifyError(null);
    const detected = await checkPaymentStatus();
    setIsVerifying(false);
    if (!detected) {
      setVerifyError(
        'Meta has not registered the new deposit yet. If you just approved on UPI, please wait 5-10 seconds and try again.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Add Funds to Meta Wallet</h3>
              <p className="text-xs text-muted-foreground">
                Official prepaid ad balance for <span className="font-semibold text-foreground">{accountName}</span>
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* VERIFIED SUCCESS SCREEN */}
        {verifiedDeposit ? (
          <div className="py-8 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                Payment Confirmed &amp; Updated
              </span>
              <h4 className="text-2xl font-black text-foreground font-mono">
                +{formatCurrency(verifiedDeposit.amount, currency)}
              </h4>
              <p className="text-xs text-muted-foreground">
                Successfully deposited into Meta Ad Account ({cleanAccountId}).
              </p>
            </div>

            <div className="p-4 rounded-xl bg-secondary/50 border border-border flex items-center justify-between text-xs font-mono max-w-xs mx-auto">
              <span className="text-muted-foreground font-sans">New Available Balance:</span>
              <span className="font-bold text-foreground text-sm">
                {formatCurrency(verifiedDeposit.newBalance, currency)}
              </span>
            </div>

            <div className="pt-2">
              <button
                onClick={onClose}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        ) : isVerifying ? (
          /* LIVE AUTO-DETECTION SCREEN */
          <div className="py-8 text-center space-y-5 animate-in fade-in duration-200">
            <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
              <Wallet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>

            <div className="space-y-1">
              <h4 className="text-base font-bold text-foreground">Waiting for Payment Approval</h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Please complete the UPI / Card payment in the Meta checkout window or your mobile UPI app (PhonePe, Google Pay, Paytm).
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-secondary/40 border border-border text-xs space-y-1 max-w-sm mx-auto font-mono text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Account ID:</span>
                <span className="font-semibold text-foreground">{cleanAccountId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Deposit Amount:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(activeAmount, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[11px]">
                <span>Auto-detection status:</span>
                <span className="font-sans text-primary flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                  Listening live ({pollCount * 3}s)
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                onClick={handleManualCheck}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check Again</span>
              </button>
              <button
                onClick={() => setIsVerifying(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            </div>

            <div className="pt-1 text-[11px] text-muted-foreground flex flex-wrap items-center justify-center gap-2">
              <span>Checkout popup blocked?</span>
              <a
                href={`https://business.facebook.com/billing_hub/payment_settings?act=${cleanAccountId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline inline-flex items-center gap-0.5 font-medium"
              >
                <span>Open Meta Payment Settings</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <span>or</span>
              <a
                href={`https://adsmanager.facebook.com/adsmanager/manage/billing?act=${cleanAccountId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline inline-flex items-center gap-0.5 font-medium"
              >
                <span>Ads Manager Billing</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ) : (
          /* AMOUNT SELECTION & CHECKOUT LAUNCH */
          <div className="space-y-5">
            {/* Balance Preview Card */}
            <div className="p-4 rounded-xl bg-secondary/30 border border-border flex items-center justify-between">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  Current Wallet Balance
                </span>
                <p className="text-lg font-bold text-foreground font-mono">
                  {formatCurrency(currentBalance, currency)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  After Deposit
                </span>
                <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                  {formatCurrency(projectedBalance, currency)}
                </p>
              </div>
            </div>

            {/* Quick Amount Selection Chips */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Select Deposit Amount ({currency})</span>
                {isCustom && <span className="text-[11px] text-muted-foreground">Custom Amount</span>}
              </label>

              <div className="grid grid-cols-4 gap-2">
                {PRESET_AMOUNTS.map((amt) => {
                  const isSelected = !isCustom && selectedAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setSelectedAmount(amt);
                        setIsCustom(false);
                      }}
                      className={cn(
                        "py-2.5 px-3 rounded-xl border text-xs font-mono font-bold transition-all text-center",
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-500/30"
                          : "border-border bg-card text-foreground hover:bg-secondary"
                      )}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>

              {/* Custom Amount Input Option */}
              <div className="pt-1">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground font-mono">
                    ₹
                  </span>
                  <input
                    type="number"
                    placeholder="Or enter custom amount (e.g. 1500)"
                    value={customAmount}
                    onChange={(e) => {
                      setCustomAmount(e.target.value);
                      setIsCustom(true);
                    }}
                    className={cn(
                      "w-full bg-background border rounded-xl pl-8 pr-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring",
                      isCustom ? "border-emerald-500 ring-1 ring-emerald-500/30" : "border-border"
                    )}
                  />
                </div>
              </div>
            </div>

            {/* Payment Method Details */}
            <div className="p-3.5 rounded-xl bg-secondary/30 border border-border space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Verified Meta Billing Gateway (India)</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Under RBI banking regulations, ad payments are processed directly with Meta via 2-Factor Authentication (UPI PIN or 3DS OTP). 
                Once approved in your UPI app (Google Pay, PhonePe, Paytm), Flyggo instantly detects the deposit and updates your wallet balance.
              </p>
            </div>

            {verifyError && (
              <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLaunchPayment}
                disabled={activeAmount <= 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Proceed to Pay {formatCurrency(activeAmount, currency)}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
