import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { isValidUuid } from './src/lib/nigerianData.ts';
import {
  buildCsvExport,
  computeStats,
  createEmptyStore,
  getApplicantById,
  insertApplicantIntoStore,
  normalizeStoreSnapshot,
  queryApplicants,
  runRandomSelectionInStore,
  updateApplicantStatusInStore,
  validateRegistrationPayload,
  type StoreSnapshot,
} from './server/storeCore.ts';

const PORT = Number(process.env.PORT ?? 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

const ADMIN_PASSCODE = cleanEnv(process.env.ADMIN_PASSCODE);
const STORE_FILE = path.resolve(process.cwd(), 'data', 'helpmore-store.json');

const ADMIN_ACTOR = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@helpmoreglobal.org',
  role: 'super_admin',
};

function readStoreFile(): StoreSnapshot {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return createEmptyStore();
    }
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as unknown;
    return normalizeStoreSnapshot(parsed);
  } catch {
    return createEmptyStore();
  }
}

function writeStoreFile(snapshot: StoreSnapshot): void {
  const dir = path.dirname(STORE_FILE);
  fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

let storeQueue: Promise<unknown> = Promise.resolve();
function mutateLocalStore<T>(mutator: (snapshot: StoreSnapshot) => T | Promise<T>): Promise<T> {
  const next = storeQueue.then(async () => {
    const snapshot = readStoreFile();
    const result = await mutator(snapshot);
    writeStoreFile(snapshot);
    return result;
  });
  storeQueue = next.catch(() => {});
  return next;
}

// Sliding-window Rate Limiting (In-Memory)
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const REGISTER_MAX_PER_WINDOW = 20;
const ADMIN_MAX_PER_WINDOW = 180;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(
  bucketKey: string,
  maxRequests: number
): { allowed: boolean; retryAfterSec: number } {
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

function verifyPasscode(provided: string): boolean {
  if (!ADMIN_PASSCODE) return true;
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(ADMIN_PASSCODE).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`admin:${ip}`, ADMIN_MAX_PER_WINDOW);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many admin requests. Please slow down.' });
    return;
  }

  if (ADMIN_PASSCODE) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !verifyPasscode(token)) {
      res.status(401).json({ error: 'Invalid or missing admin passcode.' });
      return;
    }
  }

  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  app.use('/api/admin', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const allowedList = (process.env.ALLOWED_ORIGIN || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const reqHost = req.headers.host || '';
      const originHost = (() => {
        try {
          return new URL(origin).host;
        } catch {
          return '';
        }
      })();
      if (originHost === reqHost || allowedList.includes(origin)) {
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

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageReady: true,
      adminAuthRequired: ADMIN_PASSCODE.length > 0,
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

    const validation = validateRegistrationPayload(body);
    if (!validation.ok) {
      res.status(400).json({
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    try {
      const outcome = await mutateLocalStore((snapshot) =>
        insertApplicantIntoStore(snapshot, validation.input)
      );

      if (!outcome.confirmed) {
        res.status(outcome.status).json({
          error: outcome.error,
          code: outcome.code,
        });
        return;
      }

      res.status(outcome.status).json({
        confirmed: true,
        idempotentReplay: outcome.idempotentReplay,
        applicant: outcome.applicant,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save application.',
      });
    }
  });

  // Admin Endpoints
  app.get('/api/admin/me', requireAdmin, (_req, res) => {
    res.json({
      admin: ADMIN_ACTOR,
      adminAuthRequired: ADMIN_PASSCODE.length > 0,
    });
  });

  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    const snapshot = readStoreFile();
    res.json({
      stats: computeStats(snapshot),
      batches: snapshot.batches.slice(0, 10),
    });
  });

  app.get('/api/admin/applicants', requireAdmin, (req, res) => {
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(10, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25)
    );
    const status = String(req.query.status ?? 'all').trim();
    const choice = String(req.query.choice ?? 'all').trim();
    const state = String(req.query.state ?? 'all').trim();
    const search = String(req.query.search ?? '');

    const snapshot = readStoreFile();
    res.json(queryApplicants(snapshot, { page, pageSize, status, choice, state, search }));
  });

  app.get('/api/admin/applicants/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid applicant UUID.' });
      return;
    }
    const snapshot = readStoreFile();
    const applicant = getApplicantById(snapshot, id);
    if (!applicant) {
      res.status(404).json({ error: 'Applicant record not found.' });
      return;
    }
    res.json({ applicant });
  });

  app.patch('/api/admin/applicants/:id/status', requireAdmin, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid applicant UUID.' });
      return;
    }
    const body = req.body as { status?: string; reason?: string };
    const outcome = await mutateLocalStore((snapshot) =>
      updateApplicantStatusInStore(snapshot, {
        id,
        nextStatus: body?.status,
        reason: typeof body?.reason === 'string' ? body.reason.trim() : '',
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );
    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ applicant: outcome.applicant });
  });

  app.post('/api/admin/run-selection', requireAdmin, async (req, res) => {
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

    const outcome = await mutateLocalStore((snapshot) =>
      runRandomSelectionInStore(snapshot, {
        cycleCode,
        batchName,
        notes,
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );
    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(200).json({ result: outcome.result });
  });

  app.get('/api/admin/audit-history', requireAdmin, (_req, res) => {
    const snapshot = readStoreFile();
    res.json({
      batches: snapshot.batches.slice(0, 50),
      logs: snapshot.auditLogs.slice(0, 100),
    });
  });

  app.get('/api/admin/export', requireAdmin, async (req, res) => {
    const status = String(req.query.status ?? 'all').trim();
    const choice = String(req.query.choice ?? 'all').trim();
    const state = String(req.query.state ?? 'all').trim();

    const csv = await mutateLocalStore((snapshot) =>
      buildCsvExport(snapshot, {
        status,
        choice,
        state,
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="helpmore-global-applicants-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(csv);
  });

  function resolveSiteOrigin(req: Request): string {
    const candidates = [process.env.VITE_SITE_URL, process.env.URL, process.env.APP_URL];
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
