# Archived pages

Archived on 20 Dec 2026, when anthonytoday.com became a single public page (the profile, served at `/`).

Everything in this folder is kept for reuse and is never built or served: `_config.yml` excludes `_archive/`,
and Jekyll skips folders that start with an underscore.

- Paths mirror where each file lived in the repo root (for example `_archive/services/notion.html` was `services/notion.html`).
- `_data/gumroad_redirects.yml` holds the Gumroad redirect allowlist those pages used.
- The full pre-archive site is also pinned on the branch `fallback/pre-major-changes-2026-12-20`.

To republish a page: `git mv _archive/<path> <path>`, restore any data it needs, add its URL back to
`_data/cf_analytics.yml` if it should carry the beacon, and open a PR (the Build gate checks it).
Still public outside this folder: `/` (profile), `/privacy/`, `/unsubscribe/` (email compliance),
`/.well-known/security.txt`, `/robots.txt`, `/sitemap.xml`. Every other URL serves the 404 page, which sends visitors to `/`.
