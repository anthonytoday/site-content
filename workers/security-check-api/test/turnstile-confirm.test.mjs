// Containment and gate tests: bare / and /health, Turnstile required on /submit (403), one-click confirm before any result email.
// Run: ESBUILD=<path to esbuild> node test/turnstile-confirm.test.mjs  (no network: fetch is stubbed in harness.mjs)
import assert from "node:assert/strict";
import data from "../src/quiz-data.json" with { type: "json" };
import { worker, baseEnv, calls, ctx, t, results } from "./harness.mjs";

const body = (email, token) => ({ name: "Jo", company: "Co", email, team_size: "5-10", role: "owner", plan: data.profile.plan[0].value,
  country: data.profile.country[0].value ?? data.profile.country[0], consent: true, answers: Object.fromEntries(data.questions.map((q) => [q.id, "B"])),
  ...(token === undefined ? {} : { "cf-turnstile-response": token }) });
const submit = async (env, b) => { const c = ctx(); const res = await worker.fetch(new Request("https://w.example/submit", { method: "POST", body: JSON.stringify(b), headers: { "Content-Type": "application/json", Origin: "https://www.anthonytoday.com", "CF-Connecting-IP": "9.9.9.9" } }), env, c); await Promise.allSettled(c.w); return res; };
const mails = () => calls.filter((c) => c.url === "https://api.resend.com/emails").map((c) => JSON.parse(c.body));
const resultMails = () => mails().filter((m) => m.tags?.some((x) => x.value === "security_check_result"));
const confirmMails = () => mails().filter((m) => m.tags?.some((x) => x.value === "security_check_confirm"));

await t("GET / and GET /health return only {ok: true}", async () => {
  for (const p of ["/", "/health"]) {
    const res = await worker.fetch(new Request("https://w.example" + p), baseEnv(), ctx());
    assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true }, p);
  }
});

await t("/submit without a Turnstile token is 403 and sends nothing", async () => {
  calls.length = 0; const env = baseEnv();
  const res = await submit(env, body("anon@example.com", undefined));
  assert.equal(res.status, 403); assert.equal((await res.json()).error, "turnstile_failed");
  assert.equal(mails().length, 0); assert.equal(calls.some((c) => /siteverify/.test(c.url)), false);
});

await t("/submit with a token Turnstile rejects is 403", async () => {
  calls.length = 0; const env = baseEnv();
  const res = await submit(env, body("bot@example.com", "bad"));
  assert.equal(res.status, 403); assert.equal(mails().length, 0);
});

await t("/submit fails closed when TURNSTILE_SECRET is not configured", async () => {
  calls.length = 0; const env = baseEnv({ TURNSTILE_SECRET: undefined });
  const res = await submit(env, body("nosecret@example.com", "good"));
  assert.equal(res.status, 403); assert.equal(mails().length, 0);
});

await t("a verified submit sends only the confirmation link, not the results", async () => {
  calls.length = 0; const env = baseEnv({ DRY_RUN: "0", LIVE_FOR: "all", RESEND_API_KEY: "re_test_only" });
  const res = await submit(env, body("new@example.com", "good"));
  assert.equal(res.status, 200); const j = await res.json();
  assert.equal(j.emailStatus, "awaiting_confirmation");
  assert.equal(confirmMails().length, 1, "one confirmation email");
  assert.equal(resultMails().length, 0, "no result email before the click");
  assert.match(confirmMails()[0].text, /\/confirm\?t=[A-Za-z0-9_-]{32}/);
});

await t("confirm link: bad token 400, valid click sends the result once, reuse 404 and no second email", async () => {
  calls.length = 0; const env = baseEnv({ DRY_RUN: "0", LIVE_FOR: "all", RESEND_API_KEY: "re_test_only" });
  await submit(env, body("click@example.com", "good"));
  const bad = await worker.fetch(new Request("https://w.example/confirm?t=short"), env, ctx());
  assert.equal(bad.status, 400);
  const link = confirmMails()[0].text.match(/\/confirm\?t=([A-Za-z0-9_-]+)/)[1];
  const c1 = ctx(); const ok = await worker.fetch(new Request("https://w.example/confirm?t=" + link), env, c1); await Promise.allSettled(c1.w);
  assert.equal(ok.status, 200); assert.equal(resultMails().length, 1, "result sent after the click");
  const c2 = ctx(); const again = await worker.fetch(new Request("https://w.example/confirm?t=" + link), env, c2); await Promise.allSettled(c2.w);
  assert.equal(again.status, 404); assert.equal(resultMails().length, 1, "no second result email");
});

console.log(results.n + " passed");
