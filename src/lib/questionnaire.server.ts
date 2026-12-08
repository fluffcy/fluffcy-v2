import "server-only";
import type { createClient } from "@/lib/supabase/server";

/** Carers need the questionnaire; vets don't; imported Sharetribe carers already passed verification. */
export async function questionnaireDone(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<boolean | null> {
  const { data: p } = await supabase.from("profiles").select("role, sharetribe_user_id").eq("id", userId).single();
  if (!p || p.role !== "carer") return null;
  if (p.sharetribe_user_id) return true;
  const { data } = await supabase.from("carer_questionnaires").select("user_id").eq("user_id", userId).maybeSingle();
  return !!data;
}
