import { issueChallenge, jsonResponse, type NetlifyEvent, type NetlifyResponse } from './_shared';

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }
  return jsonResponse(200, issueChallenge());
}
