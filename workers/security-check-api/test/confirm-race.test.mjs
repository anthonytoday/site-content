// Confirm-link race (Fix A) and the "check your inbox" note (Fix B).
// Run: ESBUILD=<path to esbuild> node test/confirm-race.test.mjs  (no network: fetch is stubbed in harness.mjs)
// Resend rules modelled here (resend.com docs, Idempotency-Key): the same key with the same body returns the first
// response and sends nothing new; the same key with a different body, or while the first request is still running,
// returns 409. Keys last 24 hours.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import data from "../src/quiz-data.json" with { type: "json" };
import { worker, baseEnv, calls, ctx, t, results } from "./harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const LIVE = { DRY_RUN: "0", LIVE_FOR: "all", RESEND_API_KEY: "re_test_only" };

// Resend emulator, installed over the harness stub for POST /emails only.
const realFetch = globalThis.fetch;
let seq = 0, entries = new Map(), accepted = [], attempts = [];
globalThis.fetch = async (url, init = {}) => {
  if (String(url) !== "https://api.resend.com/emails") return realFetch(url, init);
  const key = init.headers?.["Idempotency-Key"] ?? "";
  const body = String(init.body);
  const parsed = JSON.parse(body);
  const flow = parsed.tags?.find((x) => x.name === "flow")?.value ?? "";
  attempts.push({ key, flow });
  const json = (obj, status, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...headers } });
  const seen = entries.get(key);
  if (seen) {
    if (seen.body !== body) return json({ name: "invalid_idempotent_request", message: "Idempotency-Key reused with a different body" }, 409);
    if (seen.pending) return json({ name: "concurrent_idempotent_requests", message: "request with this Idempotency-Key is still running" }, 409);
    return json({ id: seen.id }, 200, { "idempotent-replayed": "true" });
  }
  const e = { body, id: "re_" + ++seq, pending: true };
  entries.set(key, e);
  await new Promise((r) => setTimeout(r, 25)); // a send takes time, so a parallel duplicate arrives while this one is running
  e.pending = false;
  accepted.push({ key, flow, text: parsed.text ?? "" });
  return json({ id: e.id }, 200);
};
const reset = () => { entries = new Map(); accepted = []; attempts = []; calls.length = 0; };
const acceptedFlow = (flow) => accepted.filter((a) => a.flow === flow);
const findKey = (o, k) => {
  if (o && typeof o === "object") {
    if (Object.prototype.hasOwnProperty.call(o, k)) return o[k];
    for (const v of Object.values(o)) { const f = findKey(v, k); if (f !== undefined) return f; }
  }
  return undefined;
};

const body = (email, token) => ({ name: "Jo", company: "Co", email, team_size: "5-10", role: "owner", plan: data.profile.plan[0].value,
  country: data.profile.country[0].value ?? data.profile.country[0], consent: true, answers: Object.fromEntries(data.questions.map((q) => [q.id, "B"])),
  "cf-turnstile-response": token });
const submit = async (env, b) => { const c = ctx(); const res = await worker.fetch(new Request("https://w.example/submit", { method: "POST", body: JSON.stringify(b), headers: { "Content-Type": "application/json", Origin: "https://www.anthonytoday.com", "CF-Connecting-IP": "9.9.9.9" } }), env, c); await Promise.allSettled(c.w); return res; };
const postConfirm = (tok) => new Request("https://w.example/confirm", { method: "POST", body: new URLSearchParams({ t: tok }), headers: { "Content-Type": "application/x-www-form-urlencoded" } });

await t("Fix A: two parallel POST /confirm with one token: one result email and one admin alert accepted, keys are per token", async () => {
  reset();
  const env = baseEnv(LIVE);
  const res = await submit(env, body("race@example.com", "good"));
  assert.equal(res.status, 200);
  const confirm = acceptedFlow("security_check_confirm");
  assert.equal(confirm.length, 1, "one confirmation email");
  const tok = confirm[0].text.match(/\/confirm\?t=([A-Za-z0-9_-]{32})/)[1];
  reset(); // count only what the click sends
  const c1 = ctx(), c2 = ctx();
  const [r1, r2] = await Promise.all([worker.fetch(postConfirm(tok), env, c1), worker.fetch(postConfirm(tok), env, c2)]);
  await Promise.allSettled([...c1.w, ...c2.w]);
  assert.ok([200, 404].includes(r1.status) && [200, 404].includes(r2.status), `statuses ${r1.status}, ${r2.status}`);
  assert.equal(acceptedFlow("security_check_result").length, 1, "one result email accepted");
  assert.equal(acceptedFlow("security_check_internal").length, 1, "one admin alert accepted");
  assert.equal(accepted.length, 2, "nothing else was accepted");
  assert.equal(attempts.length, 4, "both clicks reached the send step (the race was exercised): 2 result + 2 alert attempts");
  assert.deepEqual([...new Set(attempts.map((a) => a.key))].sort(), ["confirm-alert-" + tok, "confirm-result-" + tok].sort(), "keys are per token");
});

await t("Fix A: a third POST with the same token is 404 and sends nothing", async () => {
  reset();
  const env = baseEnv(LIVE);
  await submit(env, body("again@example.com", "good"));
  const tok = acceptedFlow("security_check_confirm")[0].text.match(/\/confirm\?t=([A-Za-z0-9_-]{32})/)[1];
  reset();
  const c1 = ctx(); await worker.fetch(postConfirm(tok), env, c1); await Promise.allSettled(c1.w);
  reset();
  const c2 = ctx(); const again = await worker.fetch(postConfirm(tok), env, c2); await Promise.allSettled(c2.w);
  assert.equal(again.status, 404);
  assert.equal(accepted.length, 0, "no send on reuse");
});

await t("Fix B: the check-your-inbox string is the same in the YAML and the worker JSON, English, with {{work_email}}", async () => {
  const yml = readFileSync(join(here, "../../../_data/security_check.yml"), "utf8");
  const line = yml.split("\n").find((l) => l.trim().startsWith("result.check_inbox:"));
  assert.ok(line, "key present in _data/security_check.yml");
  const ymlValue = line.slice(line.indexOf(":") + 1).trim().replace(/^"|"$/g, "");
  const copy = findKey(data, "result.check_inbox");
  assert.equal(copy, ymlValue, "the two copies match");
  assert.equal(copy, "Check your inbox: we sent a link to {{work_email}}. Click it within 24 hours to get your result by email.");
  assert.ok(/^[\x00-\x7F]*$/.test(copy), "English only (ASCII)");
});

await t("Fix B: after a live submit the page shows the note with the address filled in", async () => {
  reset();
  const env = baseEnv({ DRY_RUN: "0", LIVE_FOR: "allowlist", TEST_SEND_ALLOWLIST: "admin@anthonytoday.com", RESEND_API_KEY: "re_test_only" });
  const res = await submit(env, body("admin@anthonytoday.com", "good"));
  const j = await res.json();
  assert.equal(j.emailStatus, "awaiting_confirmation");
  const page = readFileSync(join(here, "../../../pages/security-check.html"), "utf8");
  assert.ok(page.includes('d.emailStatus === "awaiting_confirmation" ? "result.check_inbox" : "result.ready_email_note"'), "the page picks the note from emailStatus");
  // The page runs the same replace on the string: UI[key].replace(/\{\{work_email\}\}/, state.email)
  const shown = findKey(data, "result.check_inbox").replace(/\{\{work_email\}\}/, "admin@anthonytoday.com");
  assert.equal(shown, "Check your inbox: we sent a link to admin@anthonytoday.com. Click it within 24 hours to get your result by email.");
});

console.log(results.n + " passed");
