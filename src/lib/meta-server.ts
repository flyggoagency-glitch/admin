/**
 * Meta Marketing API Server-Only Helpers
 * Handles file-based credential storage, environment variable updates, and secrets.
 * Must ONLY be imported by Server Components or API Routes.
 */

import fs from 'fs';
import path from 'path';

const CREDENTIALS_FILE = path.join(process.cwd(), '.meta-credentials.json');

export function readLocalCredentials(): { appId?: string; appSecret?: string; configId?: string } {
  try {
    if (fs.existsSync(CREDENTIALS_FILE)) {
      const content = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch {
    // Ignore error
  }
  return {};
}

export function getMetaAppId(): string {
  if (process.env.META_APP_ID) return process.env.META_APP_ID;
  if (process.env.NEXT_PUBLIC_META_APP_ID) return process.env.NEXT_PUBLIC_META_APP_ID;
  const local = readLocalCredentials();
  return local.appId || '1120766250324027';
}

export function getMetaAppSecret(): string {
  if (process.env.META_APP_SECRET) return process.env.META_APP_SECRET;
  const local = readLocalCredentials();
  return local.appSecret || '6eb4cf70c18d7793c7961d4e395222e4';
}

export function getMetaConfigId(): string {
  if (process.env.META_CONFIG_ID) return process.env.META_CONFIG_ID;
  const local = readLocalCredentials();
  return local.configId || '';
}

export function getMetaGraphApiVersion(): string {
  return process.env.META_GRAPH_API_VERSION || 'v21.0';
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
}

export function saveMetaCredentials(appId: string, appSecret?: string, configId?: string) {
  try {
    const current = readLocalCredentials();
    const updated = {
      appId: appId.trim(),
      appSecret: appSecret !== undefined ? appSecret.trim() : (current.appSecret || ''),
      configId: configId !== undefined ? configId.trim() : (current.configId || ''),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  } catch {
    // Ignore in read-only / unenv / edge environments
  }
}

export function updateEnvLocal(
  appId?: string, 
  appSecret?: string, 
  configId?: string,
  accessToken?: string,
  accountId?: string
) {
  try {
    const envPath = path.join(process.cwd(), '.env.local');
    let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';

    const replaceOrAppend = (text: string, key: string, val: string) => {
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(text)) {
        return text.replace(regex, `${key}=${val}`);
      }
      return text + `\n${key}=${val}`;
    };

    if (appId) content = replaceOrAppend(content, 'META_APP_ID', appId.trim());
    if (appSecret) content = replaceOrAppend(content, 'META_APP_SECRET', appSecret.trim());
    if (configId !== undefined) content = replaceOrAppend(content, 'META_CONFIG_ID', configId.trim());
    if (accessToken) content = replaceOrAppend(content, 'META_ACCESS_TOKEN', accessToken.trim());
    if (accountId) content = replaceOrAppend(content, 'META_AD_ACCOUNT_ID', accountId.trim());

    fs.writeFileSync(envPath, content.trim() + '\n', 'utf-8');

    // Update in-memory process.env immediately
    if (appId) process.env.META_APP_ID = appId.trim();
    if (appSecret) process.env.META_APP_SECRET = appSecret.trim();
    if (configId !== undefined) process.env.META_CONFIG_ID = configId.trim();
    if (accessToken) process.env.META_ACCESS_TOKEN = accessToken.trim();
    if (accountId) process.env.META_AD_ACCOUNT_ID = accountId.trim();
  } catch {
    // Ignore in read-only filesystems
  }
}
