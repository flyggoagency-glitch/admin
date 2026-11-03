import { auth } from './firebase';

async function getAuthHeaders(): Promise<HeadersInit> {
  const currentUser = auth.currentUser;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers['Authorization'] = `Bearer ${token}`;
    } catch (err) {
      console.warn('Could not retrieve Firebase ID token:', err);
    }
  }

  return headers;
}

export interface MetaStatusResponse {
  connected: boolean;
  connectedAt?: number;
  lastSyncAt?: number | null;
  selectedAccountId?: string;
  selectedAccount?: {
    id: string;
    account_id: string;
    name: string;
    currency: string;
    timezone_name: string;
    account_status: number;
    balance?: string;
    spend_cap?: string;
    amount_spent?: string;
    is_prepay_account?: boolean;
    funding_source_details?: {
      id?: string;
      display_string?: string;
      type?: number;
    };
  } | null;
  currency: string;
  walletBalance?: number;
  balanceInfo?: {
    availableBalance: number;
    isPrepay: boolean;
    currency: string;
    displayString?: string;
    spendCap?: number;
    amountSpent?: number;
    balanceType: 'prepaid' | 'credit_line' | 'standard';
    statusText: string;
  };
  status: 'connected' | 'disconnected' | 'expired' | 'error';
  lastError?: string | null;
  adAccounts: Array<{
    id: string;
    account_id: string;
    name: string;
    currency: string;
    timezone_name: string;
    account_status: number;
    balance?: string;
    spend_cap?: string;
    amount_spent?: string;
    is_prepay_account?: boolean;
    funding_source_details?: {
      id?: string;
      display_string?: string;
      type?: number;
    };
  }>;
  autoSyncEnabled?: boolean;
}

export interface MetaDataResponse {
  connected: boolean;
  currency: string;
  walletBalance?: number;
  balanceInfo?: {
    availableBalance: number;
    isPrepay: boolean;
    currency: string;
    displayString?: string;
    spendCap?: number;
    amountSpent?: number;
    balanceType: 'prepaid' | 'credit_line' | 'standard';
    statusText: string;
  };
  selectedAccountId?: string | null;
  selectedAccount?: any;
  lastSyncedAt?: number | null;
  overview: {
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    ctr: number;
    cpc: number;
    cpm: number;
    results: number;
    cost_per_result: number;
    chatsStarted?: number;
    cost_per_chat?: number;
  };
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    effective_status: string;
    objective: string;
    daily_budget?: string;
    lifetime_budget?: string;
    start_time?: string;
    stop_time?: string;
    insights?: {
      spend: number;
      impressions: number;
      reach: number;
      clicks: number;
      ctr: number;
      cpc: number;
      cpm: number;
      results: number;
      cost_per_result: number;
      chatsStarted?: number;
      cost_per_chat?: number;
    };
  }>;
  dailyTrends: Array<{
    date: string;
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    ctr: number;
    cpc: number;
    results: number;
    chatsStarted?: number;
    cost_per_chat?: number;
  }>;
}

export async function fetchMetaStatus(): Promise<MetaStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/accounts', { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`Failed to fetch Meta status (${res.status})`);
  }
  return res.json();
}

export async function selectMetaAdAccount(accountId: string): Promise<any> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/accounts', {
    method: 'POST',
    headers,
    body: JSON.stringify({ accountId }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to select ad account (${res.status})`);
  }
  return res.json();
}

export async function disconnectMetaIntegration(): Promise<any> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/accounts', {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Failed to disconnect Meta account (${res.status})`);
  }
  return res.json();
}

export async function getMetaOAuthUrl(): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/auth-url', { method: 'GET', headers });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to generate Meta auth URL (${res.status})`);
  }
  const data = await res.json();
  return data.url;
}

export async function triggerMetaSync(): Promise<any> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/sync', { method: 'POST', headers });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to sync Meta data (${res.status})`);
  }
  return res.json();
}

export async function fetchMetaData(datePreset: string = 'maximum'): Promise<MetaDataResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/meta/data?date_preset=${encodeURIComponent(datePreset)}`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Failed to load Meta advertising data (${res.status})`);
  }
  return res.json();
}

export interface MetaConfigResponse {
  configured: boolean;
  appId: string;
  hasSecret: boolean;
  configId: string;
}

export async function fetchMetaConfig(): Promise<MetaConfigResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/config', { method: 'GET', headers });
  if (!res.ok) {
    throw new Error('Failed to fetch Meta configuration');
  }
  return res.json();
}

export async function saveMetaConfig(config: { 
  appId?: string; 
  appSecret?: string; 
  configId?: string;
  accessToken?: string;
  accountId?: string;
}): Promise<any> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/config', {
    method: 'POST',
    headers,
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to save Meta configuration');
  }
  return res.json();
}

export interface MetaDiaryDayMetrics {
  date: string;
  isToday?: boolean;
  hasActiveAds: boolean;
  activeAdsCount: number;
  totalSpendTillNow: number;
  chatsStarted: number;
  impressions: number;
  clicks: number;
  ctr: number;
  costPerChat: number;
  activeCampaigns: Array<{
    id: string;
    name: string;
    status: string;
    objective: string;
    dailyBudget?: string;
    spendToday: number;
    chatsStartedToday: number;
    costPerChatToday: number;
    clicksToday: number;
    impressionsToday: number;
  }>;
}

