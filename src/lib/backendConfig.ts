/**
 * ============================================================================
 * WHERE TO CHANGE DATABASE SETTINGS (Firebase <-> Supabase)
 * ============================================================================
 * Option A (Recommended for Vercel):
 *   Set these Environment Variables in Vercel Project Settings -> Environment Variables
 *   (or in your local `.env` file):
 *     VITE_DB_PROVIDER=supabase
 *     VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
 *     VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
 *
 * Option B (Direct Code Edit):
 *   Update the fallback constants below (`MANUAL_DB_PROVIDER`, `MANUAL_SUPABASE_URL`,
 *   `MANUAL_SUPABASE_ANON_KEY`) before running `npm run build` or pushing to Vercel.
 * ============================================================================
 */

export type DatabaseProvider = 'firebase' | 'supabase';

const MANUAL_DB_PROVIDER: DatabaseProvider | 'auto' = 'supabase';
const MANUAL_SUPABASE_URL = 'https://rwfifslmkycfbowoowuv.supabase.co';
const MANUAL_SUPABASE_ANON_KEY = 'sb_publishable_Y03Cfi2rakPZLcNpRJL4OQ_cr7Vwt_4';

const envProvider = (import.meta.env.VITE_DB_PROVIDER as string | undefined)?.trim().toLowerCase();
export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || MANUAL_SUPABASE_URL;
export const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || MANUAL_SUPABASE_ANON_KEY;

export function hasValidSupabaseCredentials(): boolean {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT_ID') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
  );
}

export function getActiveDbProvider(): DatabaseProvider {
  if (MANUAL_DB_PROVIDER === 'supabase' || envProvider === 'supabase') {
    return 'supabase';
  }
  if (MANUAL_DB_PROVIDER === 'firebase' || envProvider === 'firebase') {
    return 'firebase';
  }
  return hasValidSupabaseCredentials() ? 'supabase' : 'firebase';
}

export function isSupabaseMode(): boolean {
  return getActiveDbProvider() === 'supabase';
}
