# Synthetic scale run

Recorded 2026-12-07 (Node v22.23.3, @relate/relate 1.5.0, linux-arm64); decision timings and store sizes re-recorded 2026-12-08, after decisions began storing exclusions. Run with:

```sh
npm run scale
```

`scripts/scale.mjs` generates a semester-sized graph and runs the product's own `queries/plan.cypher` and `decide()` from `src/decisions.mjs` over it. The script does not modify or replace them. Every course, lecture, skill, exercise, passage and student below is synthetic. The store is written to `work/scale/scale.rl` (git-ignored) and the numbers to `work/scale/summary.json`. The command is not part of `npm run check`: it takes about 35 seconds.

## Generated graph (seed 20261207, same counts every run)

4 courses, each 16 weeks x 2 lectures = 32 lectures, 128 lectures in all. Per lecture: 1 Lesson with 3 Passages, 2 Skills, 1 quiz item per skill (not on the menu), 2 single-skill exercises (5-10 min), 1 integration exercise drawing on both of the lecture's skills (12-15 min), 3 Options per item with one correct key and CITES to passages. Each course has one Goal (its exam) that REQUIRES all 64 of its skills. 100 students per course, 400 in all, each PURSUING exactly one course goal. Histories cover weeks 1-10: per covered lecture, a quiz answer on the first skill, a 50% chance on the second, and a 25% chance of one menu exercise, with correctness drawn from a seeded per-student, per-skill level. The generated data has the same sha256 on every run (`9f5b4a7f8c5d…`).

| | count |
| --- | ---: |
| Nodes | 17,780 |
| Relationships | 49,850 |
| Attempts (MADE, ANSWERED, SELECTED each 14,048) | 14,048 |
| ExerciseVersion / Option / Passage / Skill | 640 / 1,920 / 384 / 256 |
| Store file after build | 8.9 MiB |
| Store file after 400 decisions | 40.6 MiB (62,786 nodes, 270,358 relationships) |
| Build time (generate and load) | 4.0 s |

## Decisions: one per student, through `decide()`

`decide(conn, { ref, minutes: 15, at })` for each of the 400 students, each a persisted Recommendation with its Candidate rows USED-linked to attempts. Each decision ranked 62 candidates on average (max 73). Each also stored an Exclusion for every other menu exercise in its course (34 on average, 13,605 in all, with 12,106 USED links to the attempts behind them), and listed the 288 menu exercises of the other three courses on the Recommendation itself.

| | per decision |
| --- | ---: |
| p50 | 78 ms |
| p95 | 103 ms |
| max | 335 ms |
| total, 400 decisions | 32.7 s |

Timings vary from run to run: across seven full runs on this machine, p50 was 72-81 ms and p95 82-125 ms. The table is the last of those runs. Before decisions stored exclusions, p50 was 54-59 ms; run alternately with that version on the same machine, p50 was 56-57 ms before and 74-77 ms after, so storing the exclusions adds about 30-35% per decision. Of that, the exclusions query takes about 7-9 ms, writing the Exclusion nodes about 2 ms, and the larger store makes the existing queries about 3 ms slower by the end of the run.

Each decision runs the plan, needs, exclusions, latest-seq and score queries and writes the Recommendation. The same run with 8 students per course (4,483 nodes) had a p50 of 43 ms. With 12.5 times as many students (100 per course rather than 8, and about four times as many nodes), the p50 rose from 43 to 59 ms, about 37% per decision (one run each, both before decisions stored exclusions). Course size per student is the same in both runs. Each decision ranks the eligible menu exercises of the student's course: not yet attempted, and integration exercises only once both of their skills have a correct latest answer. That was 62 on average and 73 at most, out of a 96-exercise menu, so at most 96 rows can be ranked, below `rank()`'s limit of 100, and nothing was cut off. A larger course would be cut at 100 without a warning.

The first recording of this run took 1,353 ms per decision (p50). Two causes were found and fixed in the queries, with the same results:

- `latest-seq` looked for existing decision ids by scanning every node. It now scans only Recommendation, Candidate and Need nodes (about 700 ms to 5 ms here). That scan still grows with the number of stored decisions: 24,795 Candidate nodes by the end of this run.
- `plan` and `needs` found each skill's latest answer with a pattern that compared every attempt with every other. They now collect the student's attempts on the skill and keep the one with the highest seq, then id (`plan` about 230 ms to 14 ms, `needs` about 100 ms to 4 ms).

Before the change, both versions of `plan` and `needs` were run on this graph for 40 students, at two cutoffs and two budgets: all 160 full rankings and need lists were identical. `tests/f6-latest.test.mjs` pins the seq-then-id rule.

## Checks

| Check | Result |
| --- | --- |
| One persisted Recommendation per student | pass: 400 for 400 learners |
| Replay in a new process: the file is reopened read-only, the stored cutoff and budget are re-ranked with the same query for 20 students | pass: 20/20 same chosen exercise, 20/20 same ordered list of candidate exercise ids (tiers and evidence are not compared) |
| Isolation: every attempt reachable from a Recommendation was MADE by that Recommendation's own learner | pass: 12,942 Candidate USED links, 800 Recommendation USED links, 6,206 Need USED links and 12,106 Exclusion USED links checked over 400 Recommendations; 0 foreign |
| Choices differ within a course: more than one chosen exercise in every course | pass: 13, 11, 11 and 11 distinct chosen exercises across the 100 students of courses 1-4 (spread below) |
| Control, on a scratch copy: one new correct answer for one student, then all 100 students of that course re-decided. The script takes the first student whose decision has at least two priority-1 candidates (`learner.s0001`) and answers their winning skill (`skill.c1.w01l1.a`) correctly, so that student's pick must move | pass: the other 99 students chose the same exercise as before; `learner.s0001` moved from `ex.c1.w01l1.a` to `ex.c1.w02l2.a` |

Winning tiers over the 400 decisions: tier 1 (latest answer wrong) 400, tiers 2, 3 and 4 none. Every student had between 3 and 28 goal skills whose latest answer was wrong (mean 15.5; the Need rows), giving 3 to 26 priority-1 candidates per decision (mean 13; the gap is skills whose menu exercise the student had already attempted), and tier 1 outranks the rest, so the other tiers appear only below the winner. Of the 13,076 tier-2 candidates, 9,600 are skills from weeks 11-16, not yet taught, and 3,476 are skills from weeks 1-10 that the student never answered (the second skill of a lecture is quizzed only half the time).

Within tier 1, ties go to authored order, so each student gets the earliest lecture they missed. The picks therefore cluster early:

| | course 1 | course 2 | course 3 | course 4 |
| --- | ---: | ---: | ---: | ---: |
| picks from week 1 (of 100) | 72 | 83 | 78 | 80 |
| picks from weeks 1-2 | 91 | 95 | 94 | 96 |
| students given the single most common exercise | 41 | 55 | 51 | 41 |

Each pick rests on that student's own wrong answer, but at this size the rule sends about half of a course to the same first exercise.

Every menu exercise here takes 5-15 minutes and the budget is 15, so the budget filter excluded nothing in this run.

## Limitations

The content is synthetic and the answer histories are generated, so the pattern of tiers reflects the generator's correctness rates, not real learners. Timings are from one machine, one process and one run. Each student pursues one goal; allocation across several goals is not built or tested. The control and the replay show that decisions are deterministic and per-student at this size. Two sizes were timed; that is not a growth curve.
