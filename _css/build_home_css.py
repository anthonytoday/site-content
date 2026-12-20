#!/usr/bin/env python3
"""Build the home page (/) stylesheet as ONE render-blocking file (20 Dec 2026, speed pass).

Concatenates the shared home bundle (assets/css/b-7876f91e7a.css) and _css/profile.css, removes every
rule the page does not use with PurgeCSS (npx purgecss, Node required), minifies, writes
assets/css/b-<sha1[:10]>.css and points pages/profile.html at it. Delete the previous file by hand.
Run from the repo root after editing _css/profile.css:  python3 _css/build_home_css.py
"""
import hashlib, os, re, subprocess, tempfile
tmp = tempfile.mkdtemp()
open(os.path.join(tmp, 'combined.css'), 'w').write(open('assets/css/b-7876f91e7a.css').read() + open('_css/profile.css').read())
subprocess.run(['npx', '--yes', 'purgecss@6', '--css', os.path.join(tmp, 'combined.css'), '--content', 'pages/profile.html', '_layouts/default.html',
                '--safelist', 'open', '--output', os.path.join(tmp, 'out')], check=True)
c = open(os.path.join(tmp, 'out', 'combined.css')).read()
c = re.sub(r'/\*.*?\*/', '', c, flags=re.S); c = re.sub(r'\s*\n\s*', '', c)
c = re.sub(r'\s*([{};,>])\s*', r'\1', c); c = re.sub(r';}', '}', c)
c = re.sub(r'@media[^{]*\{\}', '', c).strip() + '\n'
name = 'b-%s.css' % hashlib.sha1(c.encode()).hexdigest()[:10]
open('assets/css/' + name, 'w').write(c)
p = open('pages/profile.html').read()
p = re.sub(r'^css_bundle: /assets/css/b-[0-9a-f]{10}\.css$', 'css_bundle: /assets/css/' + name, p, count=1, flags=re.M)
open('pages/profile.html', 'w').write(p)
print('built /assets/css/%s  %.1f KB' % (name, len(c) / 1024))
