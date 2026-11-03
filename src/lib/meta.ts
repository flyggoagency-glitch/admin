/**
 * Meta Marketing API Client & Server Safe Utilities
 * Securely handles OAuth URLs, tokens, types, ad accounts, campaigns, and insights.
 * Safe to import from both Client Components and Server Routes.
 */

export const DEFAULT_META_APP_ID = '1120766250324027';
export const DEFAULT_META_APP_SECRET = '6eb4cf70c18d7793c7961d4e395222e4';
export const DEFAULT_META_GRAPH_VERSION = 'v21.0';
export const DEFAULT_META_SCOPES = 'ads_read,read_insights';

export function getMetaAppId(): string {
  return process.env.META_APP_ID || process.env.NEXT_PUBLIC_META_APP_ID || DEFAULT_META_APP_ID;
}

export function getMetaAppSecret(): string {
  return process.env.META_APP_SECRET || DEFAULT_META_APP_SECRET;
}

export function getMetaConfigId(): string {
  return process.env.META_CONFIG_ID || '';
}

export function getMetaGraphApiVersion(): string {
  return process.env.META_GRAPH_API_VERSION || DEFAULT_META_GRAPH_VERSION;
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
}

export const META_GRAPH_API_VERSION = process.env.META_GRAPH_API_VERSION || DEFAULT_META_GRAPH_VERSION;
export const META_APP_ID = process.env.META_APP_ID || process.env.NEXT_PUBLIC_META_APP_ID || DEFAULT_META_APP_ID;
export const META_APP_SECRET = process.env.META_APP_SECRET || DEFAULT_META_APP_SECRET;
export const META_CONFIG_ID = process.env.META_CONFIG_ID || '';
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';

export interface MetaAdAccount {
  id: string; // e.g. "act_123456789"
  account_id: string; // e.g. "123456789"
  name: string;
  account_status: number; // 1 = ACTIVE, 2 = DISABLED, 3 = UNSETTLED, 7 = PENDING_RISK_REVIEW, etc.
  currency: string; // e.g. "INR", "USD"
  timezone_name: string;
  balance?: string;
  spend_cap?: string;
  amount_spent?: string;
  is_prepay_account?: boolean;
  funding_source_details?: {
    id?: string;
    display_string?: string;
    type?: number;
  };
}

export interface MetaCampaign {
  id: string;
  name: string;
  status: 'ACTIVE' | 'PAUSED' | 'DELETED' | 'ARCHIVED' | string;
  effective_status: string; // e.g. "ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "IN_PROCESS", "WITH_ISSUES"
  objective: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  stop_time?: string;
  created_time?: string;
  updated_time?: string;
  insights?: MetaInsightData;
}

export interface MetaInsightData {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number; // percentage
  cpc: number; // cost per click
  cpm: number; // cost per 1,000 impressions
  results: number; // leads, purchases, or conversions
  cost_per_result: number;
  chatsStarted?: number; // messaging conversations started (WhatsApp, Messenger, Instagram)
  cost_per_chat?: number; // spend / chatsStarted or cost per messaging conversation
  date_start?: string;
  date_stop?: string;
}

export interface MetaDailyTrend {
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
}

export interface MetaIntegrationConfig {
  connected: boolean;
  connectedAt?: number;
  lastSyncAt?: number | null;
  selectedAccountId?: string;
  accountName?: string;
  currency?: string;
  status: 'connected' | 'disconnected' | 'expired' | 'error';
  lastError?: string | null;
  adAccounts: MetaAdAccount[];
  autoSyncEnabled?: boolean;
  autoSyncIntervalMinutes?: number;
}

/**
 * Builds the official Meta OAuth Authorization URL
 */
export function buildMetaOAuthUrl(
  redirectUri: string, 
  state: string, 
  customAppId?: string, 
  customConfigId?: string
): string {
  const appId = customAppId || getMetaAppId();
  const configId = customConfigId || getMetaConfigId();
  const apiVersion = getMetaGraphApiVersion();
  const baseUrl = `https://www.facebook.com/${apiVersion}/dialog/oauth`;
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state: state,
    response_type: 'code',
  });

  // If using Facebook Login for Business with Configuration ID
  if (configId) {
    params.set('config_id', configId);
  } else {
    // Official Marketing API permissions
    const scopes = process.env.META_SCOPES || DEFAULT_META_SCOPES;
    params.set('scope', scopes);
  }

  return `${baseUrl}?${params.toString()}`;
}

/**
 * Exchanges OAuth authorization code for a 60-day long-lived access token
 */
