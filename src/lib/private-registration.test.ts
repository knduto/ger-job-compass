import { describe, expect, it } from "vitest";
import { loadEnv } from "vite";

// Integration checks against the configured Cloud project; no secrets are logged.
const env = loadEnv("test", process.cwd(), "VITE_");
const url = env["VITE_SUPABASE_URL"];
const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];

function authConfig() {
  if (!url || !key) throw new Error("Cloud test configuration is required");
  return { url: url.replace(/\/$/, ""), key };
}

describe("private portal registration", () => {
  it("disables public account registration", async () => {
    const config = authConfig();
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.key },
    });
    expect(response.ok).toBe(true);
    const settings = await response.json();
    expect(settings.disable_signup).toBe(true);
  }, 15_000);

  it("rejects direct registration even without using the website", async () => {
    const config = authConfig();
    // Verify the guard before attempting signup, so a failed guard never
    // creates an account or sends an email during this regression check.
    const settingsResponse = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.key },
    });
    expect(settingsResponse.ok).toBe(true);
    const settings = await settingsResponse.json();
    expect(settings.disable_signup).toBe(true);
    const response = await fetch(`${config.url}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `registration-check-${crypto.randomUUID()}@example.invalid`,
        password: crypto.randomUUID(),
      }),
    });
    expect(response.ok).toBe(false);
    const result = await response.json();
    expect(result.error_code).toBe("signup_disabled");
  }, 15_000);
});