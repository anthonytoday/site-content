// Notion results path: the Free Security Check result (on-screen and /r/) shows one block with the Notion access-review
// checklist and the entry review booking only when a Notion access gap (Q2, Q3, Q4 or Q10) shows in the result.
// Run: ESBUILD=<path to esbuild> node test/notion-path.test.mjs  (no network: fetch is stubbed in harness.mjs)
import assert from "node:assert/strict";
import data from "../src/quiz-data.json" with { type: "json" };
import { score } from "../src/scoring.js";
import { notionFindings, notionAccessBlock, NOTION_ACCESS_QUESTIONS, NOTION_CHECKLIST_URL } from "../src/notion-path.js";
import { worker, baseEnv, ctx, t, results } from "./harness.mjs";

const BOOKING_URL = "https://cal.com/anthonytoday/qualification";
const CHECKLIST_ANCHOR = '<a href="' + NOTION_CHECKLIST_URL + '" rel="noopener">Open the Notion access-review checklist</a>';
const BOOKING_ANCHOR = '<a href="' + BOOKING_URL + '" rel="noopener">book an entry review</a>';
const count = (s, needle) => s.split(needle).length - 1;

// Every question answered; overrides win over the default answer.
const answers = (over = {}, rest = "A") => Object.fromEntries(data.questions.map((q) => [q.id, over[q.id] ?? rest]));
let seq = 0;
// Submit a full check (dry run, no network), then read both result pages: the on-screen fragment and the signed /r/ page.
async function resultPages(a) {
  seq++;
  const env = baseEnv();
  const b = { name: "Jo", company: "Co", email: "notion" + seq + "@example.com", team_size: "5-10", role: "owner", plan: data.profile.plan[0].value,
    country: data.profile.country[0].value ?? data.profile.country[0], consent: true, "cf-turnstile-response": "good", answers: a };
  const c = ctx();
  const res = await worker.fetch(new Request("https://w.example/submit", { method: "POST", body: JSON.stringify(b), headers: { "Content-Type": "application/json", Origin: "https://www.anthonytoday.com", "CF-Connecting-IP": "7.7.7." + seq } }), env, c);
  await Promise.allSettled(c.w);
  const j = await res.json();
  assert.equal(res.status, 200, JSON.stringify(j).slice(0, 200));
  assert.equal(j.resultHtmlError, undefined, "on-screen result rendered");
  const page = await worker.fetch(new Request(j.resultUrl), env, ctx());
  assert.equal(page.status, 200, "/r/ page loads");
  return { screen: j.resultHtml, page: await page.text(), result: j.result };
}

await t("notionFindings: a gap on Q2, Q3, Q4 or Q10 is a finding; other gaps, N/A and full points are not", async () => {
  assert.deepEqual(NOTION_ACCESS_QUESTIONS, ["q2", "q3", "q4", "q10"]);
  assert.deepEqual(notionFindings(score(data, answers(), "5-10")), [], "all A: no finding");
  for (const q of NOTION_ACCESS_QUESTIONS) {
    for (const v of ["B", "C", "D"]) assert.deepEqual(notionFindings(score(data, answers({ [q]: v }), "5-10")), [q], q + "=" + v);
  }
  assert.deepEqual(notionFindings(score(data, answers({ q1: "C", q5: "D", q6: "B", q7: "C", q8: "C", q9: "C", q11: "D", q12: "C" }), "5-10")), [], "non-Notion gaps only");
  assert.deepEqual(notionFindings(score(data, answers({ q2: "NA" }), "solo")), [], "N/A never counts");
});

await t("Notion-related result: one block with the checklist and the booking, before Two Quick Wins, on the on-screen result and on /r/", async () => {
  const p = await resultPages(answers({ q2: "B", q3: "B", q4: "B", q10: "B" }));
  for (const [name, html] of [["on-screen", p.screen], ["/r/", p.page]]) {
    assert.equal(count(html, NOTION_CHECKLIST_URL), 1, name + ": checklist link once");
    assert.ok(html.includes(CHECKLIST_ANCHOR), name + ": checklist anchor");
    assert.ok(html.includes(BOOKING_ANCHOR), name + ": booking anchor");
    assert.ok(html.includes("Your answers point to Notion access gaps."), name + ": block text");
    assert.ok(html.indexOf("Your answers point to Notion access gaps.") < html.indexOf("Two Quick Wins"), name + ": block sits before Two Quick Wins");
  }
});

await t("a single Notion gap (Q10 only, Q3 only) also shows the block", async () => {
  for (const q of ["q10", "q3"]) {
    const p = await resultPages(answers({ [q]: "C" }));
    assert.equal(count(p.screen, NOTION_CHECKLIST_URL), 1, q + " on-screen");
    assert.equal(count(p.page, NOTION_CHECKLIST_URL), 1, q + " on /r/");
  }
});

await t("a result with no Notion gap does not show the block, even with other gaps", async () => {
  const a = answers({ q1: "C", q5: "D", q6: "C", q7: "C", q8: "B", q9: "C", q11: "D", q12: "C" });
  const p = await resultPages(a);
  assert.ok(p.result.total < 100, "the result has gaps");
  assert.ok(!p.screen.includes(NOTION_CHECKLIST_URL), "on-screen: no checklist link");
  assert.ok(!p.page.includes(NOTION_CHECKLIST_URL), "/r/: no checklist link");
  assert.ok(!p.page.includes("Your answers point to Notion access gaps."), "/r/: no block text");
  assert.ok(p.page.includes("Two Quick Wins"), "existing sections still there");
});

await t("block copy: English, no em dash, no fixed price, no Fractional Notion Admin", async () => {
  const text = notionAccessBlock().callout.rich_text.map((x) => x.text.content).join("");
  assert.ok(!text.includes(String.fromCharCode(0x2014)), "no em dash");
  assert.ok(!/\$|\d+\s*\/\s*month|per month/i.test(text), "no price");
  assert.ok(!/fractional/i.test(text), "no Fractional Notion Admin");
  assert.equal(notionAccessBlock().callout.rich_text.filter((x) => x.text.link).length, 2, "exactly two links: checklist and booking");
});

console.log(results.n + " passed");
