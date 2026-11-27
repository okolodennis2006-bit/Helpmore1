import { isAdminAuthRequired, jsonResponse } from './_shared.ts';

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  return jsonResponse(200, {
    ok: true,
    storageReady: true,
    adminAuthRequired: isAdminAuthRequired(),
  });
}
