import {
  ACADEMIC_LEVELS,
  NIGERIAN_STATES,
  SUPPORT_CHOICES,
  isValidUuid,
  normalizeNigerianPhone,
} from '../../src/lib/nigerianData';
import {
  diagnoseSupabaseError,
  generateApplicationRef,
  getSupabaseAdmin,
  getSupabasePublicClient,
  jsonResponse,
  parseJsonBody,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const body = parseJsonBody(event);
  if (!body) {
    return jsonResponse(400, { error: 'Invalid request body.' });
  }

  // 1. Honeypot check
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return jsonResponse(400, { error: 'Automated submission rejected.' });
  }

  // 2. Validate all fields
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
    return jsonResponse(400, {
      error: 'Please correct the highlighted form fields.',
      fieldErrors,
    });
  }

  // 3. Confirm Supabase configuration
  const supabaseAdmin = getSupabaseAdmin();
  const supabasePublic = supabaseAdmin ? null : getSupabasePublicClient();

  if (!supabaseAdmin && !supabasePublic) {
    return jsonResponse(503, {
      error:
        'Registration database is not connected yet. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) in Netlify Environment Variables.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  if (!supabaseAdmin && supabasePublic) {
    // Public RLS INSERT-only mode (anon key cannot SELECT from applicants)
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
        return jsonResponse(201, {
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
      }

      if (error.code === '23505') {
        const msg = `${error.message} ${error.details ?? ''}`;
        if (msg.includes('application_ref')) continue;
        if (msg.includes('idempotency_key')) {
          return jsonResponse(200, {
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
        }
        return jsonResponse(409, {
          error:
            'An application using this phone number or WhatsApp number is already registered. Only one submission per student is permitted.',
          code: 'DUPLICATE_APPLICANT',
        });
      }

      const diag = diagnoseSupabaseError(error);
      return jsonResponse(diag.status, { error: diag.message });
    }

    return jsonResponse(500, { error: 'Could not allocate a unique application reference.' });
  }

  const adminClient = supabaseAdmin!;

  // 4. Idempotency check
  const { data: existingIdempotent, error: idempError } = await adminClient
    .from('applicants')
    .select('application_ref, full_name, school, choice, status, created_at')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (idempError) {
    const diag = diagnoseSupabaseError(idempError);
    return jsonResponse(diag.status, { error: diag.message });
  }

  if (existingIdempotent) {
    return jsonResponse(200, {
      confirmed: true,
      idempotentReplay: true,
      applicant: existingIdempotent,
    });
  }

  // 5. Insert into PostgreSQL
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
      if (msg.includes('application_ref')) continue;
      if (msg.includes('idempotency_key')) {
        const { data: raceRow } = await adminClient
          .from('applicants')
          .select('application_ref, full_name, school, choice, status, created_at')
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();
        if (raceRow) {
          return jsonResponse(200, {
            confirmed: true,
            idempotentReplay: true,
            applicant: raceRow,
          });
        }
      }
      return jsonResponse(409, {
        error:
          'An application using this phone number or WhatsApp number is already registered. Only one submission per student is permitted.',
        code: 'DUPLICATE_APPLICANT',
      });
    }

    const diag = diagnoseSupabaseError(error);
    return jsonResponse(diag.status, { error: diag.message });
  }

  if (!insertedRecord) {
    return jsonResponse(500, { error: 'Could not allocate a unique application reference.' });
  }

  return jsonResponse(201, {
    confirmed: true,
    idempotentReplay: false,
    applicant: insertedRecord,
  });
}
