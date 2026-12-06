import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://pobzqfaelmyposmweheh.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_7sg6GwSiiPSOTF9oHaApEw_5w5l8DJF';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});