"""Draw stored decisions with Relate's own visualiser (relate.viz).

Opens a store read-only, runs queries/judge/decision-path.cypher for the given
decision ids, and writes an HTML page you can open in a browser.

    pip install relate-db==1.5.0 neo4j-viz==1.14.0
    python3 scripts/viz.py dec.a.1 dec.a.2                  # reads work/demo.rl
    python3 scripts/viz.py --store work/demo.rl --out work/viz.html dec.a.2 dec.b.3

This is optional and not part of `npm run check`; the demo itself needs only Node.
"""
import argparse
import os

os.environ.setdefault("DO_NOT_TRACK", "1")

import relate
from relate.viz import render_html, to_visualization_graph

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LABELS = ["Recommendation", "Candidate", "ExerciseVersion", "Attempt", "Skill", "Learner"]

ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
ap.add_argument("decisions", nargs="+", help="decision ids, e.g. dec.a.1")
ap.add_argument("--store", default=os.path.join(ROOT, "work", "demo.rl"))
ap.add_argument("--out", default=os.path.join(ROOT, "work", "viz.html"))
args = ap.parse_args()

query = open(os.path.join(ROOT, "queries", "judge", "decision-path.cypher")).read()
db = relate.Database(os.path.abspath(args.store), read_only=True)
graph = to_visualization_graph(db.execute(query, {"decisions": args.decisions}),
                               node_caption={label: "id" for label in LABELS})
if not graph.nodes:
    raise SystemExit(f"no stored decision named {', '.join(args.decisions)} in {args.store}; run the demo first")
html = render_html(graph, theme="dark", layout="forcedirected", width="100%", height="900px")
with open(args.out, "w") as f:
    f.write("<!doctype html><meta charset=utf-8><body style='margin:0;background:#111'>" + html.data)
print(f"{len(graph.nodes)} nodes, {len(graph.relationships)} relationships -> {os.path.relpath(args.out)}")
