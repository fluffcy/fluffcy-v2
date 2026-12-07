"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Supabase client in the browser (used for direct photo / ID uploads to Storage). */
export function createBrowserSupabase() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
