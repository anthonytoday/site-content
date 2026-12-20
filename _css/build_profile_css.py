#!/usr/bin/env python3
"""Build the /profile/ stylesheet: minify _css/profile.css to assets/css/b-<sha1[:10]>.css
and point pages/profile.html at it. Delete the previous b-*.css profile file by hand.
Run from the repo root:  python3 _css/build_profile_css.py
"""
import hashlib, re
SRC, PAGE = '_css/profile.css', 'pages/profile.html'
c = open(SRC, encoding='utf-8').read()
c = re.sub(r'/\*.*?\*/', '', c, flags=re.S)
c = re.sub(r'^[ \t]+', '', c, flags=re.M)
c = re.sub(r'\s*\n\s*', '', c)
c = re.sub(r'\s*([{};,>])\s*', r'\1', c)
c = re.sub(r';}', '}', c).strip() + '\n'
name = 'b-%s.css' % hashlib.sha1(c.encode()).hexdigest()[:10]
open('assets/css/' + name, 'w', encoding='utf-8').write(c)
p = open(PAGE, encoding='utf-8').read()
p = re.sub(r'(  - /assets/css/)(?:PROFILE_CSS|b-[0-9a-f]{10}\.css)', r'\g<1>' + name, p, count=1)
open(PAGE, 'w', encoding='utf-8').write(p)
print('built /assets/css/%s  %.1f KB' % (name, len(c) / 1024))
