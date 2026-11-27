import {
  TURNSTILE_SECRET_KEY,
  VITE_TURNSTILE_SITE_KEY,
  diagnoseSupabaseError,
  getSupabaseAdmin,
  isServerSupabaseConfigured,
  jsonResponse,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const configured = isServerSupabaseConfigured();
  let schemaReady = false;
  let schemaIssue: string | null = null;

  if (configured) {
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
  }

  return jsonResponse(200, {
    ok: true,
    supabaseConfigured: configured,
    schemaReady,
    schemaIssue,
    turnstileConfigured: Boolean(TURNSTILE_SECRET_KEY && VITE_TURNSTILE_SITE_KEY),
  });
}