export interface MetaDiaryResponse {
  connected: boolean;
  currency: string;
  accountName?: string;
  accountId?: string;
  lastSyncedAt?: number | null;
  walletBalance?: number;
  selectedDate?: MetaDiaryDayMetrics;
  today: MetaDiaryDayMetrics;
  dailyLogs: Array<{
    date: string;
    hasActiveAds: boolean;
    spend: number;
    chatsStarted: number;
    costPerChat: number;
    clicks: number;
    impressions: number;
  }>;
}

export async function fetchMetaDiary(date?: string): Promise<MetaDiaryResponse> {
  const headers = await getAuthHeaders();
  const url = date ? `/api/meta/diary?date=${encodeURIComponent(date)}` : '/api/meta/diary';
  const res = await fetch(url, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Failed to load Daily Diary data (${res.status})`);
  }
  return res.json();
}

export interface MetaPaymentItem {
  id: string;
  transactionId?: string;
  trackingId?: string;
  timestamp: number;
  date: string;
  amount: number;
  formattedAmount: string;
  currency: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
  paymentMethod: string;
  billingReason: string;
  chargeType: string;
  downloadUrl?: string | null;
  isCurrentMonth?: boolean;
}

export interface MetaPaymentsResponse {
  connected: boolean;
  accountId?: string;
  accountName?: string;
  currency: string;
  walletBalance?: number;
  summary: {
    totalPaid: number;
    presentMonthFundsAdded?: number;
    presentMonthDepositCount?: number;
    presentMonthSpend?: number;
    presentMonthName?: string;
    totalTransactions: number;
    successfulCount: number;
    lastPaymentDate: string | null;
    lastPaymentAmount: number | null;
    activePaymentMethod: string;
    isPrepayAccount?: boolean;
    lifetimeAmountSpent?: number;
    spendCap?: number | null;
  };
  payments: MetaPaymentItem[];
  rawMetaError?: any;
}

export async function fetchMetaPayments(): Promise<MetaPaymentsResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/payments', {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Failed to load payment history (${res.status})`);
  }
  return res.json();
}

export interface SharedPortalItem {
  token: string;
  accountId: string;
  accountName: string;
  currency: string;
  createdAt: number;
  updatedAt: number;
  isActive: boolean;
  shareUrl: string;
  customClientTitle?: string;
}

export interface ClientPortalViewData {
  success: boolean;
  portal: {
    token: string;
    accountName: string;
    accountId: string;
    currency: string;
    createdAt: number;
    updatedAt: number;
  };
  account: {
    name: string;
    accountId: string;
    currency: string;
    timezone: string;
    status: string;
    walletBalance: number;
    lifetimeSpend: number;
    spendCap: number | null;
    isPrepay: boolean;
  };
  overview: {
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    ctr: number;
    cpc: number;
    cpm: number;
    results: number;
    cost_per_result: number;
    chatsStarted?: number;
    date_start?: string;
    date_stop?: string;
  };
  dailyTrends: Array<{
    date: string;
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    ctr: number;
    cpc: number;
    results: number;
    chatsStarted?: number;
  }>;
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    effective_status: string;
    objective: string;
    daily_budget?: string;
    lifetime_budget?: string;
    start_time?: string;
    stop_time?: string;
    insights?: {
      spend: number;
      impressions: number;
      reach: number;
      clicks: number;
      ctr: number;
      cpc: number;
      cpm: number;
      results: number;
      cost_per_result: number;
      chatsStarted?: number;
    };
  }>;
  datePreset: string;
  lastSyncedAt: number;
}

export async function fetchSharedPortals(): Promise<SharedPortalItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/portal/share', {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch shared portals (${res.status})`);
  }
  const data = await res.json();
  return data.portals || [];
}

export async function createOrGetSharedPortal(
  accountId: string,
  accountName: string,
  currency: string = 'INR'
): Promise<{ portal: SharedPortalItem; shareUrl: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/portal/share', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'get_or_create',
      accountId,
      accountName,
      currency,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Failed to create share portal (${res.status})`);
  }
  return res.json();
}

export async function toggleSharedPortalActive(
  token: string,
  isActive: boolean
): Promise<{ portal: SharedPortalItem; shareUrl: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/portal/share', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'toggle',
      token,
      isActive,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Failed to toggle share portal (${res.status})`);
  }
  return res.json();
}

export async function regenerateSharedPortalToken(
  accountId: string,
  accountName: string,
  currency: string = 'INR'
): Promise<{ portal: SharedPortalItem; shareUrl: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/meta/portal/share', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'regenerate',
      accountId,
      accountName,
      currency,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Failed to regenerate portal link (${res.status})`);
  }
  return res.json();
}

export async function fetchClientPortalData(token: string, datePreset: string = 'last_30d'): Promise<ClientPortalViewData> {
  const res = await fetch(`/api/meta/portal/view?token=${encodeURIComponent(token)}&date_preset=${encodeURIComponent(datePreset)}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Failed to load client statistics (${res.status})`);
  }
  return res.json();
}

