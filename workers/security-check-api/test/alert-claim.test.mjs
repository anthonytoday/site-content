// Admin alert outcome (Fix 1) and the confirm claim before the Notion steps (Fix 2).
// Run: ESBUILD=<path to esbuild> node test/alert-claim.test.mjs  (no network: fetch is stubbed here and in harness.mjs)
import assert from "node:assert/strict";
import data from "../src/quiz-data.json" with { type: "json" };
import { worker, baseEnv, calls, ctx, t, results } from "./harness.mjs";

const SB_MINT = "https://xhstusuitatvuwznpvca.supabase.co/functions/v1/cc-hooks/mint";
const SB_UNSUB = "https://xhstusuitatvuwznpvca.supabase.co/functions/v1/unsub";
const SB_TOKEN = "sharedtokenabcdefghijklm"; // 24 characters: the shape the Worker accepts
const LIVE = { DRY_RUN: "0", LIVE_FOR: "all", RESEND_API_KEY: "re_test_only", UNSUB_MINT_URL: SB_MINT, UNSUB_MINT_TOKEN: "mint_test_only",
  NOTION_TOKEN: "ntn_test_only", NOTION_RESULTS_PARENT_ID: "parent_test_only", NOTION_CRM_DB_ID: "crm_test_only" };

// Stubs over the harness fetch. Resend: a repeat Idempotency-Key sends nothing new; failFlow makes one flow return 500.
// Shared unsubscribe service: mint returns a token; the status check returns sharedDone. Everything else goes to the harness stub,
// so Notion calls are recorded in `calls`.
const harnessFetch = globalThis.fetch;
let accepted = [], seq = 0, byKey = new Map(), failFlow = null, sharedDone = false;
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === SB_MINT) return json({ token: SB_TOKEN });
  if (u.startsWith(SB_UNSUB)) return json({ ok: true, done: sharedDone });
  if (u !== "https://api.resend.com/emails") return harnessFetch(url, init);
  const b = JSON.parse(String(init.body));
  const flow = b.tags?.find((x) => x.name === "flow")?.value ?? "";
  const key = init.headers?.["Idempotency-Key"] ?? "";
  if (flow === failFlow) return json({ message: "boom" }, 500);
  if (byKey.has(key)) return json({ id: byKey.get(key) }, 200);
  const id = "re_" + ++seq; byKey.set(key, id);
  accepted.push({ key, flow, text: b.text ?? "" });
  return json({ id }, 200);
};

const reset = () => { accepted = []; calls.length = 0; };
const body = (email) => ({ name: "Jo", company: "Co", email, team_size: "5-10", role: "owner", plan: data.profile.plan[0].value,
  country: data.profile.country[0].value ?? data.profile.country[0], consent: true, answers: Object.fromEntries(data.questions.map((q) => [q.id, "B"])), "cf-turnstile-response": "good" });
const submit = async (env, b) => { const c = ctx(); const res = await worker.fetch(new Request("https://w.example/submit", { method: "POST", body: JSON.stringify(b),
  headers: { "Content-Type": "application/json", Origin: "https://www.anthonytoday.com", "CF-Connecting-IP": "9.9.9.9" } }), env, c); await Promise.allSettled(c.w); return res; };
