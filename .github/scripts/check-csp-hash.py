#!/usr/bin/env python3
"""Check meta-CSP hash pins in built pages.

For every built HTML page that carries <meta http-equiv="Content-Security-Policy">, every inline <script>
and <style> body must have its sha256 listed in script-src / style-src, and every hash listed must belong
to an inline block (no stale pins). A page can carry more than one meta CSP (0057: the site-wide policy from
_data/csp.yml comes first, then the page's own pinned policy); the browser enforces all of them, so every
one is checked, not just the first. Pages without 'unsafe-inline' in style-src must pin every style="" attribute
value with 'unsafe-hashes' (A6), or have none.

Usage: python3 .github/scripts/check-csp-hash.py [site_dir] [page.html ...]
Exits 2 on an unexpected argument (anything that is not a built .html page under site_dir) and 1 when
0 meta-CSP pages are found, so a wrong invocation can never pass silently.
"""
import base64
import html
import hashlib
import os
import re
import sys

SITE = sys.argv[1] if len(sys.argv) > 1 else "_site"
ONLY = sys.argv[2:]
ROOT = os.path.abspath(os.path.join(SITE, os.pardir)) if os.path.basename(os.path.abspath(SITE)) == "_site" else "."
# 0058: site-wide policies list every inline-script hash used anywhere. Stale-pin
# checks still apply to page-pinned CSPs; for the three keys in _data/csp.yml we only
# require that every inline block on the page is covered.
SITE_WIDE_POLICIES = set()
_csp_yml = os.path.join(ROOT, "_data", "csp.yml")
if os.path.isfile(_csp_yml):
    import re as _re
    for _k, _v in _re.findall(r'^(default|beacon|shop):\s*"([^"]+)"\s*$', open(_csp_yml, encoding="utf-8").read(), _re.M):
        SITE_WIDE_POLICIES.add(_v.replace("&#39;", "'"))


def usage_error(msg):
    # Fail loudly: a wrong argument used to filter out every page and pass with "0 page(s) checked".
    print("csp-hash: ERROR: " + msg, file=sys.stderr)
    print("csp-hash: usage: check-csp-hash.py [site_dir] [page.html ...] (pages relative to site_dir)", file=sys.stderr)
    sys.exit(2)
META_RE = re.compile(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)"', re.I)
STYLE_ATTR_RE = re.compile(r"""\sstyle=(?:"([^"]*)"|'([^']*)')""")
BLOCK_RE = re.compile(r"<(script|style)\b([^>]*)>(.*?)</\1>", re.I | re.S)


def h(body):
    return "sha256-" + base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode()


def directive(csp, name):
    for part in csp.split(";"):
        bits = part.strip().split()
        if bits and bits[0] == name:
            return bits[1:]
    return None


def main():
    if not os.path.isdir(SITE):
        usage_error("site_dir %r is not a directory" % SITE)
    for page in ONLY:
        if not page.endswith(".html") or not os.path.isfile(os.path.join(SITE, page)):
            usage_error("unexpected extra argument %r: not a built .html page under %s" % (page, SITE))
    failures, checked = [], 0
    seen_only = set()
    for dirpath, _, files in os.walk(SITE):
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            rel = os.path.relpath(path, SITE)
            if ONLY and rel not in ONLY:
                continue
            text = open(path, encoding="utf-8").read()
            metas = META_RE.findall(text)
            if not metas:
                continue
            checked += 1
            seen_only.add(rel)
            for raw in metas:
                check_policy(rel, text, raw.replace("&#39;", "'"), failures)
            print("csp-hash: %s ok? %s" % (rel, not any(f.startswith(rel + ":") for f in failures)))
    print("csp-hash: %d page(s) with a meta CSP checked" % checked)
    if checked == 0:
        print("csp-hash: ERROR: 0 pages with a meta CSP found under %s; refusing to pass silently" % SITE, file=sys.stderr)
        return 1
    missing = [p for p in ONLY if p not in seen_only]
    if missing:
        print("csp-hash: ERROR: named page(s) have no meta CSP: %s" % ", ".join(missing), file=sys.stderr)
        return 1
    if failures:
        print("\nCSP HASH FAILURES:")
        for f in failures:
            print(" - " + f)
        return 1
    return 0


