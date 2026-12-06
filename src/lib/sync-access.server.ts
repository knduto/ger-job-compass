import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SyncContext = { supabase: SupabaseClient<Database>; userId: string };
const DENIED = "Keine Berechtigung für diesen Abruf.";

/** Always called with the authenticated RLS client, before loading privileged clients. */
export async function requireSyncAdministrator(context: SyncContext) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error(DENIED);
}

export async function ownActiveKeywords(context: SyncContext) {
  const { data, error } = await context.supabase.from("search_keywords")
    .select("term").eq("user_id", context.userId).eq("active", true).order("term");
  if (error) throw new Error("Suchbegriffe konnten nicht geladen werden.");
  return (data ?? []).map((row) => row.term);
}

export async function requireOwnedSyncRun(context: SyncContext, runId: string, trigger: "manual" | "city") {
  await requireSyncAdministrator(context);
  const { data, error } = await context.supabase.from("sync_runs")
    .select("id,owner_id,trigger,status,started_at").eq("id", runId)
    .eq("owner_id", context.userId).eq("trigger", trigger).maybeSingle();
  // Explicit re-checks also fail closed if policies or mocks ever become broader.
  if (error || !data || data.owner_id !== context.userId || data.trigger !== trigger || data.status !== "running") {
    throw new Error(DENIED);
  }
  return data;
}