#!/usr/bin/env bash
# Download the source PDFs into sources/cache/, check each against the sha256
# and size in sources/manifest.json, then check that every passage quote
# appears in full on its stated PDF page (pdftotext -layout, whitespace
# normalised). A file that fails its hash check is deleted.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$root/sources/cache"
python3 -I - "$root" <<'PY'
import json, sys, hashlib, subprocess, os, re
root = sys.argv[1]
m = json.load(open(f"{root}/sources/manifest.json"))
bad = 0
files = {}
for d in m["documents"]:
    out = f"{root}/sources/cache/{d['url'].rsplit('/', 1)[1]}"
    subprocess.run(["curl", "-sSL", "-f", "-o", out, d["url"]], check=True)
    data = open(out, "rb").read()
    ok = hashlib.sha256(data).hexdigest() == d["sha256"] and len(data) == d["bytes"]
    print(("ok       " if ok else "MISMATCH ") + d["id"])
    if ok:
        files[d["id"]] = out
    else:
        os.remove(out)
        bad += 1
norm = lambda s: re.sub(r"\s+", " ", s).strip()
for p in m["passages"]:
    f = files.get(p["document"])
    if not f:
        continue
    page = subprocess.run(["pdftotext", "-layout", "-f", str(p["pdf_page"]), "-l", str(p["pdf_page"]), f, "-"],
                          capture_output=True, text=True, check=True).stdout
    found = norm(p["quote"]) in norm(page)
    print(("ok       " if found else "MISSING  ") + f"{p['id']} (PDF page {p['pdf_page']})")
    bad += not found
sys.exit(1 if bad else 0)
PY
