"use client";

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Share2, 
  Copy, 
  Check, 
  ExternalLink, 
  RefreshCw, 
  ShieldCheck, 
  Lock, 
  Eye, 
  AlertCircle,
  Building2,
  CheckCircle2,
  Power
} from 'lucide-react';
import { 
  createOrGetSharedPortal, 
  toggleSharedPortalActive, 
  regenerateSharedPortalToken,
  SharedPortalItem
} from '@/lib/meta-client';
import { cn } from '@/lib/utils';

interface ShareClientPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: {
    id: string;
    account_id: string;
    name: string;
    currency: string;
  } | null;
}

export function ShareClientPortalModal({
  isOpen,
  onClose,
  account,
}: ShareClientPortalModalProps) {
  const [portal, setPortal] = useState<SharedPortalItem | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [toggling, setToggling] = useState<boolean>(false);
  const [regenerating, setRegenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !account) {
      setPortal(null);
      setShareUrl('');
      setError(null);
      return;
    }

    const initPortal = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await createOrGetSharedPortal(account.id, account.name, account.currency);
        setPortal(res.portal);
        setShareUrl(res.shareUrl);
      } catch (err: any) {
        setError(err.message || 'Failed to generate client share link');
      } finally {
        setLoading(false);
      }
    };

    initPortal();
  }, [isOpen, account]);

  if (!isOpen || !account) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      const input = document.getElementById('share-url-input') as HTMLInputElement;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  };

  const handleToggle = async () => {
    if (!portal) return;
    setToggling(true);
    setError(null);
    try {
      const nextActive = !portal.isActive;
      const res = await toggleSharedPortalActive(portal.token, nextActive);
      setPortal(res.portal);
      setShareUrl(res.shareUrl);
    } catch (err: any) {
      setError(err.message || 'Failed to update link status');
    } finally {
      setToggling(false);
    }
  };

  const handleRegenerate = async () => {
    if (!confirm('Are you sure you want to regenerate this link? Any previous link shared with this client will immediately stop working.')) {
      return;
    }
    setRegenerating(true);
    setError(null);
    try {
      const res = await regenerateSharedPortalToken(account.id, account.name, account.currency);
      setPortal(res.portal);
      setShareUrl(res.shareUrl);
      setCopied(false);
    } catch (err: any) {
      setError(err.message || 'Failed to regenerate link');
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-xl bg-card border border-border rounded-3xl shadow-2xl p-6 sm:p-7 space-y-6 relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Share2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">
                  Share Client Portal
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Read-Only Isolated
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generate an isolated, real-time reporting link for your client.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected Client Card Header */}
        <div className="p-4 rounded-2xl bg-secondary/40 border border-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-background border border-border flex items-center justify-center text-foreground font-bold text-sm">
              <Building2 className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="font-semibold text-sm text-foreground">
                {account.name}
              </div>
              <div className="text-xs text-muted-foreground font-mono">
                Account ID: {account.account_id} • {account.currency}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={cn(
              "px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5",
              portal?.isActive
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                : "bg-destructive/10 text-destructive border border-destructive/20"
            )}>
              <span className={cn("w-1.5 h-1.5 rounded-full", portal?.isActive ? "bg-emerald-500" : "bg-destructive")} />
              {portal?.isActive ? 'Active' : 'Deactivated'}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Link Box */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-foreground block">
            Client Portal Share Link
          </label>
          <div className="flex items-center gap-2">
            <input
              id="share-url-input"
              type="text"
              readOnly
              value={loading ? 'Generating link...' : shareUrl}
              className="flex-1 bg-secondary/30 border border-border px-3.5 py-2.5 rounded-xl font-mono text-xs text-foreground select-all focus:outline-hidden focus:ring-1 focus:ring-primary"
            />
            <button
              onClick={handleCopy}
              disabled={loading || !shareUrl}
              className={cn(
                "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0",
                copied
                  ? "bg-emerald-600 text-white"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              )}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            No login is required for the client. They can bookmark or open this link directly.
          </p>
        </div>

        {/* Controls: Preview, Toggle Active, Regenerate */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div className="flex items-center gap-2">
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors",
                (!shareUrl || loading) && "pointer-events-none opacity-50"
              )}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Preview Portal
            </a>

            <button
              onClick={handleToggle}
              disabled={toggling || loading || !portal}
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors",
                portal?.isActive
                  ? "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
              )}
            >
              <Power className={cn("w-3.5 h-3.5", toggling && "animate-spin")} />
              {portal?.isActive ? 'Deactivate Link' : 'Activate Link'}
            </button>
          </div>

          <button
            onClick={handleRegenerate}
            disabled={regenerating || loading || !portal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
            title="Revoke the current link and generate a brand-new secret token"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", regenerating && "animate-spin")} />
            Regenerate Secret Link
          </button>
        </div>

        {/* Client Isolation Guarantee */}
        <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-primary">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Complete Client Profile Isolation</span>
          </div>
          <ul className="text-muted-foreground text-[11px] space-y-1 list-disc list-inside">
            <li>Clients strictly see <strong>only {account.name}</strong> statistics and live campaigns.</li>
            <li>No access to your other client ad accounts (no account switcher).</li>
            <li>Cannot modify budgets, edit campaigns, or disconnect integrations.</li>
            <li>Zero founder navigation or Meta access token disclosure.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
