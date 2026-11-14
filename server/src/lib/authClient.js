import { createClient } from '@supabase/supabase-js'

// IMPORTANT: sign-in must use a throwaway client for every request.
// Calling signInWithPassword on the shared service-role client makes it start acting as that user
// (and later queries would run with the wrong permissions).
export const authClient = () =>
  createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
