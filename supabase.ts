import { createClient } from '@supabase/supabase-js';

// Anon key only. It is public by design; Row Level Security (supabase/schema.sql)
// decides what each visitor / logged-in user may read or write.
// The service_role key must NEVER be used in this app.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseReady = Boolean(url && anon && !url.includes('YOUR-PROJECT'));
export const supabase = supabaseReady ? createClient(url!, anon!) : null;