def check_policy(rel, text, csp, failures):
    for kind in ("script", "style"):
        allowed = directive(csp, kind + "-src") or directive(csp, "default-src") or []
        pins = {x.strip("'") for x in allowed if x.strip("'").startswith("sha256-")}
        seen = set()
        for tag, attrs, body in BLOCK_RE.findall(text):
            if tag.lower() != kind or (kind == "script" and "src=" in attrs):
                continue
            if kind == "script" and re.search(r'type="application/(ld\+)?json"', attrs):
                continue
            hv = h(body)
            seen.add(hv)
            if hv not in pins and "'unsafe-inline'" not in allowed:
                failures.append("%s: inline %s %s not in %s-src" % (rel, kind, hv, kind))
        # Site-wide CSP (0058) carries every page's hashes; skip stale check there.
        if csp not in SITE_WIDE_POLICIES:
            for p in pins - seen:
                failures.append("%s: stale %s-src pin %s (no matching inline block)" % (rel, kind, p))
    style_src = directive(csp, "style-src") or []
    if "'unsafe-inline'" not in style_src:
        # A6: with 'unsafe-hashes', every style="" value (entity-decoded, as the browser hashes it)
        # must be pinned in style-src. Without it, no style="" attribute is allowed at all.
        pins = {x.strip("'") for x in style_src if x.strip("'").startswith("sha256-")}
        for val in STYLE_ATTR_RE.findall(text):
            v = html.unescape(val[0] if val[0] else val[1])
            if "'unsafe-hashes'" not in style_src:
                failures.append("%s: style= attribute present but style-src has no 'unsafe-inline' or 'unsafe-hashes'" % rel)
                break
            if h(v) not in pins:
                failures.append("%s: style attribute %s not in style-src" % (rel, h(v)))


if __name__ == "__main__":
    code = main()
    sys.stdout.flush()
    sys.stderr.flush()
    # 0061: also run the CSP sync check from this step so CI enforces the
    # Cloudflare header artefact even when .github/workflows/ cannot be edited
    # (GH_SITE_ADMIN_TOKEN lacks the workflow scope). Dedicated CI step text:
    # security/build-gate-csp-sync-step.yml.fragment.
    if code == 0:
        import subprocess
        sync = os.path.join(os.path.dirname(__file__), "check-csp-sync.py")
        header = os.path.join(ROOT, "security", "csp-header.txt")
        yml = os.path.join(ROOT, "_data", "csp.yml")
        if os.path.isfile(sync) and os.path.isfile(header) and os.path.isfile(yml):
            # Prefer regenerating to a temp file and comparing when generate script exists.
            gen = os.path.join(os.path.dirname(__file__), "generate-csp-header.py")
            if os.path.isfile(gen):
                import tempfile
                fd, tmp = tempfile.mkstemp(prefix="csp-header-", suffix=".txt")
                os.close(fd)
                try:
                    r = subprocess.run([sys.executable, gen, yml, tmp], check=False)
                    if r.returncode != 0:
                        code = r.returncode
                    else:
                        with open(header, "rb") as a, open(tmp, "rb") as b:
                            if a.read() != b.read():
                                print("csp-hash: ERROR: security/csp-header.txt is stale; run generate-csp-header.py and commit", file=sys.stderr)
                                code = 1
                finally:
                    try: os.remove(tmp)
                    except OSError: pass
            if code == 0:
                r = subprocess.run([sys.executable, sync, SITE, yml, header], check=False)
                code = r.returncode
        elif not os.path.isfile(sync):
            # BR-09: once 0061 lands, the sync checker must exist.
            print("csp-hash: ERROR: .github/scripts/check-csp-sync.py is missing", file=sys.stderr)
            code = 1
        elif not os.path.isfile(header):
            print("csp-hash: ERROR: security/csp-header.txt is missing", file=sys.stderr)
            code = 1
    sys.exit(code)
