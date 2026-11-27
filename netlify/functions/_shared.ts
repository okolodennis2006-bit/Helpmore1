import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface NetlifyEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
  body: string | null;
  isBase64Encoded?: boolean;
}

export interface NetlifyResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

export function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

export function normalizeSupabaseUrl(raw: string): string {
  const cleaned = cleanEnv(raw).replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // fall through
  }
  return cleaned;
}

export const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
);
export const SUPABASE_SERVICE_ROLE_KEY = cleanEnv(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SECRET_KEY
);
export const SUPABASE_ANON_KEY = cleanEnv(
  process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);
export const TURNSTILE_SECRET_KEY = cleanEnv(process.env.TURNSTILE_SECRET_KEY);
export const VITE_TURNSTILE_SITE_KEY = cleanEnv(process.env.VITE_TURNSTILE_SITE_KEY);

/**
 * Deterministic challenge signing key across stateless serverless invocations.
 */
function resolveChallengeSecret(): string {
  const explicit = cleanEnv(process.env.CHALLENGE_HMAC_SECRET);
  if (explicit.length >= 16) return explicit;
  if (SUPABASE_SERVICE_ROLE_KEY.length >= 20) {
    return crypto
      .createHmac('sha256', SUPABASE_SERVICE_ROLE_KEY)
      .update('helpmore-challenge-secret-v1')
      .digest('hex');
  }
  const siteSeed = cleanEnv(
    process.env.URL || process.env.VITE_SITE_URL || process.env.VITE_SUPABASE_URL
  );
  if (siteSeed.length >= 8) {
    return crypto
      .createHmac('sha256', siteSeed)
      .update('helpmore-challenge-fallback-v1')
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const CHALLENGE_SECRET = resolveChallengeSecret();

export function isServerSupabaseConfigured(): boolean {
  return (
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT') &&
    SUPABASE_SERVICE_ROLE_KEY.length > 20 &&
    !SUPABASE_SERVICE_ROLE_KEY.includes('YOUR_SERVICE_ROLE')
  );
}

export function isPublicInsertConfigured(): boolean {
  if (isServerSupabaseConfigured()) return true;
  return (
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT') &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_ANON_KEY.includes('YOUR_ANON_KEY')
  );
}

let cachedAdminClient: SupabaseClient | null = null;
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isServerSupabaseConfigured()) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedAdminClient;
}

let cachedPublicClient: SupabaseClient | null = null;
export function getSupabasePublicClient(): SupabaseClient | null {
  if (
    !SUPABASE_URL.startsWith('https://') ||
    SUPABASE_URL.includes('YOUR_PROJECT') ||
    SUPABASE_ANON_KEY.length <= 20 ||
    SUPABASE_ANON_KEY.includes('YOUR_ANON_KEY')
  ) {
    return null;
  }
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedPublicClient;
}

function getJwtRole(key: string): string | null {
  const parts = key.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      role?: string;
    };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export function diagnoseSupabaseError(err: SupabaseErrorLike | null | undefined): {
  status: number;
  message: string;
} {
  const jwtRole = getJwtRole(SUPABASE_SERVICE_ROLE_KEY);
  if (jwtRole === 'anon') {
    return {
      status: 503,
      message:
        'Server configuration mismatch: SUPABASE_SERVICE_ROLE_KEY is set to a public anon key instead of the service_role key.',
    };
  }

  const code = err?.code || '';
  const rawMessage = `${err?.message || ''} ${err?.details || ''}`.trim();
  const lower = rawMessage.toLowerCase();

  if (code === 'PGRST125' || lower.includes('invalid path specified in request url')) {
    return {
      status: 503,
      message:
        'Invalid Supabase API URL path (PGRST125). Set SUPABASE_URL to your base project URL (https://<project-ref>.supabase.co).',
    };
  }
  if (code === '42P01' || code === 'PGRST205' || lower.includes('could not find the table')) {
    return {
      status: 503,
      message:
        'Database table "public.applicants" was not found. Run supabase/migrations/001_initial_schema.sql through 004_scale_indexes_and_stats.sql in the Supabase SQL Editor.',
    };
  }
  if (code === '42703' || code === 'PGRST204' || lower.includes('does not exist')) {
    return {
      status: 503,
      message:
        'Database schema is missing required columns. Run supabase/migrations/001_initial_schema.sql through 004_scale_indexes_and_stats.sql in the Supabase SQL Editor.',
    };
  }
  if (code === '42501' || lower.includes('permission denied') || lower.includes('row-level security')) {
    return {
      status: 503,
      message:
        'Database permission error. Confirm SUPABASE_SERVICE_ROLE_KEY is your Supabase service_role secret.',
    };
  }
  if (lower.includes('invalid api key') || lower.includes('jwt') || lower.includes('unauthorized')) {
    return {
      status: 503,
      message:
        'Supabase API key rejected. Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY belong to the same project.',
    };
  }
  if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnrefused')) {
    return {
      status: 503,
      message: 'Could not reach Supabase URL. Verify SUPABASE_URL in environment variables.',
    };
  }
  if (code === '23514') {
    return {
      status: 400,
      message: 'Submitted values did not pass database format validation.',
    };
  }

  const safeSummary = rawMessage
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/eyJ[A-Za-z0-9._-]+/g, '[jwt]')
    .slice(0, 180);

  return {
    status: 500,
    message: safeSummary
      ? `Database verification error (${code || 'DB'}): ${safeSummary}`
      : `Database verification error (${code || 'unknown'}).`,
  };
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

