import {
  isAdminAuthRequired,
  jsonResponse,
  type NetlifyEvent,
  type NetlifyResponse,
} from './_shared.ts';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  return jsonResponse(200, {
    ok: true,
    storageReady: true,
    adminAuthRequired: isAdminAuthRequired(),
  });
}
