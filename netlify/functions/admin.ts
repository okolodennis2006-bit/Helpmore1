import {
  buildCsvExport,
  computeStats,
  getApplicantById,
  queryApplicants,
  runRandomSelectionInStore,
  updateApplicantStatusInStore,
} from '../../server/storeCore.ts';
import { isValidUuid } from '../../src/lib/nigerianData.ts';
import {
  isAdminAuthRequired,
  jsonResponse,
  mutateStore,
  parseJsonBody,
  readStore,
  verifyAdminPasscode,
} from './_shared.ts';

const ADMIN_ACTOR = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@helpmoreglobal.org',
  role: 'super_admin',
};

export default async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get('origin');
  const corsHeaders: Record<string, string> = {};
  if (origin) {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    const originHost = (() => {
      try {
        return new URL(origin).host;
      } catch {
        return '';
      }
    })();
    if (originHost === host) {
      corsHeaders['Access-Control-Allow-Origin'] = origin;
      corsHeaders.Vary = 'Origin';
      corsHeaders['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      corsHeaders['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, OPTIONS';
    } else {
      return jsonResponse(403, { error: 'Cross-origin request denied.' });
    }
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (isAdminAuthRequired()) {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !verifyAdminPasscode(token)) {
      return jsonResponse(401, { error: 'Invalid or missing admin passcode.' }, corsHeaders);
    }
  }

  const url = new URL(req.url);
  const subPath =
    url.pathname
      .replace(/^\/\.netlify\/functions\/admin/, '')
      .replace(/^\/api\/admin/, '') || '/';

  // GET /api/admin/me
  if (req.method === 'GET' && subPath === '/me') {
    return jsonResponse(
      200,
      { admin: ADMIN_ACTOR, adminAuthRequired: isAdminAuthRequired() },
      corsHeaders
    );
  }

  // GET /api/admin/stats
  if (req.method === 'GET' && subPath === '/stats') {
    const snapshot = await readStore();
    return jsonResponse(
      200,
      {
        stats: computeStats(snapshot),
        batches: snapshot.batches.slice(0, 10),
      },
      corsHeaders
    );
  }

  // GET /api/admin/applicants
  if (req.method === 'GET' && subPath === '/applicants') {
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(10, Number.parseInt(url.searchParams.get('pageSize') ?? '25', 10) || 25)
    );
    const status = (url.searchParams.get('status') ?? 'all').trim();
    const choice = (url.searchParams.get('choice') ?? 'all').trim();
    const state = (url.searchParams.get('state') ?? 'all').trim();
    const search = url.searchParams.get('search') ?? '';

    const snapshot = await readStore();
    return jsonResponse(
      200,
      queryApplicants(snapshot, { page, pageSize, status, choice, state, search }),
      corsHeaders
    );
  }

  // GET /api/admin/applicants/:id
  const detailMatch = /^\/applicants\/([^/]+)$/.exec(subPath);
  if (req.method === 'GET' && detailMatch) {
    const id = detailMatch[1];
    if (!isValidUuid(id)) {
      return jsonResponse(400, { error: 'Invalid applicant UUID.' }, corsHeaders);
    }
    const snapshot = await readStore();
    const applicant = getApplicantById(snapshot, id);
    if (!applicant) {
      return jsonResponse(404, { error: 'Applicant record not found.' }, corsHeaders);
    }
    return jsonResponse(200, { applicant }, corsHeaders);
  }

  // PATCH /api/admin/applicants/:id/status
  const statusMatch = /^\/applicants\/([^/]+)\/status$/.exec(subPath);
  if (req.method === 'PATCH' && statusMatch) {
    const id = statusMatch[1];
    if (!isValidUuid(id)) {
      return jsonResponse(400, { error: 'Invalid applicant UUID.' }, corsHeaders);
    }
    const body = (await parseJsonBody(req)) as { status?: string; reason?: string } | null;
    const outcome = await mutateStore((snapshot) =>
      updateApplicantStatusInStore(snapshot, {
        id,
        nextStatus: body?.status,
        reason: typeof body?.reason === 'string' ? body.reason.trim() : '',
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );
    if (outcome.status !== 200) {
      return jsonResponse(outcome.status, { error: outcome.error }, corsHeaders);
    }
    return jsonResponse(200, { applicant: outcome.applicant }, corsHeaders);
  }

  // POST /api/admin/run-selection
  if (req.method === 'POST' && subPath === '/run-selection') {
    const body = (await parseJsonBody(req)) as {
      confirmPhrase?: string;
      cycleCode?: string;
      batchName?: string;
      notes?: string;
    } | null;

    if (body?.confirmPhrase !== 'SELECT 1000 ELIGIBLE APPLICANTS') {
      return jsonResponse(
        400,
        { error: 'Exact confirmation phrase "SELECT 1000 ELIGIBLE APPLICANTS" is required.' },
        corsHeaders
      );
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

    const outcome = await mutateStore((snapshot) =>
      runRandomSelectionInStore(snapshot, {
        cycleCode,
        batchName,
        notes,
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );
    if (outcome.status !== 200) {
      return jsonResponse(outcome.status, { error: outcome.error }, corsHeaders);
    }
    return jsonResponse(200, { result: outcome.result }, corsHeaders);
  }

  // GET /api/admin/audit-history
  if (req.method === 'GET' && subPath === '/audit-history') {
    const snapshot = await readStore();
    return jsonResponse(
      200,
      {
        batches: snapshot.batches.slice(0, 50),
        logs: snapshot.auditLogs.slice(0, 100),
      },
      corsHeaders
    );
  }

  // GET /api/admin/export
  if (req.method === 'GET' && subPath === '/export') {
    const status = (url.searchParams.get('status') ?? 'all').trim();
    const choice = (url.searchParams.get('choice') ?? 'all').trim();
    const state = (url.searchParams.get('state') ?? 'all').trim();

    const csv = await mutateStore((snapshot) =>
      buildCsvExport(snapshot, {
        status,
        choice,
        state,
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );

    return new Response(csv, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="helpmore-global-applicants-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  }

  return jsonResponse(404, { error: 'Admin endpoint not found.' }, corsHeaders);
}
