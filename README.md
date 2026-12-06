# What should I study next?

> Two learners, the same score, and 15 minutes before a briefing. What should each practise next, and why that instead of something else?

This is a small, standalone example built on the embedded [Relate](https://relatedb.ai/) graph database. It uses two worked comparisons from the U.S. Census Bureau's public American Community Survey (ACS) webinars:

- **Median household income** in two hypothetical block groups. In the Bureau's worked test, the larger estimate does not establish a difference.
- **Median age** in the US and New York State. Here the Bureau's worked comparison finds a statistically significant difference.

Every figure and finding is quoted verbatim from the published webinar materials, with its PDF page. See `sources/manifest.json` and `sources/VERIFICATION.md`.

Two synthetic learners each answered three earlier questions and scored 2/3. Learner A claimed a difference the margins of error could not support. Learner B held back a comparison the evidence did support. One Cypher query, run over the same menu of exercises, recommends a different next exercise for each. It shows the earlier answer, the judgment that answer tested, and the Census teaching behind the choice. After a new answer is recorded, the query runs again in a new process and names the attempt that changed the recommendation.

## Try it

Tested with Node 22.23.3 and `@relate/relate` 1.5.0 on linux-arm64.

```sh
npm ci
./demo reset                              # fresh writable copy of the graph in work/demo.rl
./demo compare A B --minutes 15           # same goal, menu, budget and score; different next exercise
./demo why dec.a.1 --alternative read     # A's earlier answer, the judgment it tested, the lesson, and why not the reading task
./demo practise dec.a.1                   # answer A's exercise yourself (or add --option b)
./demo plan A --minutes 15                # a new process reads the new answer from the file
./demo plan B --minutes 15                # B's recommendation depends only on B's work
./demo diff dec.a.1 dec.a.2               # which evidence changed A's ranking
./demo why dec.a.1                        # the original decision still shows the evidence it had
./demo inspect                            # nodes, relationships and source locators in the file
./demo query "MATCH (r:Recommendation)-[:CHOSE]->(x) RETURN r.id, x.id"   # any read-only Cypher
```

Every command takes `--json`. `scripts/terminal-run.sh` runs the whole sequence above with a check on each step. It also runs a control that deletes one `TARGETS` relationship in a scratch copy: the exercise and its explanation both disappear, and the program is unchanged. `npm run check` runs everything: the seed validation, the fixture comparison, the smoke test, the Gate 1 experiment, the tests and the terminal run.

### How the choice is made

Inside the query, lower priority wins:

1. A goal skill whose latest answer was wrong.
2. A goal skill with no answer yet.
3. The two-case exercise, once both of its component skills have a correct latest answer.
4. Further practice on a skill already answered correctly.

Ties go by authored order, then id. Only exercises that fit the time budget, and that the learner has not attempted, are eligible. If a learner's need has no fresh exercise left, the need is reported, not dropped. Each decision is stored in the graph as a `Recommendation` node. It holds every ranked `Candidate` row, linked to the attempts and source passages behind it, so `why` and `diff` read stored records and never re-rank.

`fixtures/census.rl` is a native Relate store. The inputs that build it are public: `fixtures/seed/census.json` (the authored exercises and learners) and `sources/manifest.json` (the attributed Census passages). The demo never writes to the fixture. `./demo reset` makes a copy, and that copy is what gets changed. `./demo verify-fixture` rebuilds the store from the inputs and compares it with the shipped file by logical id.

### Reading the store without Node

The answers both learners gave are stored in the graph. The query below is `queries/judge/attempts.cypher`, and `./demo query queries/judge/attempts.cypher` runs it through the Node binding. It has not yet been tested with the standalone Relate CLI (`relate` 1.5.0). The CLI's Linux build needs glibc 2.39 or newer (for example Ubuntu 24.04 or Debian 13). Open the shipped fixture read-only, or use a copy: opening an older store with a newer engine may migrate it in place.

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
Each fact is attributed to the PDF page or slide it comes from. The briefing goal, prompts, exercises and learners are written for this example and are not Census Bureau material.

## Licence

Code is released under the [MIT Licence](LICENSE).
