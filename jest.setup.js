// Runs before every test file. src/lib/supabase.ts throws at import time if
// these are missing (a real safeguard for the running app, which reads them
// from .env.local via Metro) - tests never talk to a real Supabase project,
// but modules that import supabase.ts just to re-export unrelated pure
// functions still trigger that check, so it needs *some* value here.
process.env.EXPO_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
