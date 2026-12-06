# What should I study next?

> Two learners, the same score, and 15 minutes before a briefing. What should each practise next, and why that instead of something else?

This is a small, standalone example built on the embedded [Relate](https://relatedb.ai/) graph database. It uses two worked comparisons from the U.S. Census Bureau's public American Community Survey (ACS) webinars:

- **Median household income** in two hypothetical block groups. In the Bureau's worked test, the larger estimate does not establish a difference.
- **Median age** in the US and New York State. Here the Bureau's worked comparison finds a statistically significant difference.

Every figure and finding is quoted verbatim from the published webinar materials, with its PDF page. See `sources/manifest.json` and `sources/VERIFICATION.md`.

Two synthetic learners each answered three earlier questions and scored 2/3. One claimed a difference the margins of error could not support. The other held back a comparison that the evidence did support. The same Cypher query, run over the same menu of exercises, should recommend a different next exercise for each learner. It should then show the earlier answer, the skill that answer tested, and the teaching passage behind the recommendation. After a new answer is recorded, running the query again should show what changed and which attempt changed it.

## Status

Work in progress. The graph fixture and the ranking query work. The full terminal flow (compare, why, practise, diff) is not built yet.

Tested with Node 22.23.3 and `@relate/relate` 1.5.0 on linux-arm64.

```sh
npm ci
./demo verify-fixture   # rebuild the graph from the seed and compare it with fixtures/census.rl
./demo reset            # copy the fixture to a writable store in work/demo.rl
./demo inspect          # node and relationship counts, plus every cited source passage
npm run gate1           # the ranking experiment on a tiny graph: 8 checks across 10 processes
```

`fixtures/census.rl` is a native Relate store. The inputs that build it are public: `fixtures/seed/census.json` (the authored exercises and learners) and `sources/manifest.json` (the attributed Census passages). The demo never writes to the fixture. `./demo reset` makes a copy, and that copy is what gets changed.

### Reading the store without Node

The answers both learners gave are stored in the graph. The query below is `queries/judge/attempts.cypher`. It has been run through the Node binding. Running it with the standalone Relate CLI (`relate`, the 1.5.0 release that matches the binding) has not yet been tested.

```sh
relate --read-only --database fixtures/census.rl "
  MATCH (l:Learner)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x:ExerciseVersion)-[:TARGETS]->(s:Skill),
        (a)-[:SELECTED]->(o:Option)
  RETURN l.name AS learner, a.seq AS seq, a.id AS event, x.id AS exercise,
         o.key AS chose, a.correct AS correct, s.id AS skill
  ORDER BY learner, seq"
```

### Backlog

The backlog is tracked with [Beads](https://github.com/gastownhall/beads) in `.beads/issues.jsonl`. From a fresh clone with `bd` installed (tested with bd 1.3.0):

```sh
bd bootstrap --yes   # restore the issue database from the repository
bd ready             # list work with no open blockers
```

## Scope

- One briefing goal, a small hand-written exercise menu, and two synthetic learners. No real learner records.
- A fixed, readable priority rule over the graph. No model calls and no probabilistic readiness estimates.
- A recommendation picks a useful next exercise. It does not claim the learner has mastered anything.

## Sources

The teaching content comes from the Census Bureau's Census Academy webinars:
[Introduction to the American Community Survey (August 2025)](https://www.census.gov/data/academy/webinars/2025/introduction-to-acs.html) and
[Using ACS Estimates and Margins of Error (March 2026)](https://www.census.gov/data/academy/webinars/2026/using-acs-estimates-margins-of-error.html).
Facts taken from them will be attributed to the page or slide they come from. The briefing goal, prompts, exercises and learners are written for this example and are not Census Bureau material.

## Licence

Code is released under the [MIT Licence](LICENSE).