export function getClientIp(event: NetlifyEvent): string {
  const nfIp = getHeader(event.headers, 'x-nf-client-connection-ip');
  if (nfIp) return nfIp.trim();
  const forwarded = getHeader(event.headers, 'x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

interface ChallengePayload {
  nonce: string;
  answerHash: string;
  exp: number;
}

const usedChallengeNonces = new Map<string, number>();

export function issueChallenge(): {
  question: string;
  token: string;
  expiresAt: number;
  turnstileSiteKey: string | null;
} {
  const a = crypto.randomInt(2, 19);
  const b = crypto.randomInt(2, 15);
  const nonce = crypto.randomUUID();
  const exp = Date.now() + 15 * 60 * 1000;
  const answer = String(a + b);
  const answerHash = crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(`${nonce}:${answer}`)
    .digest('hex');

  const encoded = Buffer.from(JSON.stringify({ nonce, answerHash, exp }), 'utf8').toString(
    'base64url'
  );
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(encoded).digest('base64url');
  return {
    question: `What is ${a} + ${b}?`,
    token: `${encoded}.${sig}`,
    expiresAt: exp,
    turnstileSiteKey:
      TURNSTILE_SECRET_KEY && VITE_TURNSTILE_SITE_KEY ? VITE_TURNSTILE_SITE_KEY : null,
  };
}

export function checkChallengeToken(
  token: string,
  userAnswer: string
): { valid: boolean; nonce?: string; exp?: number } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigA = Buffer.from(providedSig);
  const sigB = Buffer.from(expectedSig);
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return { valid: false };
  }

  let parsed: ChallengePayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ChallengePayload;
  } catch {
    return { valid: false };
  }

  if (!parsed.nonce || !parsed.answerHash || typeof parsed.exp !== 'number') {
    return { valid: false };
  }
  if (Date.now() > parsed.exp) {
    return { valid: false };
  }
  if (usedChallengeNonces.has(parsed.nonce)) {
    return { valid: false };
  }

  const normalizedAnswer = userAnswer.trim();
  const answerHash = crypto
    .createHmac('sha256', CHALLENGE_SECRET)
    .update(`${parsed.nonce}:${normalizedAnswer}`)
    .digest('hex');

  const hashA = Buffer.from(answerHash);
  const hashB = Buffer.from(parsed.answerHash);
  if (hashA.length !== hashB.length || !crypto.timingSafeEqual(hashA, hashB)) {
    return { valid: false };
  }

  return { valid: true, nonce: parsed.nonce, exp: parsed.exp };
}

export function consumeChallengeToken(nonce: string | undefined, exp: number | undefined): void {
  if (nonce && typeof exp === 'number') {
    usedChallengeNonces.set(nonce, exp);
  }
}

export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!TURNSTILE_SECRET_KEY) return false;
  try {
    const body = new URLSearchParams({
      secret: TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: ip,
    });
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

export function generateApplicationRef(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `HMG-2026-${code}`;
}

export function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9\s\-+]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const guarded = needsFormulaGuard ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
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
