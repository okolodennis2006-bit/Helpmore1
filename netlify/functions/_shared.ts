import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { connectLambda, getStore } from '@netlify/blobs';
import {
  createEmptyStore,
  normalizeStoreSnapshot,
  type StoreSnapshot,
} from '../../server/storeCore.ts';

export interface NetlifyEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
  body: string | null;
  isBase64Encoded?: boolean;
  blobs?: string;
}

export interface NetlifyResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

export function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

export function getAdminPasscode(): string {
  return cleanEnv(process.env.ADMIN_PASSCODE);
}

export function isAdminAuthRequired(): boolean {
  return getAdminPasscode().length > 0;
}

export function verifyAdminPasscode(provided: string): boolean {
  const expected = getAdminPasscode();
  if (!expected) return true;
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): NetlifyResponse {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export function getHeader(
  headers: Record<string, string | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

export function parseJsonBody(event: NetlifyEvent): Record<string, unknown> | null {
  if (!event.body) return null;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const LOCAL_FALLBACK_FILE = '/tmp/helpmore-store.json';
const BLOB_STORE_NAME = 'helpmore-global';
const BLOB_STATE_KEY = 'state-v1';

function hasNetlifyBlobsContext(event?: NetlifyEvent): boolean {
  if (event?.blobs) return true;
  if (cleanEnv(process.env.NETLIFY_BLOBS_CONTEXT).length > 0) return true;
  if (typeof (globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext !== 'undefined') {
    return true;
  }
  return false;
}

function readLocalFallback(): StoreSnapshot {
  try {
    if (!fs.existsSync(LOCAL_FALLBACK_FILE)) return createEmptyStore();
    const raw = JSON.parse(fs.readFileSync(LOCAL_FALLBACK_FILE, 'utf8')) as unknown;
    return normalizeStoreSnapshot(raw);
  } catch {
    return createEmptyStore();
  }
}

function writeLocalFallback(snapshot: StoreSnapshot): void {
  fs.mkdirSync(path.dirname(LOCAL_FALLBACK_FILE), { recursive: true });
  const tmpFile = `${LOCAL_FALLBACK_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(snapshot), 'utf8');
  fs.renameSync(tmpFile, LOCAL_FALLBACK_FILE);
}

export async function readStore(event?: NetlifyEvent): Promise<StoreSnapshot> {
  if (event?.blobs) {
    connectLambda(event as unknown as Parameters<typeof connectLambda>[0]);
  }
  if (!hasNetlifyBlobsContext(event)) {
    return readLocalFallback();
  }
  const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
  const raw = (await store.get(BLOB_STATE_KEY, { type: 'json' })) as unknown;
  return normalizeStoreSnapshot(raw);
}

export async function mutateStore<T>(
  event: NetlifyEvent,
  mutator: (snapshot: StoreSnapshot) => T | Promise<T>
): Promise<T> {
  if (event.blobs) {
    connectLambda(event as unknown as Parameters<typeof connectLambda>[0]);
  }
  if (!hasNetlifyBlobsContext(event)) {
    const snapshot = readLocalFallback();
    const result = await mutator(snapshot);
    writeLocalFallback(snapshot);
    return result;
  }

  const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });

  for (let attempt = 0; attempt < 10; attempt++) {
    const existing = await store.getWithMetadata(BLOB_STATE_KEY, {
      type: 'json',
      consistency: 'strong',
    });

    const snapshot = normalizeStoreSnapshot(existing?.data);
    const result = await mutator(snapshot);

    const writeRes = existing?.etag
      ? await store.setJSON(BLOB_STATE_KEY, snapshot, { onlyIfMatch: existing.etag })
      : await store.setJSON(BLOB_STATE_KEY, snapshot, { onlyIfNew: true });

    if (writeRes.modified) {
      return result;
    }

    await new Promise((resolve) => setTimeout(resolve, 25 + attempt * 20));
  }

  throw new Error('Could not persist registration due to concurrent updates. Please retry.');
}
