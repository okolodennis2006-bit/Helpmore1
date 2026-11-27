import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function normalizeUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^['"]|['"]$/g, '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // fall through
  }
  return cleaned;
}

const supabaseUrl = normalizeUrl(import.meta.env.VITE_SUPABASE_URL ?? '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '')
  .trim()
  .replace(/^['"]|['"]$/g, '')
  .trim();

export function isSupabaseClientConfigured(): boolean {
  return (
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('YOUR_PROJECT') &&
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.includes('YOUR_ANON_KEY')
  );
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}
