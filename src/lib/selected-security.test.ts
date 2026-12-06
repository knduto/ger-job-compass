import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { createLoginChallenge, hashChallenge, hashCode, consumeLoginCode } from "./login-challenge.server";
import { ownActiveKeywords, requireOwnedSyncRun } from "./sync-access.server";
import { IT_BERUFSFELDER } from "./it-fields";

// Invoke the real handler bodies with authenticated test contexts; no RPC transport mocking.
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = {
    middleware: () => builder,
    inputValidator: () => builder,
    handler: (handler: unknown) => handler,
  };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./ba-api.server", () => ({ searchJobs: vi.fn(async () => ({ ergebnisliste: [], maxErgebnisse: 0 })), politeDelay: vi.fn() }));
const mail = vi.hoisted(() => ({ send: vi.fn(async () => ({ sent: true })) }));
vi.mock("@lovable.dev/email-js", () => ({ sendLovableEmail: mail.send }));
import * as sync from "./sync.functions";
import { requestLoginCode, verifyLoginCode } from "./mfa.functions";

type Context = { supabase: SupabaseClient<Database>; userId: string };
type Handler = (args: { data?: unknown; context?: Context }) => Promise<any>;
const call = (fn: unknown, context: Context | undefined, data?: unknown) =>
  (fn as Handler)({ ...(context ? { context } : {}), ...(data === undefined ? {} : { data }) });

function client(key: string) {
  const url = process.env["SUPABASE_URL"];
  if (!url || !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) throw new Error("Tests require the isolated local backend");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}