export async function exchangeCodeForLongLivedToken(
  code: string,
  redirectUri: string,
  customAppId?: string,
  customAppSecret?: string
): Promise<{ accessToken: string; expiresIn: number }> {
  const appId = customAppId || getMetaAppId();
  const appSecret = customAppSecret || getMetaAppSecret();
  const apiVersion = getMetaGraphApiVersion();

  if (!appId || !appSecret) {
    throw new Error('Meta App ID and App Secret must be configured in environment variables or Settings.');
  }

  // 1. Get short-lived token
  const tokenUrl = `https://graph.facebook.com/${apiVersion}/oauth/access_token?` + new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code: code,
  }).toString();

  const tokenRes = await fetch(tokenUrl);
  const tokenData = await tokenRes.json();

  if (!tokenRes.ok || tokenData.error) {
    const errorMsg = tokenData.error?.message || 'Failed to exchange authorization code';
    throw new Error(`Meta Token Error: ${errorMsg}`);
  }

  const shortLivedToken = tokenData.access_token;

  // 2. Upgrade to 60-day long-lived token
  const longLivedUrl = `https://graph.facebook.com/${apiVersion}/oauth/access_token?` + new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken,
  }).toString();

  const longLivedRes = await fetch(longLivedUrl);
  const longLivedData = await longLivedRes.json();

  if (!longLivedRes.ok || longLivedData.error) {
    // If long-lived exchange fails, fall back to short-lived token gracefully
    return {
      accessToken: shortLivedToken,
      expiresIn: tokenData.expires_in || 5184000,
    };
  }

  return {
    accessToken: longLivedData.access_token,
    expiresIn: longLivedData.expires_in || 5184000, // 60 days in seconds
  };
}

/**
 * Fetches all ad accounts accessible by the authorized Meta user
 */
