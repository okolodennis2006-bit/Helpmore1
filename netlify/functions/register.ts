import {
  insertApplicantIntoStore,
  validateRegistrationPayload,
} from '../../server/storeCore.ts';
import { jsonResponse, mutateStore, parseJsonBody } from './_shared.ts';

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const body = await parseJsonBody(req);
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
    const outcome = await mutateStore((snapshot) =>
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
