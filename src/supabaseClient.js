import { createClient } from '@supabase/supabase-js';

// Replace these values with your Supabase project credentials if needed
const SUPABASE_URL = 'https://utbfokrqojltzrylefju.supabase.co/rest/v1/';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_7zYQfZ_44JlbM4fEmlad9Q_ycZmXxqF';

// @supabase/supabase-js expects the base project URL (without /rest/v1/)
const supabaseProjectUrl = SUPABASE_URL.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');

export const supabase = createClient(supabaseProjectUrl, SUPABASE_PUBLIC_KEY);

export default supabase;
