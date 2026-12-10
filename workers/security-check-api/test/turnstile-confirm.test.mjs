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
const postConfirm = (tok) => new Request("https://w.example/confirm", { method: "POST", body: new URLSearchParams({ t: tok }), headers: { "Content-Type": "application/x-www-form-urlencoded" } });

await t("GET / returns only {ok: true}; GET /health adds only the build commit", async () => {
  const root = await worker.fetch(new Request("https://w.example/"), baseEnv(), ctx());
  assert.equal(root.status, 200); assert.deepEqual(await root.json(), { ok: true });
  const health = await worker.fetch(new Request("https://w.example/health"), baseEnv(), ctx());
  assert.equal(health.status, 200); assert.deepEqual(await health.json(), { ok: true, sha: "unknown" });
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
  const page = await worker.fetch(new Request("https://w.example/confirm?t=" + link), env, ctx());
  assert.equal(page.status, 200); assert.match(await page.text(), /<form method="post" action="\/confirm">/, "GET shows the button");
  assert.equal(resultMails().length, 0, "GET sends nothing and uses no token (link scanners)");
  const c1 = ctx(); const ok = await worker.fetch(postConfirm(link), env, c1); await Promise.allSettled(c1.w);
  assert.equal(ok.status, 200); assert.equal(resultMails().length, 1, "result sent after the POST");
  const c2 = ctx(); const again = await worker.fetch(postConfirm(link), env, c2); await Promise.allSettled(c2.w);
  assert.equal(again.status, 404); assert.equal(resultMails().length, 1, "no second result email");
});

const LIVE_ENV = { DRY_RUN: "0", LIVE_FOR: "all", RESEND_API_KEY: "re_test_only" };

await t("one confirmation email per address per 24 hours: a repeat sends nothing, another address still gets one", async () => {
  calls.length = 0; const env = baseEnv(LIVE_ENV);
  await submit(env, body("limit@example.com", "good"));
  assert.equal(confirmMails().length, 1, "first submit sends one confirmation email");
  const again = await submit(env, body("limit@example.com", "good"));
  assert.equal(again.status, 200); assert.equal((await again.json()).emailStatus, "awaiting_confirmation");
  assert.equal(confirmMails().length, 1, "repeat within 24 hours sends no second confirmation email");
  await submit(env, body("other@example.com", "good"));
  assert.equal(confirmMails().length, 2, "a different address still gets its own confirmation email");
});

await t("the 24-hour limit key expires after 24 hours and holds no plaintext address", async () => {
  calls.length = 0; const env = baseEnv(LIVE_ENV);
  await submit(env, body("ttl@example.com", "good"));
  const keys = [...env.SC.m.keys()].filter((k) => k.startsWith("cfl:"));
  assert.equal(keys.length, 1, "one limit key per address");
  const left = env.SC.exp.get(keys[0]) - Math.floor(Date.now() / 1000);
  assert.ok(left > 86300 && left <= 86400, "expires in about 24 hours, got " + left + " s");
  assert.ok(!keys[0].includes("ttl@example.com") && !String(env.SC.m.get(keys[0])).includes("ttl@example.com"), "limit key and value hold no plaintext address");
});

await t("not a live address: no email to the visitor, no confirmation mail and no limit key; an allowlisted address gets the confirmation email", async () => {
  calls.length = 0;
  const env = baseEnv({ DRY_RUN: "0", LIVE_FOR: "allowlist", TEST_SEND_ALLOWLIST: "admin@anthonytoday.com", RESEND_API_KEY: "re_test_only" });
  const res = await submit(env, body("stranger@example.com", "good"));
  assert.equal(res.status, 200); assert.equal((await res.json()).emailStatus, "preview");
  const toVisitor = mails().filter((m) => [].concat(m.to || []).some((x) => String(x).includes("stranger@example.com")));
  assert.equal(toVisitor.length, 0, "no email to the non-allowlisted visitor");
  assert.equal(confirmMails().length, 0, "no confirmation mail to a non-allowlisted address");
  assert.equal([...env.SC.m.keys()].some((k) => k.startsWith("cfl:")), false, "no limit key for a non-live address");
  await submit(env, body("admin@anthonytoday.com", "good"));
  assert.equal(confirmMails().length, 1, "the allowlisted address gets one confirmation email");
});

console.log(results.n + " passed");