// A live submit: returns the one-click token from its confirmation email, and the result id.
async function pending(env, email) {
  reset();
  const j = await (await submit(env, body(email))).json();
  const m = accepted.find((a) => a.flow === "security_check_confirm");
  assert.ok(m, "confirmation email sent");
  return { tok: m.text.match(/\/confirm\?t=([A-Za-z0-9_-]{32})/)[1], rid: j.resultId };
}
async function confirm(env, tok) {
  reset();
  const c = ctx();
  const res = await worker.fetch(new Request("https://w.example/confirm", { method: "POST", body: new URLSearchParams({ t: tok }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }), env, c);
  await Promise.allSettled(c.w);
  return res;
}
const resultEmails = () => accepted.filter((a) => a.flow === "security_check_result");
const alerts = () => accepted.filter((a) => a.flow === "security_check_internal");
const clientLine = (a) => a.text.split("\n").find((l) => l.startsWith("Client email: "));
const notionPages = (needle) => calls.filter((c) => c.url === "https://api.notion.com/v1/pages" && c.body.includes(needle)).length;
const freePages = () => notionPages("Free Result: ");
const leadCreates = () => notionPages('"data_source_id"');

// Fix 1: the "Client email:" line states the real outcome of the result email step.
await t("Fix 1: result email skipped as unsubscribed (shared system) -> the admin alert says so", async () => {
  reset(); sharedDone = true; failFlow = null;
  const env = baseEnv(LIVE);
  const { tok } = await pending(env, "shared@example.com");
  const res = await confirm(env, tok);
  assert.equal(res.status, 200);
  assert.equal(resultEmails().length, 0, "no result email");
  assert.equal(alerts().length, 1, "one admin alert");
  assert.equal(clientLine(alerts()[0]), "Client email: skipped: unsubscribed (shared system)");
  sharedDone = false;
});

await t("Fix 1: result email sent -> the admin alert says sent", async () => {
  reset(); sharedDone = false; failFlow = null;
  const env = baseEnv(LIVE);
  const { tok } = await pending(env, "sent@example.com");
  await confirm(env, tok);
  assert.equal(resultEmails().length, 1, "one result email");
  assert.equal(clientLine(alerts()[0]), "Client email: sent");
});

await t("Fix 1: skipped as unsubscribed in the Worker record -> the alert gives that reason", async () => {
  reset(); sharedDone = false; failFlow = null;
  const env = baseEnv(LIVE);
  const { tok } = await pending(env, "worker-unsub@example.com");
  env.SC.m.set("unsub:worker-unsub@example.com", "1");
  await confirm(env, tok);
  assert.equal(resultEmails().length, 0, "no result email");
  assert.equal(clientLine(alerts()[0]), "Client email: skipped: unsubscribed (worker record)");
});

await t("Fix 1: result email fails -> the admin alert says failed, with the error", async () => {
  reset(); sharedDone = false; failFlow = "security_check_result";
  const env = baseEnv(LIVE);
  const { tok } = await pending(env, "fail@example.com");
  await confirm(env, tok);
  failFlow = null;
  assert.equal(resultEmails().length, 0, "no result email accepted");
  assert.equal(clientLine(alerts()[0]), "Client email: failed: resend send 500 boom");
});

// Fix 2: only the request that wins the claim runs the Notion steps.
await t("Fix 2: the claim winner runs the Notion steps once; a later confirm is 404 and sends nothing", async () => {
  reset(); sharedDone = false; failFlow = null;
  const env = baseEnv(LIVE);
  const { tok } = await pending(env, "claim@example.com");
  const res = await confirm(env, tok);
  assert.equal(res.status, 200);
  assert.equal(freePages(), 1, "one Free Result page");
  assert.equal(leadCreates(), 1, "one lead created");
  assert.ok(env.SC.m.has("cfc:" + tok), "claim key written before the pipeline");
  assert.equal(alerts().length, 1, "one admin alert");
  const again = await confirm(env, tok);
  assert.equal(again.status, 404);
  assert.equal(freePages(), 0, "reuse: no Notion page");
  assert.equal(leadCreates(), 0, "reuse: no lead");
  assert.equal(accepted.length, 0, "reuse: nothing sent");
});

await t("Fix 2: a request that finds the claim does no Notion work and sends no alert; the result email still goes out once", async () => {
  reset(); sharedDone = false; failFlow = null;
  const env = baseEnv(LIVE);
  const { tok, rid } = await pending(env, "loser@example.com");
  env.SC.m.set("cfc:" + tok, "claimed-by-another-request");
  const res = await confirm(env, tok);
  assert.equal(res.status, 200);
  assert.equal(freePages(), 0, "no Free Result page from this request");
  assert.equal(leadCreates(), 0, "no lead from this request");
  assert.equal(alerts().length, 0, "the claim winner sends the alert");
  assert.equal(resultEmails().length, 1, "result email still sent (Resend dedupes on the per-token key)");
  const log = JSON.parse(env.SC.m.get("sub:" + rid)).log;
  assert.equal(log.find((l) => l.step === "notion_free_result_page").skipped, "another confirm request holds the claim");
  assert.equal(log.find((l) => l.step === "notion_leads_upsert").skipped, "another confirm request holds the claim");
});

console.log(results.n + " passed");
