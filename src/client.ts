import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, processLock } from '@supabase/supabase-js';

// Split long sessions to respect native secure-storage value sizes.
const storage = {
  async getItem(key: string) {
    if (Platform.OS === 'web')
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    const count = Number((await SecureStore.getItemAsync(`${key}.count`)) || 0);
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)),
    );
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    const previous = Number((await SecureStore.getItemAsync(`${key}.count`)) || 0);
    const chunks = value.match(/[\s\S]{1,1500}/g) || [''];
    for (let i = 0; i < chunks.length; i++)
      await SecureStore.setItemAsync(`${key}.${i}`, chunks[i]);
    await SecureStore.setItemAsync(`${key}.count`, String(chunks.length));
    for (let i = chunks.length; i < previous; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(key: string) {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      return;
    }
    const count = Number((await SecureStore.getItemAsync(`${key}.count`)) || 0);
    await SecureStore.deleteItemAsync(`${key}.count`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
};
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key);
export const supabase = configured
  ? createClient(url!, key!, {
      auth: {
        storage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        lock: processLock,
      },
    })
  : null;
if (Platform.OS !== 'web' && supabase)
  AppState.addEventListener('change', (state) =>
    state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
  );
export async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('서버 연결 설정이 필요합니다.');
  const { data, error } = await supabase.functions.invoke('readloop', {
    body: { action, ...payload },
  });
  if (error) {
    let message = '요청을 처리하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.';
    try {
      const body = await error.context?.json();
      if (body?.error) message = body.error;
    } catch {}
    throw new Error(message);
  }
  return data as T;
}