export async function fetchAccessibleAdAccounts(accessToken: string): Promise<MetaAdAccount[]> {
  const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me/adaccounts?` + new URLSearchParams({
    fields: 'id,account_id,name,account_status,currency,timezone_name,balance,spend_cap,amount_spent,is_prepay_account,funding_source_details',
    limit: '50',
    access_token: accessToken,
  }).toString();

  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok || data.error) {
    throw new Error(data.error?.message || 'Failed to fetch ad accounts from Meta Graph API');
  }

  return (data.data || []).map((acc: any) => ({
    id: acc.id,
    account_id: acc.account_id || acc.id.replace('act_', ''),
    name: acc.name || `Ad Account (${acc.account_id || acc.id})`,
    account_status: acc.account_status ?? 1,
    currency: acc.currency || 'INR',
    timezone_name: acc.timezone_name || 'Asia/Kolkata',
    balance: acc.balance,
    spend_cap: acc.spend_cap,
    amount_spent: acc.amount_spent,
    is_prepay_account: acc.is_prepay_account,
    funding_source_details: acc.funding_source_details,
  }));
}

/**
 * Fetches campaigns for the selected ad account
 */
export async function fetchAdAccountCampaigns(
  adAccountId: string,
  accessToken: string
): Promise<MetaCampaign[]> {
  const formattedId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
  const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedId}/campaigns?` + new URLSearchParams({
    fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,created_time,updated_time',
    limit: '100',
    access_token: accessToken,
  }).toString();

  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Failed to fetch campaigns for ${adAccountId}`);
  }

  return data.data || [];
}

/**
 * Parses Meta Insights response data into standard metrics
 */
export function parseInsightRow(row: any): MetaInsightData {
  if (!row) {
    return {
      spend: 0,
      impressions: 0,
      reach: 0,
      clicks: 0,
      ctr: 0,
      cpc: 0,
      cpm: 0,
      results: 0,
      cost_per_result: 0,
    };
  }

  const spend = parseFloat(row.spend || '0');
  const impressions = parseInt(row.impressions || '0', 10);
  const reach = parseInt(row.reach || '0', 10);
  const clicks = parseInt(row.clicks || '0', 10);
  const ctr = parseFloat(row.ctr || '0');
  const cpc = parseFloat(row.cpc || '0');
  const cpm = parseFloat(row.cpm || '0');

  // Compute messaging conversations / chats started (WhatsApp, Messenger, Instagram Direct)
  let chatsStarted = 0;
  if (Array.isArray(row.actions)) {
    // Specific messaging conversion action types per Meta Marketing API specs
    const messagingActions = [
      'onsite_conversion.messaging_conversation_started_7d',
      'onsite_conversion.total_messaging_connection',
      'messaging_conversation_started_7d',
      'onsite_conversion.messaging_first_reply',
      'onsite_conversion.messaging_user_depth_2_message_send',
      'contact_total',
      'contact'
    ];
    for (const actionType of messagingActions) {
      const match = row.actions.find((a: any) => a.action_type === actionType);
      if (match && parseInt(match.value, 10) > 0) {
        chatsStarted = parseInt(match.value, 10);
        break;
      }
    }
  }

  // Cost per chat calculation: Today's Spend / No. of Chats Started Today
  let cost_per_chat = 0;
  if (chatsStarted > 0 && spend > 0) {
    cost_per_chat = parseFloat((spend / chatsStarted).toFixed(2));
  } else if (Array.isArray(row.cost_per_action_type)) {
    const messagingCostActions = [
      'onsite_conversion.messaging_conversation_started_7d',
      'onsite_conversion.total_messaging_connection',
      'messaging_conversation_started_7d',
      'onsite_conversion.messaging_first_reply',
    ];
    for (const actionType of messagingCostActions) {
      const match = row.cost_per_action_type.find((a: any) => a.action_type === actionType);
      if (match && parseFloat(match.value) > 0) {
        cost_per_chat = parseFloat(parseFloat(match.value).toFixed(2));
        break;
      }
    }
  }

  // Compute key results from actions (leads, purchases, messages, link clicks)
  let results = 0;
  if (Array.isArray(row.actions)) {
    const primaryActions = ['lead', 'purchase', 'onsite_conversion.lead_grouped', 'contact', 'link_click'];
    for (const actionType of primaryActions) {
      const match = row.actions.find((a: any) => a.action_type === actionType);
      if (match && parseInt(match.value, 10) > 0) {
        results += parseInt(match.value, 10);
        break; // Count primary conversion
      }
    }
    // If no primary action found, take sum of top action
    if (results === 0 && row.actions.length > 0) {
      results = parseInt(row.actions[0].value || '0', 10);
    }
  }

  // If results is still 0 but chats were started, use chatsStarted as results
  if (results === 0 && chatsStarted > 0) {
    results = chatsStarted;
  }

  const cost_per_result = results > 0 ? parseFloat((spend / results).toFixed(2)) : 0;

  return {
    spend,
    impressions,
    reach,
    clicks,
    ctr,
    cpc,
    cpm,
    results,
    cost_per_result,
    chatsStarted,
    cost_per_chat,
    date_start: row.date_start,
    date_stop: row.date_stop,
  };
}

/**
 * Fetches overall Account Insights for a given date range or specific date (YYYY-MM-DD)
 */
export async function fetchAccountOverallInsights(
  adAccountId: string,
  accessToken: string,
  datePreset: string = 'maximum'
): Promise<MetaInsightData> {
  const formattedId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
  const params = new URLSearchParams({
    fields: 'spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type',
    access_token: accessToken,
  });

  if (/^\d{4}-\d{2}-\d{2}$/.test(datePreset)) {
    params.set('time_range', JSON.stringify({ since: datePreset, until: datePreset }));
  } else {
    params.set('date_preset', datePreset);
  }

  const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedId}/insights?${params.toString()}`;

  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Failed to fetch overall insights for ${adAccountId}`);
  }

  const firstRow = (data.data && data.data[0]) ? data.data[0] : null;
  return parseInsightRow(firstRow);
}

/**
 * Fetches campaign-level insights breakdown for a given date range or specific date (YYYY-MM-DD)
 */
export async function fetchCampaignsWithInsights(
  adAccountId: string,
  accessToken: string,
  datePreset: string = 'maximum'
): Promise<MetaCampaign[]> {
  const formattedId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;

  const insightParams = new URLSearchParams({
    level: 'campaign',
    fields: 'campaign_id,campaign_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type',
    limit: '100',
    access_token: accessToken,
  });

  if (/^\d{4}-\d{2}-\d{2}$/.test(datePreset)) {
    insightParams.set('time_range', JSON.stringify({ since: datePreset, until: datePreset }));
  } else {
    insightParams.set('date_preset', datePreset);
  }

  // Fetch campaigns and insights in parallel
  const [campaigns, insightsRes] = await Promise.all([
    fetchAdAccountCampaigns(adAccountId, accessToken),
    fetch(`https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedId}/insights?${insightParams.toString()}`).then(r => r.json()),
  ]);

  const insightsMap = new Map<string, MetaInsightData>();
  if (insightsRes.data && Array.isArray(insightsRes.data)) {
    for (const row of insightsRes.data) {
      if (row.campaign_id) {
        insightsMap.set(row.campaign_id, parseInsightRow(row));
      }
    }
  }

  return campaigns.map(camp => ({
    ...camp,
    insights: insightsMap.get(camp.id) || parseInsightRow(null),
  }));
}

/**
 * Fetches daily time-series performance data for charts
 */
export async function fetchDailyPerformanceTrends(
  adAccountId: string,
  accessToken: string,
  datePreset: string = 'last_30d'
): Promise<MetaDailyTrend[]> {
  const formattedId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
  const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${formattedId}/insights?` + new URLSearchParams({
    fields: 'spend,impressions,reach,clicks,ctr,cpc,actions',
    date_preset: datePreset,
    time_increment: '1',
    limit: '90',
    access_token: accessToken,
  }).toString();

  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok || data.error) {
    return [];
  }

  return (data.data || []).map((row: any) => {
    const parsed = parseInsightRow(row);
    return {
      date: row.date_start,
      spend: parsed.spend,
      impressions: parsed.impressions,
      reach: parsed.reach,
      clicks: parsed.clicks,
      ctr: parsed.ctr,
      cpc: parsed.cpc,
      results: parsed.results,
      chatsStarted: parsed.chatsStarted || 0,
    };
  });
}

