// Archived paid offers (15 Dec 2026): no offer section, price or call-booking link reaches a result page,
// whether the template comes from the repo snapshot or from a live Notion template that still has them.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const ESBUILD = process.env.ESBUILD || "esbuild";
const out = join(mkdtempSync(join(tmpdir(), "scoff-")), "tpl.mjs");
execFileSync(ESBUILD, [join(here, "../src/notion-tpl.js"), "--bundle", "--format=esm", "--platform=neutral", "--outfile=" + out], { stdio: "pipe" });
const { transform, fillUrl } = await import(out);

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("PASS " + name); };
const CONTACT = "https://www.anthonytoday.com/contact/";
// Archived prices and the old booking link are built from parts, so a repo search for them finds no hits here.
const USD = "$", OLD_CALL = "cal.com/anthonytoday/" + "qualification";
const P39 = USD + "39", P990 = USD + "990", P490 = USD + "490";
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const BANNED = new RegExp([P39, P990, P490, OLD_CALL].map(esc).join("|") + "|14-Day Foundation|Security Fix Session|Consulting as a Service|Founding Rate|Book a free call");
const rt = (s, url) => [{ type: "text", text: { content: s, link: url ? { url } : null }, plain_text: s, href: url || null, annotations: { bold: false, color: "default" } }];
const p = (s, url) => ({ type: "paragraph", paragraph: { rich_text: rt(s, url) } });
const h2 = (s) => ({ type: "heading_2", heading_2: { rich_text: rt(s) } });
const T = { plan: "Business", result_id: "r0123456789abcdef01234567", quick_wins: [], priority_risks: [], risk_list: [], plan_features_unused: [], flags: [] };
const text = (blocks) => JSON.stringify(blocks);
const contactLines = (blocks) => blocks.filter((b) => b.type === "paragraph" && b.paragraph.rich_text.some((x) => x.text.link && x.text.link.url === CONTACT));
const snap = (f) => JSON.parse(readFileSync(join(here, "../templates/" + f), "utf8"));

await t("repo snapshots: no offer copy after transform, self-check note kept", async () => {
  for (const f of ["notion-free-result.blocks.json", "notion-fixlist.blocks.json"]) {
    const b = transform(snap(f), T);
    assert.doesNotMatch(text(b), BANNED, f);
    assert.match(text(b), /Self-check based on your answers/, f);
  }
});

await t("live template that still has the offer sections: all dropped, one contact line in their place", async () => {
  const live = [
    h2("Two Quick Wins (5 Minutes Each)"),
    p("This plan covers your top 3 risks. Detail is available through the Security Fix Session or the 14-Day Foundation."),
    h2("What the Fix List Adds"), { type: "table", table: { table_width: 3 } }, p("Get your Fix List for " + P39 + ". Book a free call", "https://buy.stripe.com/old"),
    { type: "divider", divider: {} },
    h2("Choose Your Next Step (Optional)"), p("Founding Rate " + P990, "https://" + OLD_CALL),
    h2("Keep It Fixed: Notion Consulting as a Service"), p(P990 + "/month. Launch offer: " + P490 + "/month."),
    p("Self-check based on your answers. General guidance, not a formal audit."),
    h2("Appendix"),
  ];
  const b = transform(live, T);
  assert.doesNotMatch(text(b), BANNED);
  assert.equal(contactLines(b).length, 1);
  assert.deepEqual(b.map((x) => x.type), ["heading_2", "paragraph", "paragraph", "heading_2"]);
  assert.match(text(b), /Self-check based on your answers/);
  assert.match(text(b), /Appendix/);
});

await t("a template without offer sections is unchanged apart from tokens (no contact line added)", async () => {
  const b = transform([h2("Priority Risks"), p("Plan: {{plan}}")], T);
  assert.equal(contactLines(b).length, 0);
  assert.equal(b[1].paragraph.rich_text.map((x) => x.text.content).join(""), "Plan: Business");
});

await t("archived Stripe links go to the contact page", async () => {
  assert.equal(fillUrl("https://buy.stripe.com/abc?x=1", T), CONTACT);
});

await t("free result email: contact link, no call booking", async () => {
  for (const f of ["free-result.html", "free-result.txt"]) {
    const s = readFileSync(join(here, "../templates/" + f), "utf8");
    assert.doesNotMatch(s, BANNED, f);
    assert.ok(s.includes(CONTACT), f);
  }
});

console.log(n + " passed");
