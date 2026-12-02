// Notion results path (Free Security Check result page only). When a Notion access gap shows in the result, one block
// links to the Notion access-review checklist and to the entry review booking. Pure functions, no I/O.
// DRAFT copy: the wording below is for Chief of Staff review before merge (see the PR body).
import { BOOKING_URL } from "./copy.js";

export const NOTION_CHECKLIST_URL = "https://anthonytoday.com/notion-access-review/";

// Questions whose gaps are Notion guest, sharing or page access: q2 (guests and members), q3 (public pages and links),
// q4 (sensitive pages open to guests or the whole team), q10 (default access to teamspaces and pages).
// Left out on purpose: q1 sign-in, q5 connected apps, q6 AI tools, q7 leavers, q8 access review (not Notion-specific),
// q9 admin rights, q11 and q12 recovery.
export const NOTION_ACCESS_QUESTIONS = ["q2", "q3", "q4", "q10"];

// A finding is an answer below full points (B, C or D). N/A never counts. Every such answer is listed on the result page
// (Critical Flags, Priority Risks or Other Risks), so the block shows only when a gap is shown.
export function notionFindings(r) {
  return r.perQuestion.filter((p) => NOTION_ACCESS_QUESTIONS.includes(p.id) && p.points !== null && p.points < 10).map((p) => p.id);
}

const STYLE = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default" };
const plain = (text, bold = false) => ({ type: "text", text: { content: text, link: null }, annotations: { ...STYLE, bold }, plain_text: text, href: null });
const linked = (text, url) => ({ type: "text", text: { content: text, link: { url } }, annotations: { ...STYLE }, plain_text: text, href: url });

// One callout block in the same shape as the Notion template blocks (the renderer reads text.content and text.link.url).
export function notionAccessBlock() {
  return {
    type: "callout",
    callout: {
      icon: { type: "emoji", emoji: "📋" },
      color: "blue_background",
      rich_text: [
        plain("Your answers point to Notion access gaps. ", true),
        plain("Our free checklist covers guest review, page access requests and sharing settings, one step at a time. "),
        linked("Open the Notion access-review checklist", NOTION_CHECKLIST_URL),
        plain(" or "),
        linked("book an entry review", BOOKING_URL),
        plain(" to go through your workspace together."),
      ],
    },
  };
}
