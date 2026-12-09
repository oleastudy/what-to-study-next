# What should I study next?

> Two students are preparing for the same exam. Both scored 2/3 on the practice quiz, and each has 15 minutes to study next. What should each practise next, and why that instead of something else?

**Demo video (2 min):** https://youtu.be/1CWPpegQgnI

**Quick look:** the ranking is one Cypher query, [`queries/plan.cypher`](queries/plan.cypher). The graph is one file, `fixtures/census.rl`; `./demo inspect --store fixtures/census.rl` summarises it after `npm ci`. Then follow [Setup and run](#setup-and-run).

## Use case

A score says how many answers were wrong, not which ones. Two students with the same score can need different practice, and a student with little time needs the one exercise that matters most, with a reason they can check. This example keeps the course and each student's answers in an embedded [Relate](https://relatedb.ai/) graph, recommends the next exercise from that graph, and stores each recommendation with the answers and sources behind it.

The course uses two worked comparisons from the U.S. Census Bureau's public American Community Survey (ACS) webinars:

- **Median household income** in two hypothetical block groups. In the Bureau's worked test, the larger estimate does not establish a difference.
- **Median age** in the US and New York State. Here the Bureau's worked comparison finds a statistically significant difference.

Every figure and Bureau finding used here rests on a verbatim, page-cited quotation from the published webinar materials. See `sources/manifest.json` and `sources/VERIFICATION.md`. The confidence intervals in the exercises were calculated for this example.

Two synthetic students, Alice and Bob, are preparing for the same exam. Each answered the same three practice questions and scored 2/3. Alice claimed a difference the margins of error could not support. Bob held back a comparison the evidence did support. In the graph they are `Learner` nodes `learner.a` and `learner.b`, and the commands call them `A` and `B`. One Cypher query, run over the same menu of exercises and the same 15 minutes, recommends one next exercise for each, and the two differ. Each recommendation can be explained: the earlier answer that decided it, the judgment that answer tested, and the Census passage it rests on. After a new answer is recorded, `plan` reruns the Cypher ranking in a new process, and `diff` compares the two saved decisions to identify the new evidence.

The relationships that matter are the ones from a student's answer to the skill it tested, from that skill to the exam goal and to the exercises that practise it, and from each exercise to the passage that supports it.

## How it uses Relate

- **Mode: single file.** The graph is one Relate file, `fixtures/census.rl`, opened in process through the Node binding (`@relate/relate` 1.5.0). There is no server and no account.
- **Why this mode:** a single file can be committed, so you get exactly the graph the demo uses and can inspect it without rebuilding it or starting a server. Each command opens the file in a new process, so every result shows what was persisted, not what a process held in memory. Copying the file gives a scratch graph to experiment on, and the standalone `relate` CLI can open the same file read-only.
- **What the graph models:**
  - *Course context:* a `Goal` that `REQUIRES` three `Skill`s; `ExerciseVersion`s that `TARGETS` (or, for the two-case exercise, `DRAWS_ON`) skills, `OFFERS` `Option`s and are `SUPPORTED_BY` source `Passage`s; each passage `BELONGS_TO` a `Lesson` (a webinar), and the Bureau's `Fact`s and `Conclusion`s are `STATED_IN` passages.
  - *Student activity:* each `Learner` `PURSUES` the goal and `MADE` `Attempt`s, each of which `ANSWERED` an exercise and `SELECTED` an option.
  - *Decisions:* each `Recommendation` is stored `FOR_LEARNER` and `FOR_GOAL`. It `CHOSE` one exercise, `CONSIDERED` an alternative, and `HAS_CANDIDATE` a ranked `Candidate` row for each eligible exercise. Each candidate `USED` the attempt behind it, and is `ABOUT` a skill and `OF` an exercise. Unmet needs are stored as `Need` nodes. Each decision also stores an `Exclusion` for every other menu exercise that serves its goal, with the reason and the attempts behind it, and lists the menu exercises outside the goal on the decision itself, so an old explanation does not depend on later course edits. An answer given to a recommended exercise is `PROMPTED_BY` that recommendation.
- **Relate features used:** parameterised Cypher (every query the commands run is a file in `queries/`), explicit transactions for the writes that record decisions and answers, read-only opens for every read command, the standalone CLI for reading the file without Node, and Relate's Python visualiser (`relate.viz`) for drawing a stored decision.

## Setup and run

You need Node 22 and npm. Tested with Node 22.23.3 and `@relate/relate` 1.5.0 on linux-arm64, and reproduced independently on linux-x64. No API keys or paid services are used.

```sh
npm ci
./demo reset                              # fresh writable copy of the graph in work/demo.rl
./demo compare A B --minutes 15           # same goal, menu, budget and score; different next exercise
./demo why dec.a.1 --alternative read     # Alice's earlier answer, the judgment it tested, the source, and why not the reading task (--full for more)
./demo practise dec.a.1                   # answer Alice's exercise yourself (or add --option b)
./demo plan A --minutes 15                # reruns the Cypher ranking in a new process, reading the new answer from the file
./demo plan B --minutes 15                # Bob's recommendation depends only on Bob's work
./demo diff dec.a.1 dec.a.2               # compares the two saved decisions and identifies the new evidence
./demo why dec.a.1                        # the original decision still shows the evidence it had
./demo practise dec.b.2 --option a        # Bob answers his age exercise correctly
./demo plan B --minutes 15                # Bob reaches the same two-case exercise by his own route
./demo inspect                            # nodes, relationships and source locators in the file
./demo query "MATCH (r:Recommendation)-[:CHOSE]->(x) RETURN r.id, x.id"   # any read-only Cypher
```

Every command takes `--json`. `scripts/terminal-run.sh` runs the whole sequence above with a check on each step. It also runs the one-link control below. `npm run check` runs everything: the seed validation, the fixture comparison, the smoke test, the Gate 1 experiment, the tests and the terminal run. `npm run scale` (about 35 seconds, not part of the check) runs the same decisions over a synthetic semester: 4 courses, 128 lectures and 400 students. It records per-decision timings and checks that every decision rests only on that student's answers. `docs/scale-run.md` has the recorded run, including where the rule sends most students in a course to the same first exercise.

### Try changing one link

Alice still needs practice deciding when an income comparison can be defended. On a scratch copy, remove the one relationship that says the income headline exercise practises that skill, then run the same planner again. Before you look: what happens to the exercise, and what happens to Alice's need?

```sh
./demo reset                              # if you have not already
cp fixtures/census.rl work/control.rl     # a scratch copy
DEMO_STORE=work/control.rl ./demo plan A --minutes 15
./demo query --store work/control.rl --write \
  "MATCH (:ExerciseVersion {id: 'ex.income-headline.v1'})-[t:TARGETS]->(:Skill) DELETE t"
DEMO_STORE=work/control.rl ./demo plan A --minutes 15
```

<details>
<summary>What happens</summary>

Before the change:

```
Next:        ex.income-headline.v1 (10 min)
  because    the latest answer on this skill was wrong [skill.withhold-claim]
  evidence   evt.a.2 on item.income-claim.v1 (wrong)
```

After the change:

```
Next:        ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.a.1 on item.read-income.v1 (correct)
...
Still to work on: skill.withhold-claim (latest answer evt.a.2 was wrong): no fresh exercise for this need
```

The exercise drops out of the ranking. Alice's need is still reported, with no fresh exercise available for it, and the pick falls back to further reading practice. No code changed: the advice that rested on that one relationship changed, and nothing else did. `scripts/terminal-run.sh` runs this control and checks both results.

</details>

## Where the data lives

- `fixtures/census.rl`: the shipped Relate store, with the course, both students' quiz answers and nothing else. The demo commands refuse to write to it.
- `work/demo.rl`: the writable copy that `./demo reset` makes (not committed). Recommendations and new answers are written here.
- `fixtures/seed/census.json` (the authored exercises and students) and `sources/manifest.json` (the attributed Census passages): the public inputs that build the fixture. Only `./demo seed` rebuilds the fixture itself, and `./demo verify-fixture` rebuilds the store from the inputs and compares it with the shipped file by logical id.

Exercise versions, options and passages are treated as immutable, and a changed exercise gets a new version id. This is a convention of the seed, not something the store enforces. The answer, skill, rank and order behind each decision are stored on the decision itself.

Adding course material is a change to the data, not the code. A new exercise needs an id, a duration, a place in the authored order, its `TARGETS` (or `DRAWS_ON`) links to skills, and the passage that supports it. The next `plan` ranks it with everything else, and earlier decisions keep what they stored.

### Reading the store without Node

The answers both students gave are stored in the graph. The query below is `queries/judge/attempts.cypher`, and `./demo query --store fixtures/census.rl queries/judge/attempts.cypher` runs it read-only through the Node binding. The standalone Relate CLI (`relate` 1.5.0) gives the same 6 rows; `docs/relate-cli.md` has the recorded run. The CLI's Linux build needs glibc 2.39 or newer (for example Ubuntu 24.04 or Debian 13). Open the shipped fixture read-only, or use a copy: opening a store with a different engine version may migrate it in place.

```sh
relate --read-only --database fixtures/census.rl "
  MATCH (l:Learner)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x:ExerciseVersion)-[:TARGETS]->(s:Skill),
        (a)-[:SELECTED]->(o:Option)
  RETURN l.name AS learner, a.seq AS seq, a.id AS event, x.id AS exercise,
         o.key AS chose, a.correct AS correct, s.id AS skill
  ORDER BY learner, seq"
```

### Seeing a decision in Relate's visualiser

After the run above, `scripts/viz.py` draws stored decisions with Relate's Python visualiser. It opens `work/demo.rl` read-only, runs `queries/judge/decision-path.cypher` and writes `work/viz.html`. The page shows each decision, its chosen exercise, the answers it used, and the skills those answers tested. This step is optional and needs Python 3.9 or newer.

```sh
pip install relate-db==1.5.0 neo4j-viz==1.14.0   # in a virtual environment
python3 scripts/viz.py dec.a.2 dec.b.3           # both students' final decisions, side by side
```

## How the choice is made

Inside the query, lower priority wins:

1. A goal skill whose latest answer was wrong.
2. A goal skill with no answer yet.
3. The two-case exercise, once both of its skills have a correct latest answer.
4. Further practice on a skill whose latest answer was correct.

Ties go by authored order, then id. `--minutes` is the time the student has available, and each exercise's duration is an authored estimate. Only exercises that fit the time budget, and that the student has not attempted, are eligible. If a need has no fresh exercise left, or only exercises over the budget, the need is still reported. Source passages explain the choice; they play no part in ranking. Each decision is stored in the graph as a `Recommendation` node. It holds every ranked `Candidate` row, linked to the attempts and source passages behind it, so `why` and `diff` read stored records and never re-rank. Each decision accepts one answer (`practise`). After that, or once newer evidence exists, run `plan` again.

## Backlog

The backlog is tracked with [Beads](https://github.com/gastownhall/beads) in `.beads/issues.jsonl`. From a fresh clone with `bd` installed (tested with bd 1.3.0):

```sh
bd bootstrap --yes   # restore the issue database from the repository
bd ready             # list work with no open blockers
```

## Scope

- One exam goal, a small hand-written exercise menu, and two synthetic students. No real student records.
- A fixed, readable priority rule over the graph. No model calls and no probabilistic readiness estimates.
- A recommendation picks a useful next exercise. It does not claim the student has mastered anything.

## Sources

The teaching content comes from the Census Bureau's Census Academy webinars:
[Introduction to the American Community Survey (August 2025)](https://www.census.gov/data/academy/webinars/2025/introduction-to-acs.html) and
[Using ACS Estimates and Margins of Error (March 2026)](https://www.census.gov/data/academy/webinars/2026/using-acs-estimates-margins-of-error.html).
Each fact is attributed to the PDF page or slide it comes from. The exam goal, prompts, exercises and students are written for this example and are not Census Bureau material.

## Licence

Code is released under the [MIT Licence](LICENSE).
