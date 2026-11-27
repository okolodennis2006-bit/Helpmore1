import {
  NIGERIAN_STATES,
  SUPPORT_CHOICES,
  isValidUuid,
} from '../../src/lib/nigerianData';
import {
  escapeCsvCell,
  getHeader,
  getSupabaseAdmin,
  jsonResponse,
  parseJsonBody,
  sanitizeSearchTerm,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  const origin = getHeader(event.headers, 'origin');
  const corsHeaders: Record<string, string> = {};
  if (origin) {
    const host = getHeader(event.headers, 'x-forwarded-host') || getHeader(event.headers, 'host');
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

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return jsonResponse(
      503,
      {
        error:
          'Supabase server credentials are not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
        code: 'SUPABASE_NOT_CONFIGURED',
      },
      corsHeaders
    );
  }

  const authHeader = getHeader(event.headers, 'authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(401, { error: 'Authentication required. Missing Bearer token.' }, corsHeaders);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return jsonResponse(401, { error: 'Authentication required. Empty token.' }, corsHeaders);
  }

  const { data: userResult, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !userResult?.user) {
    return jsonResponse(401, { error: 'Invalid or expired authentication session.' }, corsHeaders);
  }

  const { data: adminRecord, error: adminError } = await supabaseAdmin
    .from('admin_users')
    .select('user_id, email, role, is_active')
    .eq('user_id', userResult.user.id)
    .maybeSingle();

  if (adminError) {
    return jsonResponse(500, { error: 'Failed to verify admin authorization.' }, corsHeaders);
  }
  if (!adminRecord || !adminRecord.is_active) {
    return jsonResponse(
      403,
      { error: 'Access denied. Your account is not registered as an active HELPMORE GLOBAL admin.' },
      corsHeaders
    );
  }

  const adminUser = {
    id: adminRecord.user_id as string,
    email: adminRecord.email as string,
    role: adminRecord.role as string,
  };

  const subPath =
    event.path
      .replace(/^\/\.netlify\/functions\/admin/, '')
      .replace(/^\/api\/admin/, '') || '/';
  const qs = event.queryStringParameters || {};

  // GET /api/admin/me
  if (event.httpMethod === 'GET' && subPath === '/me') {
    return jsonResponse(200, { admin: adminUser }, corsHeaders);
  }

  // GET /api/admin/stats
  if (event.httpMethod === 'GET' && subPath === '/stats') {
    const { data: stats, error: statsErr } = await supabaseAdmin.rpc('get_applicant_stats');
    if (statsErr) {
      return jsonResponse(500, { error: 'Failed to load applicant statistics.' }, corsHeaders);
    }
    const { data: batches, error: batchErr } = await supabaseAdmin
      .from('selection_batches')
      .select(
        'id, cycle_code, batch_name, requested_count, selected_count, executed_by_email, notes, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(10);
    if (batchErr) {
      return jsonResponse(500, { error: 'Failed to load selection batch summary.' }, corsHeaders);
    }
    return jsonResponse(200, { stats, batches: batches ?? [] }, corsHeaders);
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
    const search = sanitizeSearchTerm(String(qs.search ?? ''));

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
      return jsonResponse(500, { error: 'Failed to query applicants.' }, corsHeaders);
    }
    return jsonResponse(
      200,
      { items: data ?? [], totalCount: count ?? 0, page, pageSize },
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
    const { data, error } = await supabaseAdmin
      .from('applicants')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      return jsonResponse(500, { error: 'Failed to fetch applicant details.' }, corsHeaders);
    }
    if (!data) {
      return jsonResponse(404, { error: 'Applicant record not found.' }, corsHeaders);
    }
    return jsonResponse(200, { applicant: data }, corsHeaders);
  }

  // PATCH /api/admin/applicants/:id/status
  const statusMatch = /^\/applicants\/([^/]+)\/status$/.exec(subPath);
  if (event.httpMethod === 'PATCH' && statusMatch) {
    const id = statusMatch[1];
    if (!isValidUuid(id)) {
      return jsonResponse(400, { error: 'Invalid applicant UUID.' }, corsHeaders);
    }
    const body = parseJsonBody(event) as { status?: string; reason?: string } | null;
    const nextStatus = body?.status;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';

    if (nextStatus !== 'disqualified' && nextStatus !== 'pending') {
      return jsonResponse(
        400,
        {
          error:
            'Admins may only mark ineligible records as disqualified or restore pending status.',
        },
        corsHeaders
      );
    }
    if (nextStatus === 'disqualified' && reason.length < 5) {
      return jsonResponse(
        400,
        { error: 'Provide a clear reason for disqualification.' },
        corsHeaders
      );
    }

    const { data: current, error: fetchErr } = await supabaseAdmin
      .from('applicants')
      .select('id, application_ref, status')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr || !current) {
      return jsonResponse(404, { error: 'Applicant not found.' }, corsHeaders);
    }
    if (current.status === 'selected') {
      return jsonResponse(
        409,
        { error: 'Selected applicants cannot have their status reverted here.' },
        corsHeaders
      );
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
      return jsonResponse(500, { error: 'Failed to update applicant status.' }, corsHeaders);
    }

    await supabaseAdmin.from('admin_audit_logs').insert({
      actor_id: adminUser.id,
      actor_email: adminUser.email,
      action: nextStatus === 'disqualified' ? 'APPLICANT_DISQUALIFIED' : 'APPLICANT_RESTORED_PENDING',
      metadata: {
        applicant_id: id,
        application_ref: current.application_ref,
        reason: reason || null,
      },
    });

    return jsonResponse(200, { applicant: updated }, corsHeaders);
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

    const { data, error } = await supabaseAdmin.rpc('select_random_applicants', {
      p_cycle_code: cycleCode,
      p_batch_name: batchName,
      p_actor_id: adminUser.id,
      p_actor_email: adminUser.email,
      p_notes: notes,
    });

    if (error) {
      const msg = error.message || 'Random selection failed.';
      const isConflict =
        msg.includes('already completed') || msg.includes('Insufficient eligible');
      return jsonResponse(isConflict ? 409 : 500, { error: msg }, corsHeaders);
    }

    return jsonResponse(200, { result: data }, corsHeaders);
  }

  // GET /api/admin/audit-history
  if (event.httpMethod === 'GET' && subPath === '/audit-history') {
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
      return jsonResponse(500, { error: 'Failed to load audit history.' }, corsHeaders);
    }
    return jsonResponse(200, { batches: batches ?? [], logs: logs ?? [] }, corsHeaders);
  }

  // GET /api/admin/export
  if (event.httpMethod === 'GET' && subPath === '/export') {
    const status = String(qs.status ?? 'all').trim();
    const choice = String(qs.choice ?? 'all').trim();
    const state = String(qs.state ?? 'all').trim();

    await supabaseAdmin.from('admin_audit_logs').insert({
      actor_id: adminUser.id,
      actor_email: adminUser.email,
      action: 'CSV_EXPORT_REQUESTED',
      metadata: { status, choice, state },
    });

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
    const lines: string[] = [headers.map(escapeCsvCell).join(',')];

    const chunkSize = 1000;
    let offset = 0;
    const maxExportRows = 25000;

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
      if (error || !data || data.length === 0) break;

      for (const row of data) {
        lines.push(
          [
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
            .join(',')
        );
      }
      if (data.length < chunkSize) break;
      offset += chunkSize;
    }

    return {
      statusCode: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="helpmore-global-applicants-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
      body: lines.join('\n') + '\n',
    };
  }

  return jsonResponse(404, { error: 'Admin endpoint not found.' }, corsHeaders);
}
