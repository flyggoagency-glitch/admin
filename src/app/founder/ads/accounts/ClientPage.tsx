"use client";

import React, { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Building2, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  LogOut, 
  ExternalLink, 
  ShieldCheck, 
  Layers, 
  Key, 
  Radio, 
  Copy, 
  Check, 
  Clock,
  Settings,
  Lock,
  Save,
  Sliders,
  Share2
} from 'lucide-react';
import { AdTabs } from '@/components/ads/AdTabs';
import { ShareClientPortalModal } from '@/components/ads/ShareClientPortalModal';
import { 
  fetchMetaStatus, 
  selectMetaAdAccount, 
  disconnectMetaIntegration, 
  getMetaOAuthUrl, 
  triggerMetaSync, 
  fetchMetaConfig,
  saveMetaConfig,
  fetchSharedPortals,
  MetaStatusResponse,
  MetaConfigResponse,
  SharedPortalItem
} from '@/lib/meta-client';
import { cn } from '@/lib/utils';

export default function AdAccountsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [status, setStatus] = useState<MetaStatusResponse | null>(null);
  const [config, setConfig] = useState<MetaConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [showDisconnectModal, setShowDisconnectModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [appIdInput, setAppIdInput] = useState('1120766250324027');
  const [appSecretInput, setAppSecretInput] = useState('6eb4cf70c18d7793c7961d4e395222e4');
  const [configIdInput, setConfigIdInput] = useState('');
  const [accessTokenInput, setAccessTokenInput] = useState('');
  const [accountIdInput, setAccountIdInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);

  // Client Portal Sharing states
  const [sharedPortals, setSharedPortals] = useState<Record<string, SharedPortalItem>>({});
  const [selectedShareAccount, setSelectedShareAccount] = useState<{
    id: string;
    account_id: string;
    name: string;
    currency: string;
  } | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Read URL search params for OAuth redirect results
  useEffect(() => {
    const statusParam = searchParams.get('status');
    const errorParam = searchParams.get('error');
    const warningParam = searchParams.get('warning');

    if (statusParam === 'connected') {
      setNotification({
        type: 'success',
        message: 'Meta Ads account successfully authorized and connected! Syncing live campaigns.',
      });
      router.replace('/founder/ads/accounts');
    } else if (errorParam) {
      setNotification({
        type: 'error',
        message: decodeURIComponent(errorParam),
      });
      router.replace('/founder/ads/accounts');
    } else if (warningParam === 'no_ad_accounts') {
      setNotification({
        type: 'warning',
        message: 'Meta login succeeded, but no accessible advertising accounts were found for your user. Please grant ad account permissions in Meta Business Manager.',
      });
      router.replace('/founder/ads/accounts');
    }
  }, [searchParams, router]);

  const loadStatus = async () => {
    try {
      const [res, cfg, portalsList] = await Promise.all([
        fetchMetaStatus().catch(() => null),
        fetchMetaConfig().catch(() => null),
        fetchSharedPortals().catch(() => []),
      ]);
      if (res) setStatus(res);
      if (cfg) {
        setConfig(cfg);
        if (cfg.appId) setAppIdInput(cfg.appId);
        if (cfg.configId) setConfigIdInput(cfg.configId);
      }
      if (portalsList && Array.isArray(portalsList)) {
        const map: Record<string, SharedPortalItem> = {};
        portalsList.forEach((p: SharedPortalItem) => {
          map[p.accountId.replace('act_', '')] = p;
        });
        setSharedPortals(map);
      }
    } catch (err: any) {
      console.error('Failed to load status:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    setNotification(null);
    try {
      const url = await getMetaOAuthUrl();
      if (url) {
        window.location.href = url;
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to initiate Meta OAuth authorization.',
      });
      setConnecting(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveMetaConfig({
        appId: appIdInput.trim() || '1120766250324027',
        appSecret: appSecretInput.trim() || '6eb4cf70c18d7793c7961d4e395222e4',
        configId: configIdInput.trim() || undefined,
        accessToken: accessTokenInput.trim() || undefined,
        accountId: accountIdInput.trim() || undefined,
      });
      await loadStatus();
      setShowConfigModal(false);
      setNotification({
        type: 'success',
        message: accessTokenInput.trim() 
          ? 'Meta Account connected directly with permanent token!' 
          : 'Meta Developer credentials saved! Initiating connection...',
      });
      if (!accessTokenInput.trim()) {
        const url = await getMetaOAuthUrl();
        if (url) window.location.href = url;
      }
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to save Meta App credentials.',
      });
      setSavingConfig(false);
    }
  };

  const handleAccountSelect = async (accountId: string) => {
    setSelecting(true);
    try {
      await selectMetaAdAccount(accountId);
      await loadStatus();
      setNotification({
        type: 'success',
        message: `Switched active advertising account to ${accountId}.`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to switch ad account.',
      });
    } finally {
      setSelecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectMetaIntegration();
      setShowDisconnectModal(false);
      await loadStatus();
      setNotification({
        type: 'success',
        message: 'Meta Advertising account has been disconnected.',
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to disconnect account.',
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const redirectUri = typeof window !== 'undefined' ? `${window.location.origin}/api/meta/callback` : 'https://admin.flyggo.com/api/meta/callback';

  const copyToClipboard = () => {
    navigator.clipboard.writeText(redirectUri);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 2000);
  };

  const connected = status?.connected ?? false;
  const isExpired = status?.status === 'expired';

  return (
    <div className="space-y-8 pb-16">
      <AdTabs
        title="Ad Management — Ad Accounts"
        description="Connect and manage your Meta (Facebook & Instagram) advertising accounts."
        connected={connected}
        accountName={status?.selectedAccount?.name}
        accountId={status?.selectedAccount?.account_id}
        currency={status?.currency}
        lastSyncedAt={status?.lastSyncAt}
      />

      {notification && (
        <div className={cn(
          "p-4 rounded-xl text-sm flex items-start justify-between border",
          notification.type === 'success' && "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400",
          notification.type === 'error' && "bg-destructive/10 border-destructive/20 text-destructive",
          notification.type === 'warning' && "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400"
        )}>
          <div className="flex items-center gap-2.5">
            {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-xs font-bold opacity-60 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Connection Status Card */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
          <div className="flex items-center gap-4">
            <div className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
              connected 
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                : "bg-secondary text-muted-foreground border border-border"
            )}>
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-foreground">
                  Meta Marketing API Integration
                </h3>
                <span className={cn(
                  "px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider",
                  connected
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                    : isExpired
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                    : "bg-secondary text-muted-foreground border border-border"
                )}>
                  {connected ? 'Active & Connected' : isExpired ? 'Token Expired' : 'Not Connected'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Authorized via Meta Developer App: <strong>flyggo hq</strong> (Scope: <code>ads_read</code>)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors"
              title="Configure or update Meta App ID and Secret"
            >
              <Key className="w-3.5 h-3.5 text-primary" />
              {config?.appId ? 'Edit App Credentials' : 'Set Credentials'}
            </button>

            {!connected || isExpired ? (
              <button
                onClick={handleConnect}
                disabled={connecting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50"
              >
                {connecting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {isExpired ? 'Reconnect Meta Account' : 'Connect Meta Ads Account'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleConnect}
                  disabled={connecting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", connecting && "animate-spin")} />
                  Re-authorize
                </button>
                <button
                  onClick={() => setShowDisconnectModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-destructive hover:bg-destructive/10 border border-destructive/20 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Credentials Warning Banner if not configured */}
        {(!config?.appId || !config?.hasSecret) && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-700 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
              <span>
                <strong>Meta App Credentials Required:</strong> Please enter your <strong>Meta App ID</strong> and <strong>App Secret</strong> from your Meta Developer App (<code>flyggo hq</code>).
              </span>
            </div>
            <button
              onClick={() => setShowConfigModal(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-amber-950 font-semibold hover:bg-amber-400 text-xs shrink-0 transition-colors"
            >
              Enter Credentials
            </button>
          </div>
        )}

        {/* Selected Account Info Bar */}
        {connected && status?.selectedAccount && (
          <div className="pt-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-secondary/30 border border-border">
              <span className="text-muted-foreground block mb-1">Account Name</span>
              <span className="font-semibold text-foreground text-sm truncate block">
                {status.selectedAccount.name}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-secondary/30 border border-border">
              <span className="text-muted-foreground block mb-1">Account ID</span>
              <span className="font-mono font-semibold text-foreground text-sm">
                {status.selectedAccount.account_id}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-secondary/30 border border-border">
              <span className="text-muted-foreground block mb-1">Currency</span>
              <span className="font-semibold text-foreground text-sm">
                {status.selectedAccount.currency} ({status.selectedAccount.currency === 'INR' ? '₹' : '$'})
              </span>
            </div>
            <div className="p-3 rounded-xl bg-secondary/30 border border-border">
              <span className="text-muted-foreground block mb-1">Timezone</span>
              <span className="font-semibold text-foreground text-sm">
                {status.selectedAccount.timezone_name}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Available Ad Accounts Selector */}
      {connected && (status?.adAccounts?.length || 0) > 0 && (
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Accessible Ad Accounts ({status?.adAccounts.length})
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select which advertising account you want to inspect in the Overview, Campaigns, and Reports modules.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {status?.adAccounts.map((account) => {
              const isSelected = account.id === status.selectedAccountId || account.account_id === status.selectedAccountId;
              const cleanId = account.account_id || account.id.replace('act_', '');
              const activePortal = sharedPortals[cleanId];
              const isShareActive = activePortal?.isActive;

              return (
                <div
                  key={account.id}
                  onClick={() => !isSelected && !selecting && handleAccountSelect(account.id)}
                  className={cn(
                    "p-4 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                    isSelected
                      ? "bg-primary/5 border-primary shadow-sm"
                      : "bg-secondary/20 border-border hover:bg-secondary/40 hover:border-foreground/20"
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {account.name}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] bg-primary text-primary-foreground font-bold px-2 py-0.5 rounded-full">
                          CURRENT VIEW
                        </span>
                      )}
                      {isShareActive && (
                        <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Link Active
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      ID: {account.account_id} • {account.currency} • {account.timezone_name}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedShareAccount({
                          id: account.id,
                          account_id: account.account_id,
                          name: account.name,
                          currency: account.currency,
                        });
                        setIsShareModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-colors"
                      title="Share selective profile complete statistics link to client"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share Link</span>
                    </button>

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-primary px-2.5 py-1 rounded-lg bg-primary/10">
                        <CheckCircle2 className="w-4 h-4 text-primary" />
                        Selected
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={selecting}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border"
                      >
                        Select
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Meta Developer App Configuration Setup Guide */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Key className="w-4 h-4 text-primary" />
          <h3 className="text-base font-bold text-foreground">
            Meta Developer App Setup (flyggo hq)
          </h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          To ensure seamless Facebook Login for Business and token authorization, verify that your Meta App has the exact redirect URI whitelisted in the Meta Developer Portal.
        </p>

        <div className="bg-secondary/40 border border-border rounded-xl p-4 space-y-3 text-xs">
          <div>
            <span className="font-semibold text-foreground block mb-1">Valid OAuth Redirect URI:</span>
            <div className="flex items-center gap-2">
              <code className="bg-background border border-border px-3 py-1.5 rounded-lg font-mono text-[11px] flex-1 text-foreground select-all">
                {redirectUri}
              </code>
              <button
                onClick={copyToClipboard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 border border-border"
              >
                {copiedUri ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUri ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="pt-2 text-muted-foreground space-y-1">
            <p>1. Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="text-primary underline inline-flex items-center gap-0.5">Meta Developer Dashboard <ExternalLink className="w-3 h-3" /></a> and choose <strong>flyggo hq</strong>.</p>
            <p>2. Go to <strong>Use cases &gt; Customize permissions</strong> and ensure <code>ads_read</code> &amp; <code>read_insights</code> are selected.</p>
            <p>3. Go to <strong>Facebook Login for Business &gt; Settings</strong> and paste the redirect URI into <em>Valid OAuth Redirect URIs</em>.</p>
          </div>
        </div>
      </div>

      {/* Disconnect Confirmation Modal */}
      {showDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center">
              <LogOut className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">Disconnect Meta Account?</h3>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Disconnecting will remove authorized access tokens from the server and stop automated campaign tracking. Your existing campaigns inside Meta Ads Manager will remain completely untouched.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowDisconnectModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-all shadow-sm"
              >
                {disconnecting ? 'Disconnecting...' : 'Yes, Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Meta Developer Credentials Configuration Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Configure Meta Developer Credentials</h3>
                  <p className="text-xs text-muted-foreground">App Name: <strong>flyggo hq</strong></p>
                </div>
              </div>
              <button
                onClick={() => setShowConfigModal(false)}
                className="text-muted-foreground hover:text-foreground text-xs p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Meta App ID <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={appIdInput}
                  onChange={(e) => setAppIdInput(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Found on developers.facebook.com &gt; <strong>flyggo hq</strong> header.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Meta App Secret <span className="text-destructive">*</span>
                </label>
                <input
                  type="password"
                  value={appSecretInput}
                  onChange={(e) => setAppSecretInput(e.target.value)}
                  placeholder={config?.hasSecret ? "•••••••••••••••• (Secret saved. Enter new to update)" : "e.g. 9b7e3f2..."}
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Found under <strong>App settings &gt; Basic &gt; App secret</strong>. Kept strictly on the server.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Configuration ID (Optional)
                </label>
                <input
                  type="text"
                  value={configIdInput}
                  onChange={(e) => setConfigIdInput(e.target.value)}
                  placeholder="Leave blank if not using custom Business Login Configuration ID"
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs"
                />
              </div>

              <div className="pt-2 border-t border-border">
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-foreground">
                    Direct Meta Access Token (Instant Auto-Connect)
                  </label>
                  <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded font-medium">Permanent</span>
                </div>
                <input
                  type="password"
                  value={accessTokenInput}
                  onChange={(e) => setAccessTokenInput(e.target.value)}
                  placeholder="Paste Meta User or System User Access Token (EAAB...)"
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  If provided, the app connects automatically on startup without requiring OAuth redirects.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-secondary/50 border border-border text-[11px] space-y-1 text-muted-foreground">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Lock className="w-3.5 h-3.5 text-emerald-500" />
                  Zero-Secret Exposure
                </div>
                <p>
                  Credentials are saved in server configuration (.env.local) and never exposed to the client or browser storage.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50"
                >
                  {savingConfig ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save &amp; Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Client Portal Modal */}
      <ShareClientPortalModal
        isOpen={isShareModalOpen}
        onClose={() => {
          setIsShareModalOpen(false);
          setSelectedShareAccount(null);
          fetchSharedPortals().then(list => {
            if (Array.isArray(list)) {
              const map: Record<string, SharedPortalItem> = {};
              list.forEach((p: SharedPortalItem) => {
                map[p.accountId.replace('act_', '')] = p;
              });
              setSharedPortals(map);
            }
          }).catch(() => {});
        }}
        account={selectedShareAccount}
      />
    </div>
  );
}
