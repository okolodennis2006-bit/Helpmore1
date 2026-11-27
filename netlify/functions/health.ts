import {
  TURNSTILE_SECRET_KEY,
  VITE_TURNSTILE_SITE_KEY,
  diagnoseSupabaseError,
  getSupabaseAdmin,
  getSupabasePublicClient,
  isPublicInsertConfigured,
  isServerSupabaseConfigured,
  jsonResponse,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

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

  return jsonResponse(200, {
    ok: true,
    supabaseConfigured: configured,
    adminConfigured,
    schemaReady,
    schemaIssue,
    turnstileConfigured: Boolean(TURNSTILE_SECRET_KEY && VITE_TURNSTILE_SITE_KEY),
  });
}
