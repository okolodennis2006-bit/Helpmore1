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
  getHeader,
  isAdminAuthRequired,
  jsonResponse,
  mutateStore,
  parseJsonBody,
  readStore,
  verifyAdminPasscode,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared.ts';

const ADMIN_ACTOR = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@helpmoreglobal.org',
  role: 'super_admin',
};

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  const origin = getHeader(event.headers, 'origin');
  const corsHeaders: Record<string, string> = {};
  if (origin) {
    const host = getHeader(event.headers, 'x-forwarded-host') || getHeader(event.headers, 'host');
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

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  if (isAdminAuthRequired()) {
    const authHeader = getHeader(event.headers, 'authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !verifyAdminPasscode(token)) {
      return jsonResponse(401, { error: 'Invalid or missing admin passcode.' }, corsHeaders);
    }
  }

  const subPath =
    event.path
      .replace(/^\/\.netlify\/functions\/admin/, '')
      .replace(/^\/api\/admin/, '') || '/';
  const qs = event.queryStringParameters || {};

  // GET /api/admin/me
  if (event.httpMethod === 'GET' && subPath === '/me') {
    return jsonResponse(
      200,
      { admin: ADMIN_ACTOR, adminAuthRequired: isAdminAuthRequired() },
      corsHeaders
    );
  }

  // GET /api/admin/stats
  if (event.httpMethod === 'GET' && subPath === '/stats') {
    const snapshot = await readStore(event);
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
  if (event.httpMethod === 'GET' && subPath === '/applicants') {
    const page = Math.max(1, Number.parseInt(String(qs.page ?? '1'), 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(10, Number.parseInt(String(qs.pageSize ?? '25'), 10) || 25)
    );
    const status = String(qs.status ?? 'all').trim();
    const choice = String(qs.choice ?? 'all').trim();
    const state = String(qs.state ?? 'all').trim();
    const search = String(qs.search ?? '');

    const snapshot = await readStore(event);
    return jsonResponse(
      200,
      queryApplicants(snapshot, { page, pageSize, status, choice, state, search }),
      corsHeaders
    );
  }

  // GET /api/admin/applicants/:id
  const detailMatch = /^\/applicants\/([^/]+)$/.exec(subPath);
  if (event.httpMethod === 'GET' && detailMatch) {
    const id = detailMatch[1];
    if (!isValidUuid(id)) {
      return jsonResponse(400, { error: 'Invalid applicant UUID.' }, corsHeaders);
    }
    const snapshot = await readStore(event);
    const applicant = getApplicantById(snapshot, id);
    if (!applicant) {
      return jsonResponse(404, { error: 'Applicant record not found.' }, corsHeaders);
    }
    return jsonResponse(200, { applicant }, corsHeaders);
  }

  // PATCH /api/admin/applicants/:id/status
  const statusMatch = /^\/applicants\/([^/]+)\/status$/.exec(subPath);
  if (event.httpMethod === 'PATCH' && statusMatch) {
    const id = statusMatch[1];
    if (!isValidUuid(id)) {
      return jsonResponse(400, { error: 'Invalid applicant UUID.' }, corsHeaders);
    }
    const body = parseJsonBody(event) as { status?: string; reason?: string } | null;
    const outcome = await mutateStore(event, (snapshot) =>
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
  if (event.httpMethod === 'POST' && subPath === '/run-selection') {
    const body = parseJsonBody(event) as {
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

    const outcome = await mutateStore(event, (snapshot) =>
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
  if (event.httpMethod === 'GET' && subPath === '/audit-history') {
    const snapshot = await readStore(event);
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
  if (event.httpMethod === 'GET' && subPath === '/export') {
    const status = String(qs.status ?? 'all').trim();
    const choice = String(qs.choice ?? 'all').trim();
    const state = String(qs.state ?? 'all').trim();

    const csv = await mutateStore(event, (snapshot) =>
      buildCsvExport(snapshot, {
        status,
        choice,
        state,
        actorId: ADMIN_ACTOR.id,
        actorEmail: ADMIN_ACTOR.email,
      })
    );

    return {
      statusCode: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="helpmore-global-applicants-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
      body: csv,
    };
  }

  return jsonResponse(404, { error: 'Admin endpoint not found.' }, corsHeaders);
}
