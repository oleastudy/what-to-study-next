#!/usr/bin/env bash
# Re-download the source PDFs into sources/cache/ and check them against sources/manifest.json.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$root/sources/cache"
python3 -I - "$root" <<'PY'
import json, sys, hashlib, subprocess, os
root = sys.argv[1]
m = json.load(open(f"{root}/sources/manifest.json"))
bad = 0
for d in m["documents"]:
    out = f"{root}/sources/cache/{d['url'].rsplit('/', 1)[1]}"
    subprocess.run(["curl", "-sSL", "-f", "-o", out, d["url"]], check=True)
    data = open(out, "rb").read()
    ok = hashlib.sha256(data).hexdigest() == d["sha256"] and len(data) == d["bytes"]
    print(("ok       " if ok else "MISMATCH ") + d["id"])
    bad += not ok
sys.exit(1 if bad else 0)
PY
