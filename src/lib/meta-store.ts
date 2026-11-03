/**
 * Meta Integration Server-Side Store
 * Safe, robust persistence for tokens, account settings, and campaign cache.
 * Uses Firestore REST API with zero-dependency fallback so it never crashes on Edge or Cloudflare runtime.
 */

import { MetaIntegrationConfig, MetaCampaign, MetaInsightData, MetaDailyTrend } from './meta';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const PROJECT_ID = 'flyggo-internel-portal-3882a';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

// Local file cache path (used during local development)
const CACHE_DIR = path.join(process.cwd(), '.open-next', 'cache');
const LOCAL_STORE_FILE = path.join(process.cwd(), '.meta-store.json');

export interface SharedClientPortal {
  token: string;
  accountId: string;
  accountName: string;
  currency: string;
  createdAt: number;
  updatedAt: number;
  isActive: boolean;
  customClientTitle?: string;
  notes?: string;
}

export interface StoredMetaState extends MetaIntegrationConfig {
  appId?: string;
  appSecret?: string;
  configId?: string;
  accessToken?: string;
  tokenExpiresAt?: number;
  cachedCampaigns?: MetaCampaign[];
  cachedOverview?: MetaInsightData;
  cachedDailyTrends?: MetaDailyTrend[];
  sharedPortals?: Record<string, SharedClientPortal>;
}

let inMemoryStore: StoredMetaState = {
  connected: false,
  status: 'disconnected',
  adAccounts: [],
  autoSyncEnabled: true,
  autoSyncIntervalMinutes: 60,
  sharedPortals: {},
  appId: '1120766250324027',
  appSecret: '6eb4cf70c18d7793c7961d4e395222e4',
};

// 1. Try loading environment variables
if (process.env.META_ACCESS_TOKEN) {
  inMemoryStore.accessToken = process.env.META_ACCESS_TOKEN.trim();
  inMemoryStore.connected = true;
  inMemoryStore.status = 'connected';
  if (process.env.META_AD_ACCOUNT_ID) {
    inMemoryStore.selectedAccountId = process.env.META_AD_ACCOUNT_ID.trim();
  }
}

// 2. Try loading local file store if present
try {
  if (typeof fs !== 'undefined' && typeof fs.existsSync === 'function' && fs.existsSync(LOCAL_STORE_FILE)) {
    const raw = fs.readFileSync(LOCAL_STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed) {
      inMemoryStore = { 
        ...inMemoryStore, 
        ...parsed,
        // Retain connection if saved token exists
        connected: Boolean(parsed.connected && parsed.accessToken) || Boolean(process.env.META_ACCESS_TOKEN),
        status: (parsed.connected && parsed.accessToken) || process.env.META_ACCESS_TOKEN ? 'connected' : inMemoryStore.status
      };
    }
  }
} catch {
  // Ignore fallback
}

function persistLocalFile(state: StoredMetaState) {
  try {
    if (typeof fs !== 'undefined' && typeof fs.writeFileSync === 'function') {
      fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    }
  } catch {
    // Ignore in read-only environments
  }
}

/**
 * Encodes a JavaScript object into Firestore Document format
 */
function toFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined || val === null) {
      fields[key] = { nullValue: null };
    } else if (typeof val === 'string') {
      fields[key] = { stringValue: val };
    } else if (typeof val === 'number') {
      if (Number.isInteger(val)) {
        fields[key] = { integerValue: val.toString() };
      } else {
        fields[key] = { doubleValue: val };
      }
    } else if (typeof val === 'boolean') {
      fields[key] = { booleanValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map(item => {
            if (typeof item === 'object') return { mapValue: { fields: toFirestoreFields(item) } };
            return toFirestoreFields({ item }).item;
          }),
        },
      };
    } else if (typeof val === 'object') {
      fields[key] = { mapValue: { fields: toFirestoreFields(val) } };
    }
  }
  return fields;
}

/**
 * Decodes Firestore Document format back to a JavaScript object
 */
function fromFirestoreFields(fields: Record<string, any>): Record<string, any> {
  const obj: Record<string, any> = {};
  for (const [key, val] of Object.entries(fields)) {
    if ('stringValue' in val) obj[key] = val.stringValue;
    else if ('integerValue' in val) obj[key] = parseInt(val.integerValue, 10);
    else if ('doubleValue' in val) obj[key] = val.doubleValue;
    else if ('booleanValue' in val) obj[key] = val.booleanValue;
    else if ('nullValue' in val) obj[key] = null;
    else if ('mapValue' in val && val.mapValue.fields) {
      obj[key] = fromFirestoreFields(val.mapValue.fields);
    } else if ('arrayValue' in val) {
      obj[key] = (val.arrayValue.values || []).map((item: any) => {
        if ('mapValue' in item && item.mapValue.fields) return fromFirestoreFields(item.mapValue.fields);
        const sub = fromFirestoreFields({ val: item });
        return sub.val;
      });
    }
  }
  return obj;
}

