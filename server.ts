import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  ACADEMIC_LEVELS,
  NIGERIAN_STATES,
  SUPPORT_CHOICES,
  isValidUuid,
  normalizeNigerianPhone,
} from './src/lib/nigerianData.ts';

const PORT = Number(process.env.PORT ?? 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function normalizeSupabaseUrl(raw: string): string {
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

const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
);
const SUPABASE_SERVICE_ROLE_KEY = cleanEnv(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SECRET_KEY
);
const SUPABASE_ANON_KEY = cleanEnv(
  process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);
const TURNSTILE_SECRET_KEY = cleanEnv(process.env.TURNSTILE_SECRET_KEY);
const VITE_TURNSTILE_SITE_KEY = cleanEnv(process.env.VITE_TURNSTILE_SITE_KEY);

function resolveChallengeSecret(): string {
  const explicit = cleanEnv(process.env.CHALLENGE_HMAC_SECRET);
  if (explicit.length >= 16) return explicit;
  if (SUPABASE_SERVICE_ROLE_KEY.length >= 20) {
    return crypto
      .createHmac('sha256', SUPABASE_SERVICE_ROLE_KEY)
      .update('helpmore-challenge-secret-v1')
      .digest('hex');
  }
  const siteSeed = cleanEnv(process.env.URL || process.env.VITE_SITE_URL || process.env.VITE_SUPABASE_URL);
  if (siteSeed.length >= 8) {
    return crypto
      .createHmac('sha256', siteSeed)
      .update('helpmore-challenge-fallback-v1')
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const CHALLENGE_SECRET = resolveChallengeSecret();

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

function isServerSupabaseConfigured(): boolean {
  return (
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT') &&
    SUPABASE_SERVICE_ROLE_KEY.length > 20 &&
    !SUPABASE_SERVICE_ROLE_KEY.includes('YOUR_SERVICE_ROLE')
  );
}

function isPublicInsertConfigured(): boolean {
  if (isServerSupabaseConfigured()) return true;
  return (
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT') &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_ANON_KEY.includes('YOUR_ANON_KEY')
  );
}

interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function diagnoseSupabaseError(err: SupabaseErrorLike | null | undefined): {
  status: number;
  message: string;
} {
  const jwtRole = getJwtRole(SUPABASE_SERVICE_ROLE_KEY);
  if (jwtRole === 'anon') {
    return {
      status: 503,
      message:
        'Server configuration mismatch: SUPABASE_SERVICE_ROLE_KEY is set to a public anon key instead of the service_role key. Update SUPABASE_SERVICE_ROLE_KEY in Secrets.',
    };
  }

  const code = err?.code || '';
  const rawMessage = `${err?.message || ''} ${err?.details || ''}`.trim();
  const lower = rawMessage.toLowerCase();

  if (code === 'PGRST125' || lower.includes('invalid path specified in request url')) {
    return {
      status: 503,
      message:
        'Invalid Supabase API URL path (PGRST125). Set SUPABASE_URL to your base project URL (https://<project-ref>.supabase.co) without extra path segments.',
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
        'Database schema is missing required columns (such as idempotency_key or phone_normalized). Run supabase/migrations/001_initial_schema.sql through 004_scale_indexes_and_stats.sql in the Supabase SQL Editor.',
    };
  }

  if (code === '42501' || lower.includes('permission denied') || lower.includes('row-level security')) {
    return {
      status: 503,
      message:
        'Database permission error. Confirm SUPABASE_SERVICE_ROLE_KEY in Secrets is your Supabase service_role secret (not the anon key).',
    };
  }

  if (lower.includes('invalid api key') || lower.includes('jwt') || lower.includes('unauthorized')) {
    return {
      status: 503,
      message:
        'Supabase API key rejected. Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Secrets belong to the same Supabase project.',
    };
  }

  if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnrefused')) {
    return {
      status: 503,
      message:
        'Could not connect to Supabase URL. Check that SUPABASE_URL in Secrets is a valid https://<project-ref>.supabase.co address.',
    };
  }

  if (code === '23514') {
    return {
      status: 400,
      message: 'Submitted values did not pass database format validation. Check your phone numbers and reason length.',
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
      : `Database verification error (${code || 'unknown'}). Check your Supabase URL, service_role key, and SQL migrations.`,
  };
}

let cachedAdminClient: SupabaseClient | null = null;
function getSupabaseAdmin(): SupabaseClient | null {
  if (!isServerSupabaseConfigured()) {
    return null;
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedAdminClient;
}

let cachedPublicClient: SupabaseClient | null = null;
function getSupabasePublicClient(): SupabaseClient | null {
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
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedPublicClient;
}

// ---------------------------------------------------------------------------
// Sliding-window Rate Limiting & Replay Protection (In-Memory with Bounded Map)
// ---------------------------------------------------------------------------
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();
const usedChallengeNonces = new Map<string, number>();

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const REGISTER_MAX_PER_WINDOW = 12;
const CHALLENGE_MAX_PER_WINDOW = 30;
const ADMIN_MAX_PER_WINDOW = 120;

function cleanupExpiredMaps(): void {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    const fresh = bucket.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length === 0) {
      rateBuckets.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
  for (const [nonce, exp] of usedChallengeNonces.entries()) {
    if (exp < now) {
      usedChallengeNonces.delete(nonce);
    }
  }
}

setInterval(cleanupExpiredMaps, 60 * 1000).unref();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(bucketKey: string, maxRequests: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateBuckets.get(bucketKey)?.timestamps ?? [];
  const valid = existing.filter((t) => now - t < RATE_WINDOW_MS);
  if (valid.length >= maxRequests) {
    const oldest = valid[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  valid.push(now);
  rateBuckets.set(bucketKey, { timestamps: valid });
  return { allowed: true, retryAfterSec: 0 };
}

// ---------------------------------------------------------------------------
// Signed Human-Verification Challenge (Works out of the box or with Turnstile)
// ---------------------------------------------------------------------------
interface ChallengePayload {
  nonce: string;
  answerHash: string;
  exp: number;
}

function signChallengePayload(payload: ChallengePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function checkChallengeToken(token: string, userAnswer: string): { valid: boolean; nonce?: string; exp?: number } {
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

function consumeChallengeToken(nonce: string | undefined, exp: number | undefined): void {
  if (nonce && typeof exp === 'number') {
    usedChallengeNonces.set(nonce, exp);
  }
}

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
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

function generateApplicationRef(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `HMG-2026-${code}`;
}

function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9\s\-+]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const guarded = needsFormulaGuard ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

// ---------------------------------------------------------------------------
// Admin Authentication Middleware
// ---------------------------------------------------------------------------
interface AuthenticatedAdminRequest extends Request {
  adminUser?: {
    id: string;
    email: string;
    role: string;
  };
}

async function requireAdmin(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`admin:${ip}`, ADMIN_MAX_PER_WINDOW);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many admin requests. Please wait and retry.' });
    return;
  }

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    res.status(503).json({
      error:
        'Supabase server credentials are not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Empty token.' });
    return;
  }

  const { data: userResult, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !userResult?.user) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const { data: adminRecord, error: adminError } = await supabaseAdmin
    .from('admin_users')
    .select('user_id, email, role, is_active')
    .eq('user_id', userResult.user.id)
    .maybeSingle();

  if (adminError) {
    res.status(500).json({ error: 'Failed to verify admin authorization.' });
    return;
  }

  if (!adminRecord || !adminRecord.is_active) {
    res.status(403).json({
      error: 'Access denied. Your account is not registered as an active HELPMORE GLOBAL admin.',
    });
    return;
  }

  req.adminUser = {
    id: adminRecord.user_id,
    email: adminRecord.email,
    role: adminRecord.role,
  };
  next();
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Basic security headers (avoiding X-Frame-Options so AI Studio iframe preview works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict origin check on authenticated admin routes (no wildcard CORS)
  app.use('/api/admin', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const allowedList = (process.env.ALLOWED_ORIGIN || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const originHost = (() => {
        try {
          return new URL(origin).host;
        } catch {
          return '';
        }
      })();
      if (originHost === host || allowedList.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      } else {
        res.status(403).json({ error: 'Cross-origin request denied.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health & configuration readiness endpoint (never exposes secrets)
  app.get('/api/health', async (_req, res) => {
    const adminConfigured = isServerSupabaseConfigured();
    const configured = isPublicInsertConfigured();
    let schemaReady = false;
    let schemaIssue: string | null = null;

    if (adminConfigured) {
      const supabaseAdmin = getSupabaseAdmin();
      if (supabaseAdmin) {
        const { error } = await supabaseAdmin
          .from('applicants')
          .select('id, idempotency_key, phone_normalized, whatsapp_normalized')
          .limit(1);
        if (!error) {
          schemaReady = true;
        } else {
          const diag = diagnoseSupabaseError(error);
          schemaIssue = diag.message;
        }
      }
    } else if (configured) {
      const supabasePublic = getSupabasePublicClient();
      if (supabasePublic) {
        const { error } = await supabasePublic.from('applicants').select('id').limit(1);
        if (!error) {
          schemaReady = true;
        } else {
          const diag = diagnoseSupabaseError(error);
          schemaIssue = diag.message;
        }
      }
    }

    res.json({
      ok: true,
      supabaseConfigured: configured,
      adminConfigured,
      schemaReady,
      schemaIssue,
      turnstileConfigured: Boolean(TURNSTILE_SECRET_KEY && VITE_TURNSTILE_SITE_KEY),
    });
  });

  // Signed challenge endpoint for human verification
  app.get('/api/challenge', (req, res) => {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`challenge:${ip}`, CHALLENGE_MAX_PER_WINDOW);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: 'Too many verification requests. Try again shortly.' });
      return;
    }

    const a = crypto.randomInt(2, 19);
    const b = crypto.randomInt(2, 15);
    const nonce = crypto.randomUUID();
    const exp = Date.now() + 10 * 60 * 1000;
    const answer = String(a + b);
    const answerHash = crypto
      .createHmac('sha256', CHALLENGE_SECRET)
      .update(`${nonce}:${answer}`)
      .digest('hex');

    const token = signChallengePayload({ nonce, answerHash, exp });
    res.json({
      question: `What is ${a} + ${b}?`,
      token,
      expiresAt: exp,
      turnstileSiteKey: TURNSTILE_SECRET_KEY && VITE_TURNSTILE_SITE_KEY ? VITE_TURNSTILE_SITE_KEY : null,
    });
  });

  // Public Registration Endpoint
  app.post('/api/register', async (req, res) => {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, REGISTER_MAX_PER_WINDOW);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a few minutes before submitting again.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    // 1. Honeypot trap check
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(400).json({ error: 'Automated submission rejected.' });
      return;
    }

    // 2. Validate all fields server-side
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const school = typeof body.school === 'string' ? body.school.trim() : '';
    const matricNoRaw = typeof body.matricNo === 'string' ? body.matricNo.trim() : '';
    const course = typeof body.course === 'string' ? body.course.trim() : '';
    const level = typeof body.level === 'string' ? body.level.trim() : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
    const whatsappRaw = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const choice = typeof body.choice === 'string' ? body.choice.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

    const fieldErrors: Record<string, string> = {};
    if (fullName.length < 3 || fullName.length > 160) {
      fieldErrors.fullName = 'Enter your full legal name (3–160 characters).';
    }
    if (school.length < 3 || school.length > 200) {
      fieldErrors.school = 'Enter your Nigerian tertiary institution name.';
    }
    if (matricNoRaw.length > 60) {
      fieldErrors.matricNo = 'Matric number cannot exceed 60 characters.';
    }
    if (course.length < 2 || course.length > 160) {
      fieldErrors.course = 'Enter your course of study.';
    }
    if (!(ACADEMIC_LEVELS as readonly string[]).includes(level)) {
      fieldErrors.level = 'Select a valid academic level.';
    }
    const phoneNormalized = normalizeNigerianPhone(phoneRaw);
    if (!phoneNormalized) {
      fieldErrors.phone = 'Enter a valid Nigerian phone number (e.g. 0803 123 4567).';
    }
    const whatsappNormalized = normalizeNigerianPhone(whatsappRaw);
    if (!whatsappNormalized) {
      fieldErrors.whatsapp = 'Enter a valid Nigerian WhatsApp number (e.g. 0803 123 4567).';
    }
    if (!(NIGERIAN_STATES as readonly string[]).includes(state)) {
      fieldErrors.state = 'Select a valid Nigerian state or FCT Abuja.';
    }
    if (!(SUPPORT_CHOICES as readonly string[]).includes(choice)) {
      fieldErrors.choice = 'Select either Laptop or ₦175,000 Grant.';
    }
    if (reason.length < 30 || reason.length > 1500) {
      fieldErrors.reason = 'Explain your academic need in 30 to 1,500 characters.';
    }
    if (!isValidUuid(idempotencyKey)) {
      fieldErrors.idempotencyKey = 'Invalid submission token. Please reload the form.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({
        error: 'Please correct the highlighted form fields.',
        fieldErrors,
      });
      return;
    }

    // 3. Confirm Supabase configuration (NEVER fabricate success)
    const supabaseAdmin = getSupabaseAdmin();
    const supabasePublic = supabaseAdmin ? null : getSupabasePublicClient();

    if (!supabaseAdmin && !supabasePublic) {
      res.status(503).json({
        error:
          'Registration database is not connected yet. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) and apply the SQL migrations before accepting live applications.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    if (!supabaseAdmin && supabasePublic) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const applicationRef = generateApplicationRef();
        const createdAt = new Date().toISOString();
        const { error } = await supabasePublic.from('applicants').insert({
          application_ref: applicationRef,
          full_name: fullName,
          school,
          matric_no: matricNoRaw.length > 0 ? matricNoRaw : null,
          course,
          level,
          phone: phoneRaw,
          whatsapp: whatsappRaw,
          phone_normalized: phoneNormalized,
          whatsapp_normalized: whatsappNormalized,
          state,
          choice,
          reason,
          status: 'pending',
          idempotency_key: idempotencyKey,
        });

        if (!error) {
          res.status(201).json({
            confirmed: true,
            idempotentReplay: false,
            applicant: {
              application_ref: applicationRef,
              full_name: fullName,
              school,
              choice,
              status: 'pending',
              created_at: createdAt,
            },
          });
          return;
        }

        if (error.code === '23505') {
          const msg = `${error.message} ${error.details ?? ''}`;
          if (msg.includes('application_ref')) continue;
          if (msg.includes('idempotency_key')) {
            res.status(200).json({
              confirmed: true,
              idempotentReplay: true,
              applicant: {
                application_ref: applicationRef,
                full_name: fullName,
                school,
                choice,
                status: 'pending',
                created_at: createdAt,
              },
            });
            return;
          }
          res.status(409).json({
            error:
              'An application using this phone number or WhatsApp number is already registered. Only one submission per student is permitted.',
            code: 'DUPLICATE_APPLICANT',
          });
          return;
        }

        const diag = diagnoseSupabaseError(error);
        res.status(diag.status).json({ error: diag.message });
        return;
      }

      res.status(500).json({ error: 'Could not allocate a unique application reference.' });
      return;
    }

    const adminClient = supabaseAdmin!;

    // 4. Idempotency check: return confirmed record if this exact submission key already succeeded
    const { data: existingIdempotent, error: idempError } = await adminClient
      .from('applicants')
      .select('application_ref, full_name, school, choice, status, created_at')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (idempError) {
      console.error('[register] idempotency check error:', {
        code: idempError.code,
        message: idempError.message,
        details: idempError.details,
      });
      const diag = diagnoseSupabaseError(idempError);
      res.status(diag.status).json({ error: diag.message });
      return;
    }

    if (existingIdempotent) {
      res.status(200).json({
        confirmed: true,
        idempotentReplay: true,
        applicant: existingIdempotent,
      });
      return;
    }

    // 5. Insert into PostgreSQL with collision retry on application_ref
    let insertedRecord: Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const applicationRef = generateApplicationRef();
      const { data, error } = await adminClient
        .from('applicants')
        .insert({
          application_ref: applicationRef,
          full_name: fullName,
          school,
          matric_no: matricNoRaw.length > 0 ? matricNoRaw : null,
          course,
          level,
          phone: phoneRaw,
          whatsapp: whatsappRaw,
          phone_normalized: phoneNormalized,
          whatsapp_normalized: whatsappNormalized,
          state,
          choice,
          reason,
          status: 'pending',
          idempotency_key: idempotencyKey,
        })
        .select('application_ref, full_name, school, choice, status, created_at')
        .single();

      if (!error && data) {
        insertedRecord = data;
        break;
      }

      if (error?.code === '23505') {
        const msg = `${error.message} ${error.details ?? ''}`;
        if (msg.includes('application_ref')) {
          continue; // retry reference generation
        }
        if (msg.includes('idempotency_key')) {
          const { data: raceRow } = await adminClient
            .from('applicants')
            .select('application_ref, full_name, school, choice, status, created_at')
            .eq('idempotency_key', idempotencyKey)
            .maybeSingle();
          if (raceRow) {
            res.status(200).json({
              confirmed: true,
              idempotentReplay: true,
              applicant: raceRow,
            });
            return;
          }
        }
        res.status(409).json({
          error:
            'An application using this phone number or WhatsApp number is already registered. Only one submission per student is permitted.',
          code: 'DUPLICATE_APPLICANT',
        });
        return;
      }

      console.error('[register] insert error:', {
        code: error?.code,
        message: error?.message,
        details: error?.details,
      });
      const diag = diagnoseSupabaseError(error);
      res.status(diag.status).json({ error: diag.message });
      return;
    }

    if (!insertedRecord) {
      res.status(500).json({ error: 'Could not allocate a unique application reference.' });
      return;
    }

    res.status(201).json({
      confirmed: true,
      idempotentReplay: false,
      applicant: insertedRecord,
    });
  });

  // -------------------------------------------------------------------------
  // Protected Admin Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/admin/me', requireAdmin, (req: AuthenticatedAdminRequest, res) => {
    res.json({ admin: req.adminUser });
  });

  app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
    const supabaseAdmin = getSupabaseAdmin()!;
    const { data: stats, error: statsErr } = await supabaseAdmin.rpc('get_applicant_stats');
    if (statsErr) {
      res.status(500).json({ error: 'Failed to load applicant statistics.' });
      return;
    }

    const { data: batches, error: batchErr } = await supabaseAdmin
      .from('selection_batches')
      .select('id, cycle_code, batch_name, requested_count, selected_count, executed_by_email, notes, created_at')
      .order('created_at', { ascending: false })
      .limit(10);

    if (batchErr) {
      res.status(500).json({ error: 'Failed to load selection batch summary.' });
      return;
    }

    res.json({
      stats,
      batches: batches ?? [],
    });
  });

  app.get('/api/admin/applicants', requireAdmin, async (req, res) => {
    const supabaseAdmin = getSupabaseAdmin()!;
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(10, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25));
    const status = String(req.query.status ?? 'all').trim();
    const choice = String(req.query.choice ?? 'all').trim();
    const state = String(req.query.state ?? 'all').trim();
    const search = sanitizeSearchTerm(String(req.query.search ?? ''));

    let query = supabaseAdmin
      .from('applicants')
      .select(
        'id, application_ref, full_name, school, matric_no, course, level, phone, whatsapp, state, choice, status, created_at, selected_at, selection_batch_id',
        { count: 'estimated' }
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (status === 'pending' || status === 'selected' || status === 'disqualified') {
      query = query.eq('status', status);
    }
    if ((SUPPORT_CHOICES as readonly string[]).includes(choice)) {
      query = query.eq('choice', choice);
    }
    if ((NIGERIAN_STATES as readonly string[]).includes(state)) {
      query = query.eq('state', state);
    }
    if (search.length >= 2) {
      query = query.or(
        `application_ref.ilike.%${search}%,full_name.ilike.%${search}%,school.ilike.%${search}%`
      );
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, count, error } = await query.range(from, to);

    if (error) {
      res.status(500).json({ error: 'Failed to query applicants.' });
      return;
    }

    res.json({
      items: data ?? [],
      totalCount: count ?? 0,
      page,
      pageSize,
    });
  });

  app.get('/api/admin/applicants/:id', requireAdmin, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid applicant UUID.' });
      return;
    }
    const supabaseAdmin = getSupabaseAdmin()!;
    const { data, error } = await supabaseAdmin
      .from('applicants')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Failed to fetch applicant details.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Applicant record not found.' });
      return;
    }
    res.json({ applicant: data });
  });

  app.patch('/api/admin/applicants/:id/status', requireAdmin, async (req: AuthenticatedAdminRequest, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid applicant UUID.' });
      return;
    }

    const body = req.body as { status?: string; reason?: string };
    const nextStatus = body?.status;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';

    if (nextStatus !== 'disqualified' && nextStatus !== 'pending') {
      res.status(400).json({
        error: 'Admins may only mark ineligible records as disqualified or restore pending status. Selection must occur via the 1,000-recipient random draw.',
      });
      return;
    }
    if (nextStatus === 'disqualified' && reason.length < 5) {
      res.status(400).json({ error: 'Provide a clear reason for disqualification.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdmin()!;
    const { data: current, error: fetchErr } = await supabaseAdmin
      .from('applicants')
      .select('id, application_ref, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !current) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    if (current.status === 'selected') {
      res.status(409).json({
        error: 'Selected applicants cannot have their status reverted here to preserve draw integrity.',
      });
      return;
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('applicants')
      .update({
        status: nextStatus,
        disqualification_reason: nextStatus === 'disqualified' ? reason : null,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      res.status(500).json({ error: 'Failed to update applicant status.' });
      return;
    }

    await supabaseAdmin.from('admin_audit_logs').insert({
      actor_id: req.adminUser!.id,
      actor_email: req.adminUser!.email,
      action: nextStatus === 'disqualified' ? 'APPLICANT_DISQUALIFIED' : 'APPLICANT_RESTORED_PENDING',
      metadata: {
        applicant_id: id,
        application_ref: current.application_ref,
        reason: reason || null,
      },
    });

    res.json({ applicant: updated });
  });

  app.post('/api/admin/run-selection', requireAdmin, async (req: AuthenticatedAdminRequest, res) => {
    const body = req.body as {
      confirmPhrase?: string;
      cycleCode?: string;
      batchName?: string;
      notes?: string;
    };

    if (body?.confirmPhrase !== 'SELECT 1000 ELIGIBLE APPLICANTS') {
      res.status(400).json({
        error: 'Exact confirmation phrase "SELECT 1000 ELIGIBLE APPLICANTS" is required.',
      });
      return;
    }

    const cycleCode =
      typeof body.cycleCode === 'string' && /^[A-Z0-9\-]{4,32}$/.test(body.cycleCode.trim())
        ? body.cycleCode.trim()
        : 'CYCLE-2026-01';
    const batchName =
      typeof body.batchName === 'string' && body.batchName.trim().length >= 3
        ? body.batchName.trim().slice(0, 120)
        : 'Primary Cohort Selection (1,000 Recipients)';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : null;

    const supabaseAdmin = getSupabaseAdmin()!;
    const { data, error } = await supabaseAdmin.rpc('select_random_applicants', {
      p_cycle_code: cycleCode,
      p_batch_name: batchName,
      p_actor_id: req.adminUser!.id,
      p_actor_email: req.adminUser!.email,
      p_notes: notes,
    });

    if (error) {
      const msg = error.message || 'Random selection failed.';
      const isConflict = msg.includes('already completed') || msg.includes('Insufficient eligible');
      res.status(isConflict ? 409 : 500).json({ error: msg });
      return;
    }

    res.status(200).json({ result: data });
  });

  app.get('/api/admin/audit-history', requireAdmin, async (_req, res) => {
    const supabaseAdmin = getSupabaseAdmin()!;
    const [{ data: batches, error: bErr }, { data: logs, error: lErr }] = await Promise.all([
      supabaseAdmin
        .from('selection_batches')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
      supabaseAdmin
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (bErr || lErr) {
      res.status(500).json({ error: 'Failed to load audit history.' });
      return;
    }

    res.json({
      batches: batches ?? [],
      logs: logs ?? [],
    });
  });

  app.get('/api/admin/export', requireAdmin, async (req: AuthenticatedAdminRequest, res) => {
    const supabaseAdmin = getSupabaseAdmin()!;
    const status = String(req.query.status ?? 'all').trim();
    const choice = String(req.query.choice ?? 'all').trim();
    const state = String(req.query.state ?? 'all').trim();

    await supabaseAdmin.from('admin_audit_logs').insert({
      actor_id: req.adminUser!.id,
      actor_email: req.adminUser!.email,
      action: 'CSV_EXPORT_REQUESTED',
      metadata: { status, choice, state },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="helpmore-global-applicants-${new Date().toISOString().slice(0, 10)}.csv"`
    );

    const headers = [
      'Application Ref',
      'Full Name',
      'School',
      'Matric No',
      'Course',
      'Level',
      'Phone',
      'WhatsApp',
      'State',
      'Support Choice',
      'Status',
      'Created At',
      'Selected At',
      'Selection Batch ID',
    ];
    res.write(`${headers.map(escapeCsvCell).join(',')}\n`);

    const chunkSize = 1000;
    let offset = 0;
    const maxExportRows = 50000; // Safety cap for synchronous HTTP stream; use SQL dump for 700k full export

    while (offset < maxExportRows) {
      let query = supabaseAdmin
        .from('applicants')
        .select(
          'application_ref, full_name, school, matric_no, course, level, phone, whatsapp, state, choice, status, created_at, selected_at, selection_batch_id'
        )
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + chunkSize - 1);

      if (status === 'pending' || status === 'selected' || status === 'disqualified') {
        query = query.eq('status', status);
      }
      if ((SUPPORT_CHOICES as readonly string[]).includes(choice)) {
        query = query.eq('choice', choice);
      }
      if ((NIGERIAN_STATES as readonly string[]).includes(state)) {
        query = query.eq('state', state);
      }

      const { data, error } = await query;
      if (error) {
        break;
      }
      if (!data || data.length === 0) {
        break;
      }

      for (const row of data) {
        const line = [
          row.application_ref,
          row.full_name,
          row.school,
          row.matric_no ?? '',
          row.course,
          row.level,
          row.phone,
          row.whatsapp,
          row.state,
          row.choice,
          row.status,
          row.created_at,
          row.selected_at ?? '',
          row.selection_batch_id ?? '',
        ]
          .map(escapeCsvCell)
          .join(',');
        res.write(`${line}\n`);
      }

      if (data.length < chunkSize) {
        break;
      }
      offset += chunkSize;
    }

    res.end();
  });

  function resolveSiteOrigin(req: Request): string {
    const candidates = [
      process.env.VITE_SITE_URL,
      process.env.URL,
      process.env.APP_URL,
    ];
    const configured = candidates
      .map((v) => cleanEnv(v).replace(/\/+$/, ''))
      .find((v) => v.startsWith('https://') && !v.includes('MY_APP_URL'));
    if (configured) {
      return configured;
    }
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto =
      typeof protoHeader === 'string' && protoHeader.length > 0
        ? protoHeader.split(',')[0].trim()
        : req.protocol || 'https';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    const host =
      typeof hostHeader === 'string' && hostHeader.length > 0
        ? hostHeader.split(',')[0].trim()
        : `localhost:${PORT}`;
    return `${proto}://${host}`;
  }

  // -------------------------------------------------------------------------
  // Vite Dev Middleware or Static Production Build
  // -------------------------------------------------------------------------
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const reqPath = req.path || '/';
      const isHtmlNav =
        req.method === 'GET' &&
        !reqPath.startsWith('/api') &&
        !reqPath.startsWith('/@') &&
        !reqPath.startsWith('/src') &&
        !reqPath.startsWith('/node_modules') &&
        !path.extname(reqPath) &&
        Boolean(req.headers.accept?.includes('text/html') || req.headers.accept?.includes('*/*'));

      if (!isHtmlNav) {
        next();
        return;
      }

      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(indexPath, 'utf8');
        const origin = resolveSiteOrigin(req);
        html = html.replace(/__SITE_URL__/g, origin);
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('/{*splat}', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const rawHtml = fs.readFileSync(indexHtml, 'utf8');
        const origin = resolveSiteOrigin(req);
        const resolvedHtml = rawHtml.replace(/__SITE_URL__/g, origin);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(resolvedHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HELPMORE GLOBAL server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
