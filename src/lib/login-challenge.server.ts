import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const GENERIC_CODE_ERROR = "Der Code ist ungültig oder abgelaufen.";
export function hashChallenge(challenge: string) {
  return createHash("sha256").update(challenge).digest("hex");
}
export function createLoginChallenge() {
  const challenge = randomBytes(32).toString("hex");
  return { challenge, challengeHash: hashChallenge(challenge) };
}
export function hashCode(code: string, userId: string) {
  return createHash("sha256").update(`${code}:${userId}`).digest("hex");
}

/** Only the password-issued challenge selects a row; email/code alone cannot mutate anything. */
export async function consumeLoginCode(admin: SupabaseClient<Database>, challenge: string | undefined, code: string) {
  if (!challenge || !/^[a-f0-9]{64}$/.test(challenge)) throw new Error(GENERIC_CODE_ERROR);
  const challengeHash = hashChallenge(challenge);
  const { data: row, error } = await admin.from("login_codes").select("user_id")
    .eq("challenge_hash", challengeHash).is("consumed_at", null)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !row) throw new Error(GENERIC_CODE_ERROR);
  const { data: userId, error: consumeError } = await admin.rpc("consume_login_challenge", {
    p_challenge_hash: challengeHash, p_code_hash: hashCode(code, row.user_id),
  });
  if (consumeError || !userId || userId !== row.user_id) throw new Error(GENERIC_CODE_ERROR);
  return userId;
}