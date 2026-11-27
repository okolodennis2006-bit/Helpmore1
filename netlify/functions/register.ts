import {
  insertApplicantIntoStore,
  validateRegistrationPayload,
} from '../../server/storeCore.ts';
import {
  jsonResponse,
  mutateStore,
  parseJsonBody,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared.ts';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const body = parseJsonBody(event);
  if (!body) {
    return jsonResponse(400, { error: 'Invalid request body.' });
  }

  const validation = validateRegistrationPayload(body);
  if (!validation.ok) {
    return jsonResponse(400, {
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    });
  }

  try {
    const outcome = await mutateStore(event, (snapshot) =>
      insertApplicantIntoStore(snapshot, validation.input)
    );

    if (!outcome.confirmed) {
      return jsonResponse(outcome.status, {
        error: outcome.error,
        code: outcome.code,
      });
    }

    return jsonResponse(outcome.status, {
      confirmed: true,
      idempotentReplay: outcome.idempotentReplay,
      applicant: outcome.applicant,
    });
  } catch (err) {
    return jsonResponse(500, {
      error: err instanceof Error ? err.message : 'Could not save application. Please try again.',
    });
  }
}
