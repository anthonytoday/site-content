// G4: allowlist gating. With DRY_RUN=0 and LIVE_FOR != "all", only TEST_SEND_ALLOWLIST addresses are live.
// A non-allowlisted address gets preview only: no email to it, no confirmation link, no Notion write, no token.
// Run: ESBUILD=<path to esbuild> node test/allowlist-gating.test.mjs  (no network: fetch is stubbed in harness.mjs)
import assert from "node:assert/strict";
import data from "../src/quiz-data.json" with { type: "json" };
import { worker, baseEnv, calls, ctx, t, results } from "./harness.mjs";

const body = (email) => ({ name: "Jo", company: "Co", email, team_size: "5-10", role: "owner", plan: data.profile.plan[0].value,
  country: data.profile.country[0].value ?? data.profile.country[0], consent: true, answers: Object.fromEntries(data.questions.map((q) => [q.id, "B"])), "cf-turnstile-response": "good" });
const submit = async (env, b) => { const c = ctx(); const res = await worker.fetch(new Request("https://w.example/submit", { method: "POST", body: JSON.stringify(b), headers: { "Content-Type": "application/json", Origin: "https://www.anthonytoday.com", "CF-Connecting-IP": "9.9.9.9" } }), env, c); await Promise.allSettled(c.w); return res; };
const mails = () => calls.filter((c) => c.url === "https://api.resend.com/emails").map((c) => JSON.parse(c.body));
const mailsTo = (addr) => mails().filter((m) => [].concat(m.to || []).some((x) => String(x).toLowerCase() === addr));
const notionCalls = () => calls.filter((c) => c.url.startsWith("https://api.notion.com/"));
const GATED = { DRY_RUN: "0", LIVE_FOR: "allowlist", TEST_SEND_ALLOWLIST: "admin@anthonytoday.com", RESEND_API_KEY: "re_test_only", NOTION_TOKEN: "ntn_test_only", NOTION_RESULTS_PARENT_ID: "3fef028b623e8111a139e906174cab62", NOTION_CRM_DB_ID: "crm_test_only" };

await t("gated: a non-allowlisted submit keeps one Leads row and holds its result email in KV; nothing goes to the visitor and no result page is made", async () => {
  calls.length = 0; const env = baseEnv(GATED);
  const res = await submit(env, body("stranger@example.com"));
  assert.equal(res.status, 200); const j = await res.json();
  assert.equal(j.emailStatus, "preview"); assert.equal(j.held, true);
  assert.equal(mailsTo("stranger@example.com").length, 0, "no email to the non-allowlisted visitor");
  assert.equal(mails().filter((m) => /Confirm your email/.test(m.subject || "")).length, 0, "no confirmation mail at all");
  assert.equal([...env.SC.m.keys()].some((k) => k.startsWith("cfl:") || k.startsWith("cf:")), false, "no confirm limit key or confirm token");
  // Held lead (index.js line 49): one Leads row in the CRM database is written; no result page; no other Notion write.
  const leadWrites = notionCalls().filter((c) => c.url === "https://api.notion.com/v1/pages");
  assert.equal(leadWrites.length, 1, "one Leads row for the held lead");
  assert.match(leadWrites[0].body, /crm_test_only/, "the Leads row goes to the CRM database");
  assert.doesNotMatch(leadWrites[0].body, /3fef028b623e8111a139e906174cab62/, "no result page under the results parent");
  assert.equal(notionCalls().filter((c) => c.url !== "https://api.notion.com/v1/pages" && !/\/query$|\/databases\//.test(c.url)).length, 0, "no other Notion write");
  // Chief of Staff spec (2 Dec): the result email is held in KV, not sent. The only Resend send is the internal admin alert.
  assert.equal([...env.SC.m.keys()].filter((k) => k.startsWith("heldmail:")).length, 1, "result email held in KV (heldmail:)");
  assert.equal([...env.SC.m.keys()].filter((k) => k.startsWith("mail:")).length, 1, "held result payload stored in KV (mail:)");
  assert.equal(mails().length, 1, "zero Resend sends to the visitor; the single Resend send is the internal admin alert");
  assert.equal(mailsTo("admin@anthonytoday.com").length, 1, "the single send goes to the admin address");
});

await t("gated: a confirm POST for a non-allowlisted visitor is refused (no token was issued), nothing is sent", async () => {
  calls.length = 0; const env = baseEnv(GATED);
  await submit(env, body("stranger2@example.com"));
  calls.length = 0;
  const guess = "A".repeat(32);
  const c = ctx(); const res = await worker.fetch(new Request("https://w.example/confirm", { method: "POST", body: new URLSearchParams({ t: guess }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }), env, c); await Promise.allSettled(c.w);
  assert.equal(res.status, 404, "unknown token");
  assert.equal(mailsTo("stranger2@example.com").length, 0, "no email to the visitor from a refused confirm");
  assert.equal(mails().filter((m) => /Confirm your email/.test(m.subject || "")).length, 0, "no confirmation mail");
  assert.equal(notionCalls().length, 0, "no Notion call by a refused confirm");
});

await t("gated: an allowlisted address gets exactly one confirmation email, and only it", async () => {
  calls.length = 0; const env = baseEnv(GATED);
  const res = await submit(env, body("admin@anthonytoday.com"));
  assert.equal(res.status, 200); assert.equal((await res.json()).emailStatus, "awaiting_confirmation");
  const confirm = mails().filter((m) => /Confirm your email/.test(m.subject || ""));
  assert.equal(confirm.length, 1, "one confirmation email");
  assert.equal(mailsTo("admin@anthonytoday.com").length >= 1, true, "the allowlisted address is the recipient");
});

await t("gated: DRY_RUN=1 sends nothing to anyone, even an allowlisted address", async () => {
  calls.length = 0; const env = baseEnv({ ...GATED, DRY_RUN: "1" });
  const res = await submit(env, body("admin@anthonytoday.com"));
  assert.equal(res.status, 200); assert.equal((await res.json()).emailStatus, "preview");
  assert.equal(mails().length, 0, "no Resend email in dry run");
  assert.equal(notionCalls().length, 0, "no Notion call in dry run");
});

await t("the gate is the only switch: the same non-allowlisted address is live with LIVE_FOR=all", async () => {
  calls.length = 0; const env = baseEnv({ ...GATED, LIVE_FOR: "all" });
  const res = await submit(env, body("stranger3@example.com"));
  assert.equal(res.status, 200); assert.equal((await res.json()).emailStatus, "awaiting_confirmation");
  assert.equal(mails().filter((m) => /Confirm your email/.test(m.subject || "")).length, 1, "confirmation email sent when live");
});

console.log(results.n + " passed");
