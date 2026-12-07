import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Anonymous Supabase client (no cookies): sees only what any visitor may see, so results can be cached. */
export function createPublicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
