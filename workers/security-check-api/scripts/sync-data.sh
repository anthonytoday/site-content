#!/usr/bin/env bash
# Regenerates src/quiz-data.json from the single copy file _data/security_check.yml.
# Run after every copy edit. CI-safe: needs only ruby (already used for Jekyll).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
# The Worker has no reader for "offers" (paid offers archived 27 Nov 2026), so it is left out of the Worker copy.
ruby -ryaml -rjson -e 'd = YAML.load_file(ARGV[0]); d.delete("offers"); puts JSON.pretty_generate(d)' "$here/../../_data/security_check.yml" > "$here/src/quiz-data.json"
echo "synced $(wc -c < "$here/src/quiz-data.json") bytes -> src/quiz-data.json"
