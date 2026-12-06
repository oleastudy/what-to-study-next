# What should I study next?

> Two learners, the same score, and 15 minutes before a briefing. What should each practise next, and why that instead of something else?

This is a small, standalone example built on the embedded [Relate](https://relatedb.ai/) graph database. It uses two worked comparisons from the U.S. Census Bureau's public American Community Survey (ACS) webinars:

- **Median household income** in two hypothetical block groups. In the Bureau's worked test, the larger estimate does not establish a difference.
- **Median age** in the US and New York. Here the Bureau's worked comparison finds a statistically significant difference.

Figures and page references will be checked against the published webinar materials before they are added to the fixture.

Two synthetic learners each answered three earlier questions and scored 2/3. One claimed a difference the margins of error could not support. The other held back a comparison that the evidence did support. The same Cypher query, run over the same menu of exercises, should recommend a different next exercise for each learner. It should then show the earlier answer, the skill that answer tested, and the teaching passage behind the recommendation. After a new answer is recorded, running the query again should show what changed and which attempt changed it.

## Status

The project is in preparation, and nothing is runnable yet. The backlog is tracked with [Beads](https://github.com/gastownhall/beads) in `.beads/issues.jsonl`. From a fresh clone with `bd` installed (tested with bd 1.3.0):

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