/**
 * Formats currency values properly (e.g. ₹ for INR with en-IN numbering, or actual currency)
 */
export function formatCurrency(amount: number, currencyCode: string = 'INR'): string {
  const isINR = currencyCode?.toUpperCase() === 'INR';
  
  if (isINR) {
    return `₹${amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

/**
 * Formats large numbers compactly (e.g. 1.2K, 3.4M)
 */
export function formatCompactNumber(num: number): string {
  if (num >= 10000000) return `${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `${(num / 100000).toFixed(2)} L`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toLocaleString();
}

/**
 * Parses Meta Marketing API currency offset (cents/paise) to float (divided by 100)
 */
export function parseMetaAmount(amountRaw?: string | number | null): number {
  if (amountRaw === undefined || amountRaw === null || amountRaw === '') return 0;
  const num = typeof amountRaw === 'string' ? parseFloat(amountRaw) : amountRaw;
  if (isNaN(num)) return 0;
  return parseFloat((num / 100).toFixed(2));
}

export const parseWalletBalance = parseMetaAmount;

export interface MetaBalanceInfo {
  availableBalance: number;
  isPrepay: boolean;
  currency: string;
  displayString?: string;
  spendCap?: number;
  amountSpent?: number;
  balanceType: 'prepaid' | 'credit_line' | 'standard';
  statusText: string;
}

/**
 * Extracts comprehensive available balance details for both Prepaid and Postpaid/Credit accounts
 */
export function getAccountBalanceInfo(account?: any): MetaBalanceInfo {
  const currency = account?.currency || 'INR';
  const isPrepay = account?.is_prepay_account ?? true;
  let availableBalance = 0;
  let balanceType: 'prepaid' | 'credit_line' | 'standard' = isPrepay ? 'prepaid' : 'credit_line';
  let statusText = isPrepay ? 'Prepaid Wallet' : 'Credit Line';

  if (!account) {
    return {
      availableBalance: 0,
      isPrepay: true,
      currency,
      balanceType: 'prepaid',
      statusText: 'No account selected',
    };
  }

  // 1. Primary: Extract from official funding_source_details.display_string
  const displayString = account.funding_source_details?.display_string;
  if (displayString) {
    const match = displayString.match(/([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)/);
    if (match) {
      const cleaned = match[1].replace(/,/g, '');
      const parsed = parseFloat(cleaned);
      if (!isNaN(parsed)) {
        availableBalance = parsed;
        statusText = 'Prepaid Ad Funds';
      }
    }
  }

  // 2. Prepay balance field if provided by Meta (in cents/paise)
  if (availableBalance === 0 && account.balance !== undefined && account.balance !== null) {
    const rawBal = typeof account.balance === 'string' ? parseFloat(account.balance) : account.balance;
    if (!isNaN(rawBal) && rawBal !== 0) {
      availableBalance = parseFloat((Math.abs(rawBal) / 100).toFixed(2));
      statusText = 'Prepaid Balance';
    }
  }

  // 3. For prepay or credit accounts: spend_cap - amount_spent
  const spendCap = account.spend_cap ? parseFloat(account.spend_cap) / 100 : undefined;
  const amountSpent = account.amount_spent ? parseFloat(account.amount_spent) / 100 : undefined;

  if (availableBalance === 0 && spendCap !== undefined && amountSpent !== undefined) {
    const remaining = spendCap - amountSpent;
    if (remaining >= 0) {
      availableBalance = parseFloat(remaining.toFixed(2));
      balanceType = isPrepay ? 'prepaid' : 'credit_line';
      statusText = isPrepay ? 'Remaining Prepaid' : 'Credit Line Remaining';
    }
  }

  return {
    availableBalance,
    isPrepay,
    currency,
    displayString,
    spendCap,
    amountSpent,
    balanceType,
    statusText,
  };
}

/**
 * Extracts real available wallet/prepaid balance from Meta Ad Account
 * Accurately parses funding_source_details.display_string (e.g. "Available balance (₹5.43 INR)")
 * or spend_cap - amount_spent for prepay accounts.
 */
export function extractWalletBalance(account?: any): number {
  if (!account) return 0;
  return getAccountBalanceInfo(account).availableBalance;
}
