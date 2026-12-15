Here is the result of "fetch" for the Page with URL https://app.notion.com/p/3fef028b623e81119386c5d5bb6e3b08 as of 2026-10-19T07:34:12.395Z:
<page url="https://app.notion.com/p/3fef028b623e81119386c5d5bb6e3b08" icon="🛡️">
<ancestor-path>
<parent-page url="https://app.notion.com/p/fb8ab85c15fb4d9699cebb06f8b146d6" title="Templates"/>
<ancestor-2-page url="https://app.notion.com/p/3fdf028b623e818a8f2be5d2f46ab74f" title="Notion Workspace Security Check: One-Pager"/>
</ancestor-path>
<properties>
{"title":"TEMPLATE: Free Security Check Result"}
</properties>
<iconMetadata>{"type":"emoji","emoji":"🛡️"}</iconMetadata>
<content>
<span color="gray">**FREE RESULT**</span><span color="gray"> · Notion Workspace Security Check · Prepared for \{\{#if company\}\}\{\{company\}\}\{\{else\}\}your workspace\{\{/if\}\} · \{\{report_date\}\}</span>
<callout icon="💬" color="gray_bg">
	**Talk to Anthony:** [Website](https://www.anthonytoday.com) · [WhatsApp](https://wa.me/33695845150) · [Email](mailto:admin@anthonytoday.com)
</callout>
---
## Executive Summary
We checked how \{\{#if company\}\}\{\{company\}\}'s Notion workspace\{\{else\}\}your Notion workspace\{\{/if\}\} (\{\{team_size\}\} people, \{\{plan\}\} plan) handles sign-in, sharing, connected apps, people, admin rights and recovery. It sits at Level \{\{overall_level_number\}\}, \{\{overall_level\}\} (\{\{overall_score\}\}/100). \{\{good_shape_sentence\}\}\{\{gaps_sentence\}\}\{\{biggest_impact_sentence\}\}
<callout icon="📊" color="orange_bg">
	**Overall Level**
	<span color="orange">**Level \{\{overall_level_number\}\}, \{\{overall_level\}\}**</span>
	Average score \{\{overall_score\}\}/100. Your level is set by your lowest area, so it can be lower than your average suggests.
</callout>
<callout icon="🎯" color="gray_bg">
	**Main Risk**
	\{\{main_risk\}\}
</callout>
## Domain Profile
<table fit-page-width="true" header-row="true">
<tr>
<td>Area</td>
<td>Profile</td>
<td>Score</td>
<td>Level</td>
</tr>
<tr>
<td>1. Identity and Access</td>
<td>\{\{area_identity_bar\}\}</td>
<td>\{\{area_identity_score\}\}</td>
<td>\{\{area_identity_level\}\}</td>
</tr>
<tr>
<td>2. Sharing and Data Exposure</td>
<td>\{\{area_sharing_bar\}\}</td>
<td>\{\{area_sharing_score\}\}</td>
<td>\{\{area_sharing_level\}\}</td>
</tr>
<tr>
<td>3. Integrations and Third Parties</td>
<td>\{\{area_integrations_bar\}\}</td>
<td>\{\{area_integrations_score\}\}</td>
<td>\{\{area_integrations_level\}\}</td>
</tr>
<tr>
<td>4. People and Offboarding</td>
<td>\{\{area_people_bar\}\}</td>
<td>\{\{area_people_score\}\}</td>
<td>\{\{area_people_level\}\}</td>
</tr>
<tr>
<td>5. Governance and Admin</td>
<td>\{\{area_governance_bar\}\}</td>
<td>\{\{area_governance_score\}\}</td>
<td>\{\{area_governance_level\}\}</td>
</tr>
<tr>
<td>6. Resilience and Recovery</td>
<td>\{\{area_resilience_bar\}\}</td>
<td>\{\{area_resilience_score\}\}</td>
<td>\{\{area_resilience_level\}\}</td>
</tr>
</table>
![Maturity level of 5 (filled per result)](https://security-check.security-check-preview.pages.dev/assets/img/security-check/maturity-level-3.png)
<span color="gray">Your overall level is your lowest area.</span>
## How You Compare
<span color="gray">Recommendations only, no benchmark data.</span>
- **Recommended Level for a Team Your Size:** \{\{recommended_level\}\} in every area. This is our recommendation for a team of \{\{team_size\}\}, based on controls Notion itself documents for teams, not a statistic:
	- 2-step verification for every person. Notion says it "highly recommends" it. [Notion help](https://www.notion.com/help/two-step-verification)
	- Access given through teamspaces and groups, not person by person. [Notion guide](https://www.notion.com/help/guides/grant-access-teamspaces)
	- Sensitive teamspaces closed, guests kept out of them, and public pages kept in one place. [Notion guide](https://www.notion.com/help/guides/grant-access-teamspaces)
	- Guests limited to the pages they work on, and removed when the work ends. [Notion help](https://www.notion.com/help/whos-who-in-a-workspace)
	- You're there in \{\{areas_at_recommended_count\}\} of 6 areas today. \{\{areas_below_recommended\}\} \{\{below_recommended_verb\}\} short.
- **Compared With Other Teams:** switches on once 30 or more teams have completed the Security Check.
	- \{\{#if peer_comparison_enabled\}\}\{\{peer_comparison_text\}\}\{\{else\}\}<span color="gray">Available once 30 or more teams have completed the Security Check.</span>\{\{/if\}\}
\{\{#if flags\}\}
## Critical Flags
<callout icon="🚩" color="red_bg">
	\{\{flags\}\}
</callout>
\{\{/if\}\}
## Every Risk We Found
\{\{#if strengths\}\}
- **What's working:** \{\{strengths\}\}
\{\{/if\}\}
### Priority Risks
\{\{priority_risks\}\}
### Other Risks to Watch (\{\{other_risk_count\}\}) {toggle="true"}
	\{\{risk_list\}\}
## Two Quick Wins (5 Minutes Each)
1. **See what's public.** Open any published page, select Share → Publish → All published sites, and Unpublish anything you don't recognize. Unpublishing doesn't remove "Anyone on the web with link" on a page, so check that in Share → General access too. [Notion help](https://www.notion.com/help/public-pages-and-web-publishing)
2. **Turn on 2-step verification.** Settings → your name → Account security → 2-step verification → Add verification method. Use an authenticator app, save the backup codes, and ask your team to do the same. [Notion help](https://www.notion.com/help/two-step-verification)
## Already in Your \{\{plan\}\} Plan
\{\{#if plan_features_unused\}\}
- Based on your answers, these features are included in your plan but not yet working for you:
	\{\{plan_features_unused\}\}
\{\{/if\}\}
<span color="gray">Self-check based on your answers. General guidance, not a formal audit.</span>
---
Prepared by Anthony, Notion Certified Consultant, [www.anthonytoday.com](https://www.anthonytoday.com)
</content>
</page>