function required(name: string) { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
const admin = client(required("SUPABASE_SERVICE_ROLE_KEY"));
const users: string[] = [];
const runIds: string[] = [];
let a: Context;
let b: Context;
let loginEmail: string;
let loginPassword: string;
const suffix = crypto.randomUUID();
const termA = `owner-A-${suffix}`;
const termB = `owner-B-${suffix}`;
async function ok<T extends { error: unknown }>(result: T) { expect(result.error).toBeNull(); return result; }
async function run(trigger: "manual" | "city", ownerId?: string) {
  const result = await ok(await admin.from("sync_runs").insert({ trigger, ...(ownerId ? { owner_id: ownerId } : {}), keywords_total: 2 }).select("id").single());
  if (!result.data) throw new Error("Run missing");
  runIds.push(result.data.id);
  return result.data.id;
}
async function role(context: Context) { await ok(await admin.from("user_roles").insert({ user_id: context.userId, role: "admin" })); }
async function account(label: string): Promise<Context> {
  const email = `security-${label}-${suffix}@example.invalid`;
  const password = crypto.randomUUID();
  const result = await ok(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  if (!result.data.user) throw new Error("Test account missing");
  users.push(result.data.user.id);
  const supabase = client(required("SUPABASE_PUBLISHABLE_KEY"));
  await ok(await supabase.auth.signInWithPassword({ email, password }));
  if (label === "a") { loginEmail = email; loginPassword = password; }
  return { supabase, userId: result.data.user.id };
}
async function codeRow(attempts = 0) {
  const proof = createLoginChallenge();
  const result = await ok(await admin.from("login_codes").insert({ user_id: a.userId, code_hash: hashCode("123456", a.userId), challenge_hash: proof.challengeHash, attempts, expires_at: new Date(Date.now() + 600_000).toISOString() }).select().single());
  if (!result.data) throw new Error("Code missing");
  return { ...proof, row: result.data };
}

beforeAll(async () => {
  a = await account("a"); b = await account("b"); await role(a);
  await ok(await admin.from("search_keywords").insert([
    { term: termA, user_id: a.userId, active: true }, { term: termB, user_id: b.userId, active: true },
  ]));
}, 20_000);
afterAll(async () => {
  if (runIds.length) await admin.from("sync_runs").delete().in("id", runIds);
  for (const id of users) { await admin.from("search_keywords").delete().eq("user_id", id); await admin.auth.admin.deleteUser(id); }
});

describe("selected refresh findings", () => {
  it("reads only A's active terms through RLS and explicit owner scope", async () => {
    expect(await ownActiveKeywords(a)).toEqual([termA]); expect(await ownActiveKeywords(b)).toEqual([termB]);
  });
  it("manual start returns precisely A's keywords and exact count", async () => {
    const result = await call(sync.startSyncRun, a); runIds.push(result.runId);
    expect(result.keywords).toEqual([termA]);
    const row = await ok(await admin.from("sync_runs").select("owner_id,keywords_total").eq("id", result.runId).single());
    expect(row.data).toEqual({ owner_id: a.userId, keywords_total: 1 });
  });
  it("city keyword start never returns B's term and counts its actual steps", async () => {
    const result = await call(sync.startCityRun, a, { mode: "keywords" }); runIds.push(result.runId);
    expect(result.steps).toEqual(IT_BERUFSFELDER.map((field) => ({ keyword: termA, field })));
    const row = await ok(await admin.from("sync_runs").select("owner_id,keywords_total").eq("id", result.runId).single());
    expect(row.data).toEqual({ owner_id: a.userId, keywords_total: IT_BERUFSFELDER.length });
  });
  it("non-admin B cannot start either privileged refresh", async () => {
    await expect(call(sync.startSyncRun, b)).rejects.toThrow("Keine Berechtigung");
    await expect(call(sync.startCityRun, b, { mode: "all" })).rejects.toThrow("Keine Berechtigung");
    // Neither client can promote itself or edit roles.
    const promotion = await b.supabase.from("user_roles").insert({ user_id: b.userId, role: "admin" });
    expect(promotion.error).not.toBeNull();
  });
  it("admin B cannot step/finish/abandon A's runs; ownerless runs fail closed", async () => {
    await role(b);
    const manual = await run("manual", a.userId); const city = await run("city", a.userId);
    const ownerless = await run("city");
    const before = await admin.from("sync_runs").select("*").in("id", [manual, city, ownerless]).order("id");
    for (const [fn, data] of [
      [sync.syncOneKeyword, { runId: manual, keyword: termA, startedAt: new Date().toISOString() }],
      [sync.finishSyncRun, { runId: manual }],
      [sync.cityRunStep, { runId: city, keyword: termA, field: IT_BERUFSFELDER[0], city: "Leipzig", radiusKm: 0, startedAt: new Date().toISOString() }],
      [sync.finishCityRun, { runId: city, fetched: 0, newCount: 0, updated: 0 }],
      [sync.abandonCityRun, { runId: city, reason: "not mine" }],
      [sync.abandonCityRun, { runId: ownerless, reason: "no owner" }],
    ]) await expect(call(fn, b, data)).rejects.toThrow("Keine Berechtigung");
    const after = await admin.from("sync_runs").select("*").in("id", [manual, city, ownerless]).order("id");
    expect(after.data).toEqual(before.data);
  });
  it("rejects wrong run type and completed runs", async () => {
    const id = await run("city", a.userId);
    await expect(requireOwnedSyncRun(a, id, "manual")).rejects.toThrow();
    await call(sync.abandonCityRun, a, { runId: id, reason: "test complete" });
    await expect(requireOwnedSyncRun(a, id, "city")).rejects.toThrow();
  });
  it("owner admin can start, step and finish a city run without invented jobs", async () => {
    const result = await call(sync.startCityRun, a, { mode: "all" }); runIds.push(result.runId);
    for (const field of IT_BERUFSFELDER) {
      const step = await call(sync.cityRunStep, a, { runId: result.runId, keyword: null, field, city: "Leipzig", radiusKm: 0, startedAt: "untrusted" });
      expect(step.fetched).toBe(0);
    }
    expect(await call(sync.finishCityRun, a, { runId: result.runId, fetched: 0, newCount: 0, updated: 0 })).toEqual({ status: "success" });
  });
});

describe("password-issued challenge and atomic consume", () => {
  it("missing or guessed challenge produces zero victim writes", async () => {
    const proof = await codeRow();
    for (const challenge of [undefined, "bad", "0".repeat(64)]) await expect(consumeLoginCode(admin, challenge, "123456")).rejects.toThrow("ungültig");
    await expect(call(verifyLoginCode, undefined, { email: loginEmail, code: "123456" })).rejects.toThrow("ungültig");
    const after = await ok(await admin.from("login_codes").select("*").eq("id", proof.row.id).single());
    expect(after.data).toEqual(proof.row);
  });
  it("legitimate challenge retains five guesses and never echoes remaining counts", async () => {
    const proof = await codeRow();
    for (let i = 0; i < 5; i++) await expect(consumeLoginCode(admin, proof.challenge, "654321")).rejects.toThrow("Der Code ist ungültig oder abgelaufen.");
    const after = await ok(await admin.from("login_codes").select("attempts,consumed_at").eq("id", proof.row.id).single());
    expect(after.data?.attempts).toBe(5); expect(after.data?.consumed_at).not.toBeNull();
    await expect(consumeLoginCode(admin, proof.challenge, "123456")).rejects.toThrow();
  });
  it("correct challenge/code consumes once; duplicate consumption denied", async () => {
    const proof = await codeRow();
    expect(await consumeLoginCode(admin, proof.challenge, "123456")).toBe(a.userId);
    await expect(consumeLoginCode(admin, proof.challenge, "123456")).rejects.toThrow();
  });
  it("expired challenge leaves attempts and consumption unchanged", async () => {
    const proof = await codeRow();
    await ok(await admin.from("login_codes").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", proof.row.id));
    const before = await ok(await admin.from("login_codes").select("*").eq("id", proof.row.id).single());
    await expect(consumeLoginCode(admin, proof.challenge, "123456")).rejects.toThrow();
    const after = await ok(await admin.from("login_codes").select("*").eq("id", proof.row.id).single());
    expect(after.data).toEqual(before.data);
  });
  it("concurrent wrong codes cannot lose increments or bypass five guesses", async () => {
    const proof = await codeRow();
    const attempts = await Promise.allSettled(Array.from({ length: 8 }, () => consumeLoginCode(admin, proof.challenge, "654321")));
    expect(attempts.every((result) => result.status === "rejected")).toBe(true);
    const after = await ok(await admin.from("login_codes").select("attempts,consumed_at").eq("id", proof.row.id).single());
    expect(after.data?.attempts).toBe(5);
    expect(after.data?.consumed_at).not.toBeNull();
  });
  it("simultaneous verifications can issue only one login token", async () => {
    const proof = await codeRow();
    const results = await Promise.allSettled([
      call(verifyLoginCode, undefined, { challenge: proof.challenge, code: "123456" }),
      call(verifyLoginCode, undefined, { challenge: proof.challenge, code: "123456" }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const success = results.find((result) => result.status === "fulfilled");
    expect(success?.status === "fulfilled" && typeof success.value.tokenHash === "string").toBe(true);
    if (success?.status !== "fulfilled") throw new Error("No successful verification");
    const signedIn = client(required("SUPABASE_PUBLISHABLE_KEY"));
    await ok(await signedIn.auth.verifyOtp({ type: "email", token_hash: success.value.tokenHash }));
    const user = await ok(await signedIn.auth.getUser());
    expect(user.data.user?.id).toBe(a.userId);
  });
  it("password step alone issues a 32-byte challenge stored only hashed; email transport is stubbed", async () => {
    mail.send.mockClear();
    await expect(call(requestLoginCode, undefined, { email: loginEmail, password: "wrong-password" })).rejects.toThrow();
    expect(mail.send).not.toHaveBeenCalled();
    // Clear only this test account's codes to avoid legitimate resend cooldown.
    await admin.from("login_codes").delete().eq("user_id", a.userId);
    const response = await call(requestLoginCode, undefined, { email: loginEmail, password: loginPassword });
    expect(response.challenge).toMatch(/^[a-f0-9]{64}$/);
    const row = await ok(await admin.from("login_codes").select("challenge_hash,expires_at").eq("user_id", a.userId).single());
    expect(row.data?.challenge_hash).toBe(hashChallenge(response.challenge));
    expect(new Date(response.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(600_000);
    expect(new Date(response.expiresAt).getTime() - Date.now()).toBeGreaterThan(590_000);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });
  it("ordinary users cannot execute consume or write login codes", async () => {
    const result = await b.supabase.rpc("consume_login_challenge", { p_challenge_hash: "0".repeat(64), p_code_hash: "x" });
    expect(result.error).not.toBeNull();
    const insert = await b.supabase.from("login_codes").insert({ user_id: b.userId, code_hash: "x", expires_at: new Date().toISOString() });
    expect(insert.error).not.toBeNull();
  });
});
