import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getStore } from '@netlify/blobs';
import {
  createEmptyStore,
  normalizeStoreSnapshot,
  type StoreSnapshot,
} from '../../server/storeCore.ts';

export function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function getRuntimeEnv(name: string): string | undefined {
  const netlifyEnv = (
    globalThis as { Netlify?: { env?: { get?: (key: string) => string | undefined } } }
  ).Netlify?.env;
  if (netlifyEnv && typeof netlifyEnv.get === 'function') {
    const val = netlifyEnv.get(name);
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return process.env[name];
}

export function getAdminPasscode(): string {
  return cleanEnv(getRuntimeEnv('ADMIN_PASSCODE'));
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
): Response {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export async function parseJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw = await req.text();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const LOCAL_FALLBACK_FILE = '/tmp/helpmore-store.json';
const BLOB_STORE_NAME = 'helpmore-global';
const BLOB_STATE_KEY = 'state-v1';

interface DecodedBlobsContext {
  siteID?: string;
  token?: string;
  edgeURL?: string;
  uncachedEdgeURL?: string;
  apiURL?: string;
}

function decodeBlobsContext(): DecodedBlobsContext | null {
  const globalCtx = (globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext;
  const raw =
    typeof globalCtx === 'string' && globalCtx.length > 0
      ? globalCtx
      : getRuntimeEnv('NETLIFY_BLOBS_CONTEXT');

  if (!raw || typeof raw !== 'string') {
    if (globalCtx && typeof globalCtx === 'object') {
      return globalCtx as DecodedBlobsContext;
    }
    return null;
  }

  try {
    const json = Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as DecodedBlobsContext) : null;
  } catch {
    return null;
  }
}

function hasNetlifyBlobsContext(): boolean {
  const ctx = decodeBlobsContext();
  if (ctx) return true;
  return Boolean(getRuntimeEnv('NETLIFY_BLOBS_CONTEXT'));
}

function supportsStrongConsistency(): boolean {
  const ctx = decodeBlobsContext();
  if (!ctx) return false;
  // Netlify Blobs only throws BlobsConsistencyError when edgeURL is set without uncachedEdgeURL.
  if (ctx.edgeURL && !ctx.uncachedEdgeURL) {
    return false;
  }
  return true;
}

function isConsistencyEnvError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === 'BlobsConsistencyError' ||
    err.message.includes('uncachedEdgeURL') ||
    err.message.includes('strong consistency')
  );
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

async function getBlobWithOptionalStrongConsistency() {
  const useStrong = supportsStrongConsistency();
  const store = getStore({
    name: BLOB_STORE_NAME,
    consistency: useStrong ? 'strong' : 'eventual',
  });

  try {
    return await store.getWithMetadata(BLOB_STATE_KEY, {
      type: 'json',
      consistency: useStrong ? 'strong' : 'eventual',
    });
  } catch (err) {
    if (useStrong && isConsistencyEnvError(err)) {
      const fallbackStore = getStore({ name: BLOB_STORE_NAME, consistency: 'eventual' });
      return await fallbackStore.getWithMetadata(BLOB_STATE_KEY, {
        type: 'json',
        consistency: 'eventual',
      });
    }
    throw err;
  }
}

export async function readStore(): Promise<StoreSnapshot> {
  if (!hasNetlifyBlobsContext()) {
    return readLocalFallback();
  }
  const existing = await getBlobWithOptionalStrongConsistency();
  return normalizeStoreSnapshot(existing?.data);
}

export async function mutateStore<T>(
  mutator: (snapshot: StoreSnapshot) => T | Promise<T>
): Promise<T> {
  if (!hasNetlifyBlobsContext()) {
    const snapshot = readLocalFallback();
    const result = await mutator(snapshot);
    writeLocalFallback(snapshot);
    return result;
  }

  const writeStore = getStore({ name: BLOB_STORE_NAME });

  for (let attempt = 0; attempt < 10; attempt++) {
    const existing = await getBlobWithOptionalStrongConsistency();

    const snapshot = normalizeStoreSnapshot(existing?.data);
    const result = await mutator(snapshot);

    const writeRes = existing?.etag
      ? await writeStore.setJSON(BLOB_STATE_KEY, snapshot, { onlyIfMatch: existing.etag })
      : await writeStore.setJSON(BLOB_STATE_KEY, snapshot, { onlyIfNew: true });

    if (writeRes.modified) {
      return result;
    }

    await new Promise((resolve) => setTimeout(resolve, 25 + attempt * 20));
  }

  throw new Error('Could not persist registration due to concurrent updates. Please retry.');
}