/**
 * Loads the current Meta integration state
 */
export async function getStoredMetaState(): Promise<StoredMetaState> {
  // 1. Check if token or account ID is provided in process.env
  const envToken = process.env.META_ACCESS_TOKEN;
  const envAccountId = process.env.META_AD_ACCOUNT_ID;

  if (envToken && (!inMemoryStore.connected || !inMemoryStore.accessToken)) {
    inMemoryStore.connected = true;
    inMemoryStore.status = 'connected';
    inMemoryStore.accessToken = envToken.trim();
    if (envAccountId && !inMemoryStore.selectedAccountId) {
      inMemoryStore.selectedAccountId = envAccountId.trim();
    }
  }

  // 2. Try loading from local file if present and not connected
  if (!inMemoryStore.connected || !inMemoryStore.accessToken) {
    try {
      if (typeof fs !== 'undefined' && typeof fs.existsSync === 'function' && fs.existsSync(LOCAL_STORE_FILE)) {
        const raw = fs.readFileSync(LOCAL_STORE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.accessToken) {
          inMemoryStore = {
            ...inMemoryStore,
            ...parsed,
            connected: true,
            status: 'connected',
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  // 3. Try Firestore remote document
  try {
    const res = await fetch(`${FIRESTORE_BASE}/meta_integration/current`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.fields) {
        const decoded = fromFirestoreFields(data.fields) as StoredMetaState;
        if (decoded && (decoded.accessToken || decoded.connected)) {
          inMemoryStore = { ...inMemoryStore, ...decoded };
          persistLocalFile(inMemoryStore);
        }
      }
    }
  } catch (err) {
    // Fall back to memory/local file store
  }

  // 4. Auto-fetch ad accounts if connected with token but accounts list is empty
  if (inMemoryStore.connected && inMemoryStore.accessToken && (!inMemoryStore.adAccounts || inMemoryStore.adAccounts.length === 0)) {
    try {
      const { fetchAccessibleAdAccounts } = await import('./meta');
      const accounts = await fetchAccessibleAdAccounts(inMemoryStore.accessToken);
      if (accounts && accounts.length > 0) {
        inMemoryStore.adAccounts = accounts;
        if (!inMemoryStore.selectedAccountId) {
          const selected = accounts.find(a => a.account_status === 1) || accounts[0];
          inMemoryStore.selectedAccountId = selected.id;
          inMemoryStore.accountName = selected.name;
          inMemoryStore.currency = selected.currency || 'INR';
        }
        persistLocalFile(inMemoryStore);
      }
    } catch (e: any) {
      console.warn('Auto-loading Meta ad accounts:', e.message);
    }
  }

  return inMemoryStore;
}

/**
 * Saves/updates the Meta integration state
 */
export async function saveStoredMetaState(updates: Partial<StoredMetaState>): Promise<StoredMetaState> {
  inMemoryStore = {
    ...inMemoryStore,
    ...updates,
  };
  persistLocalFile(inMemoryStore);

  // If token or accountId is being updated, sync to .env.local for automatic permanent persistence
  if (updates.accessToken || updates.selectedAccountId) {
    try {
      const { updateEnvLocal } = await import('./meta-server');
      updateEnvLocal(undefined, undefined, undefined, updates.accessToken, updates.selectedAccountId);
    } catch {
      // Ignore
    }
  }

  try {
    const fields = toFirestoreFields(inMemoryStore);
    await fetch(`${FIRESTORE_BASE}/meta_integration/current`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
  } catch (err) {
    // Continue even if Firestore remote fails
  }

  return inMemoryStore;
}

/**
 * Clears/disconnects Meta integration
 */
export async function clearStoredMetaState(): Promise<void> {
  inMemoryStore = {
    connected: false,
    status: 'disconnected',
    adAccounts: [],
    selectedAccountId: undefined,
    accessToken: undefined,
    tokenExpiresAt: undefined,
    lastSyncAt: null,
    lastError: null,
    cachedCampaigns: [],
    cachedOverview: undefined,
    cachedDailyTrends: [],
    appId: '1120766250324027',
    appSecret: '6eb4cf70c18d7793c7961d4e395222e4',
  };
  persistLocalFile(inMemoryStore);

  try {
    const { updateEnvLocal } = await import('./meta-server');
    updateEnvLocal(undefined, undefined, undefined, '', '');
  } catch {
    // Ignore
  }

  try {
    const fields = toFirestoreFields(inMemoryStore);
    await fetch(`${FIRESTORE_BASE}/meta_integration/current`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
  } catch {
    // Ignore
  }
}

/**
 * Retrieves all shared client portals
 */
export async function getSharedPortals(): Promise<Record<string, SharedClientPortal>> {
  const state = await getStoredMetaState();
  return state.sharedPortals || {};
}

/**
 * Retrieves a shared client portal by token
 */
export async function getSharedPortalByToken(token: string): Promise<SharedClientPortal | null> {
  const state = await getStoredMetaState();
  const portals = state.sharedPortals || {};
  return portals[token] || null;
}

/**
 * Retrieves a shared client portal by ad account ID
 */
export async function getSharedPortalByAccountId(accountId: string): Promise<SharedClientPortal | null> {
  const state = await getStoredMetaState();
  const portals = state.sharedPortals || {};
  const cleanId = accountId.replace(/^act_/, '');
  for (const portal of Object.values(portals)) {
    if (portal.accountId.replace(/^act_/, '') === cleanId) {
      return portal;
    }
  }
  return null;
}

/**
 * Creates or gets an existing shared client portal for an ad account
 */
export async function getOrCreateSharedPortal(
  accountId: string,
  accountName: string,
  currency: string = 'INR'
): Promise<SharedClientPortal> {
  const state = await getStoredMetaState();
  const portals = { ...(state.sharedPortals || {}) };
  const cleanId = accountId.replace(/^act_/, '');

  // Check if one already exists for this account
  for (const portal of Object.values(portals)) {
    if (portal.accountId.replace(/^act_/, '') === cleanId) {
      portal.accountName = accountName || portal.accountName;
      portal.currency = currency || portal.currency;
      portal.updatedAt = Date.now();
      await saveStoredMetaState({ sharedPortals: portals });
      return portal;
    }
  }

  // Generate a secure, unique, client-friendly token
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  const token = `share_${cleanId}_${randomSuffix}`;

  const newPortal: SharedClientPortal = {
    token,
    accountId: accountId.startsWith('act_') ? accountId : `act_${accountId}`,
    accountName: accountName || `Account ${cleanId}`,
    currency: currency || 'INR',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    isActive: true,
  };

  portals[token] = newPortal;
  await saveStoredMetaState({ sharedPortals: portals });
  return newPortal;
}

/**
 * Toggles a shared client portal active/inactive
 */
export async function toggleSharedPortal(token: string, isActive: boolean): Promise<SharedClientPortal | null> {
  const state = await getStoredMetaState();
  const portals = { ...(state.sharedPortals || {}) };
  if (!portals[token]) return null;

  portals[token] = {
    ...portals[token],
    isActive,
    updatedAt: Date.now(),
  };

  await saveStoredMetaState({ sharedPortals: portals });
  return portals[token];
}

/**
 * Regenerates the share token for an account (revoking any existing links)
 */
export async function regenerateSharedPortal(
  accountId: string,
  accountName: string,
  currency: string = 'INR'
): Promise<SharedClientPortal> {
  const state = await getStoredMetaState();
  const portals = { ...(state.sharedPortals || {}) };
  const cleanId = accountId.replace(/^act_/, '');

  // Delete all existing tokens for this account
  for (const key of Object.keys(portals)) {
    if (portals[key].accountId.replace(/^act_/, '') === cleanId) {
      delete portals[key];
    }
  }

  // Generate a fresh new token
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  const token = `share_${cleanId}_${randomSuffix}`;

  const newPortal: SharedClientPortal = {
    token,
    accountId: accountId.startsWith('act_') ? accountId : `act_${accountId}`,
    accountName: accountName || `Account ${cleanId}`,
    currency: currency || 'INR',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    isActive: true,
  };

  portals[token] = newPortal;
  await saveStoredMetaState({ sharedPortals: portals });
  return newPortal;
}

/**
 * Revokes / deletes a shared client portal completely
 */
export async function revokeSharedPortal(token: string): Promise<boolean> {
  const state = await getStoredMetaState();
  const portals = { ...(state.sharedPortals || {}) };
  if (!portals[token]) return false;

  delete portals[token];
  await saveStoredMetaState({ sharedPortals: portals });
  return true;
}
