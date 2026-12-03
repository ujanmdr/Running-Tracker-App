import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from './config';
import { createDemoClient } from './demo';

// No keys in .env -> demo mode: a fake client with sample data (see demo.ts).
export const supabase: SupabaseClient<any> = !isConfigured
  ? (createDemoClient() as unknown as SupabaseClient<any>)
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function logoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from('squad-logos').getPublicUrl(path).data.publicUrl;
}
