import { tabAuth } from './courierSession'
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://rhnneobuitxslswfbjaj.supabase.co';

function resolveValidSupabaseUrl(rawValue: unknown): string {
  const cleaned = String(rawValue || '')
    .trim()
    .replace(/^["']|["']$/g, '');

  if (!cleaned) {
    return DEFAULT_SUPABASE_URL;
  }

  const candidate =
    !/^https?:\/\//i.test(cleaned) && cleaned.includes('.supabase.co')
      ? `https://${cleaned}`
      : cleaned;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to the configured project URL if env value is malformed
  }

  return DEFAULT_SUPABASE_URL;
}

export const SUPABASE_URL = resolveValidSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);

const rawAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '')
  .trim()
  .replace(/^["']|["']$/g, '');

function createSafeSupabaseClient(url: string, anonKey: string): SupabaseClient | null {
  if (!url || !anonKey) return null;
  try {
    return createClient(url, anonKey, {
      auth: {
        // Independent authentication per tab, including Supabase's auth broadcast channel.
        persistSession: location.pathname === '/painel/',
        storage: tabAuth,
        storageKey: 'mg-panel-'+Math.random().toString(36).slice(2),
        detectSessionInUrl: false,
        autoRefreshToken: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch (err) {
    console.warn('Supabase initialization skipped due to invalid configuration:', err);
    return null;
  }
}

export const supabase: SupabaseClient | null = createSafeSupabaseClient(SUPABASE_URL, rawAnonKey);
export const isSupabaseConfigured = Boolean(supabase);

if (!supabase) {
  throw new Error('Configuração Supabase ausente ou inválida.');
}
