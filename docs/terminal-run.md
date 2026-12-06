# Terminal run from a fresh clone

Recorded 2026-12-06 from a fresh, signed-out clone of github.com/oleastudy/what-to-study-next at acec1d7 (Node v22.23.3, @relate/relate 1.5.0, linux-arm64), with:

```sh
git clone https://github.com/oleastudy/what-to-study-next.git && cd what-to-study-next
npm ci && npm run check
```

This is the `scripts/terminal-run.sh` part of that output. Each `./demo` line is a separate process reopening the same `.rl` file.

```text
━━ 1. Start clean, then compare two learners with the same 2/3 score
$ ./demo reset
Fresh writable store work/demo.rl (copied from fixtures/census.rl; fixture unchanged, sha256 d579105af1d2…)

━━ 1. (continued)
$ ./demo compare A B --minutes 15
Same goal: yes · same menu and budget (15 min) · same score: yes · different next exercise: yes

  Learner A · decision dec.a.1 · 15 min · evidence up to event 3
  Score so far: 2/3 (the score plays no part in the choice)
  Next:        ex.income-headline.v1 (10 min)
    because    the latest answer on this skill was wrong [skill.withhold-claim]
    evidence   evt.a.2 on item.income-claim.v1 (wrong)
  Alternative: ex.read-age.v1 (8 min)
    because    the latest answer on this skill was correct [skill.read-estimate]
    evidence   evt.a.1 on item.read-income.v1 (correct)
  Explain:     ./demo why dec.a.1

  Learner B · decision dec.b.1 · 15 min · evidence up to event 3
  Score so far: 2/3 (the score plays no part in the choice)
  Next:        ex.age-sentence.v1 (10 min)
    because    the latest answer on this skill was wrong [skill.defend-comparison]
    evidence   evt.b.3 on item.age-claim.v1 (wrong)
  Alternative: ex.read-age.v1 (8 min)
    because    the latest answer on this skill was correct [skill.read-estimate]
    evidence   evt.b.1 on item.read-income.v1 (correct)
  Explain:     ./demo why dec.b.1
   ✓ same goal, budget and score; different next exercise
   ✓ A is sent to the income headline, on evidence evt.a.2
   ✓ B is sent to the age sentence, on evidence evt.b.3

━━ 2. Why A's exercise, and why not the simpler reading task?
$ ./demo why dec.a.1 --alternative read
Decision dec.a.1 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.income-headline.v1 (10 min), rank 1, priority 1: the latest answer on this skill was wrong
  Task:      Further practice on the income case: choose a headline you can defend.
  Earlier answer: evt.a.2 (event 2) on item.income-claim.v1
    Prompt:  Your briefing compares median household income in two hypothetical block groups: block group 1 is $37,284 ± $20,922 and block group 5 is $76,850 ± $47,200. Which sentence, with its reason, can you defend?
    Chose (a): Block group 5 has the higher median income, because its estimate is more than twice block group 1's.
    Key:     wrong. A large gap between estimates is not enough on its own. With these margins of error, the Bureau's test finds no statistically significant difference.
  Judgment tested: skill.withhold-claim (Withhold a comparison when the uncertainty is too large)
  Teaching: psg.slide-bg1, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 1 37,284 +/-20,922"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Teaching: psg.slide-bg5, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 5 76,850 +/-47,200"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Teaching: psg.income-not-different, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "The red “NO” in the statistically different column tells us that they are not statistically different from each other."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10

Alternative shown: ex.read-age.v1 (8 min), rank 2, priority 4: the latest answer on this skill was correct
  Task:      Read one estimate and its margin of error.
  Earlier answer: evt.a.1 (event 1) on item.read-income.v1
    Prompt:  A table reports the median household income of block group 1 as $37,284 ± $20,922 (ACS, 90 percent margin of error). Which reading is correct?
    Chose (a): The estimate is $37,284 and the margin of error is also in dollars, so the 90 percent confidence interval runs from $16,362 to $58,206.
    Key:     correct. ACS margins of error are in the same units as the estimate and are published at 90 percent confidence. Estimate plus or minus MOE gives the interval.
  Judgment tested: skill.read-estimate (Read an ACS estimate with its margin of error)
  Teaching: psg.age-values, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "This example uses 2024 ACS 1-year data. So the median age for the U.S. is 39.2 while the median age for the total population of New York is 40.1."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  Teaching: psg.age-moes, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "For the U.S. MOE, 0.1 squared is 0.01. For New York MOE, 0.2 squared equals 0.04."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  Teaching: psg.moe-plusminus, Using American Community Survey Estimates and Margins of Error, transcript PDF p7
    "our MOEs are always displayed with a plus or minus sign. Now this is a good clue to remember that the estimate plus or minus the margin of error provides the confidence interval."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7

Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1 (recent_miss) comes before priority 4 (further_practice).

Rule (lower priority number wins):
  1 recent miss on a goal skill
  2 untested goal skill
  3 two-case exercise, once both component skills have a correct latest answer
  4 further practice on a skill already answered correctly
  ties: authored order, then id; only exercises within the time budget and not yet attempted

Result path:
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.2)-[:ANSWERED]->(item.income-claim.v1)-[:TARGETS]->(skill.withhold-claim)<-[:REQUIRES]-(goal.census-briefing)
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:CITES]->(psg.slide-bg1, psg.slide-bg5, psg.income-not-different)
   ✓ shows A's earlier wrong answer
   ✓ names the judgment it tested
   ✓ cites the Census teaching with a page
   ✓ says why the reading task ranks lower
   ✓ gives a result path with stable ids

━━ 3. A practises the chosen exercise (non-interactive form: --option)
$ ./demo practise dec.a.1 --option b
Recorded evt.a.4 (event 4) for learner.a: ex.income-headline.v1, option b, correct.
  This reports the estimates without claiming more than the test supports.
Next: ./demo plan learner.a --minutes 15
   ✓ the answer is stored with an event id

━━ 4. A new process plans again for A
$ ./demo plan A --minutes 15
Learner A · decision dec.a.2 · 15 min · evidence up to event 4
Score so far: 3/4 (the score plays no part in the choice)
Next:        ex.match-both.v1 (15 min)
  because    every skill it combines has a correct latest answer [skill.defend-comparison + skill.withhold-claim]
  evidence   evt.a.3 on item.age-claim.v1 (correct), evt.a.4 on ex.income-headline.v1 (correct)
Alternative: ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.a.1 on item.read-income.v1 (correct)
Explain:     ./demo why dec.a.2
   ✓ A now gets the two-case exercise
   ✓ on A's new answer plus the age answer

━━ 4. (continued) B is planned from B's own work
$ ./demo plan B --minutes 15
Learner B · decision dec.b.2 · 15 min · evidence up to event 3
Score so far: 2/3 (the score plays no part in the choice)
Next:        ex.age-sentence.v1 (10 min)
  because    the latest answer on this skill was wrong [skill.defend-comparison]
  evidence   evt.b.3 on item.age-claim.v1 (wrong)
Alternative: ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.b.1 on item.read-income.v1 (correct)
Explain:     ./demo why dec.b.2
   ✓ B is unchanged
   ✓ B's evidence stops at B's own event 3

━━ 5. What changed between A's two decisions?
$ ./demo diff dec.a.1 dec.a.2
Learner A: dec.a.1 (evidence up to event 3, 15 min) -> dec.a.2 (evidence up to event 4, 15 min)
Before: ex.income-headline.v1 (priority 1, recent_miss)
After:  ex.match-both.v1 (priority 3, integration_ready)
New evidence:
  evt.a.4 (event 4) answered ex.income-headline.v1 with option b: correct; used by the new decision for rank 1 ex.match-both.v1
So: the new choice rests on new evidence evt.a.4.
Ranking changes:
  ex.income-headline.v1: rank 1, priority 1 -> not a candidate
  ex.match-both.v1: not a candidate -> rank 1, priority 3
   ✓ the winner moved
   ✓ to the two-case exercise
   ✓ because of the new attempt

━━ 5. (continued) The original explanation still shows the evidence it had
$ ./demo why dec.a.1
Decision dec.a.1 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.income-headline.v1 (10 min), rank 1, priority 1: the latest answer on this skill was wrong
  Task:      Further practice on the income case: choose a headline you can defend.
  Earlier answer: evt.a.2 (event 2) on item.income-claim.v1
    Prompt:  Your briefing compares median household income in two hypothetical block groups: block group 1 is $37,284 ± $20,922 and block group 5 is $76,850 ± $47,200. Which sentence, with its reason, can you defend?
    Chose (a): Block group 5 has the higher median income, because its estimate is more than twice block group 1's.
    Key:     wrong. A large gap between estimates is not enough on its own. With these margins of error, the Bureau's test finds no statistically significant difference.
  Judgment tested: skill.withhold-claim (Withhold a comparison when the uncertainty is too large)
  Teaching: psg.slide-bg1, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 1 37,284 +/-20,922"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Teaching: psg.slide-bg5, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 5 76,850 +/-47,200"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Teaching: psg.income-not-different, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "The red “NO” in the statistically different column tells us that they are not statistically different from each other."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10

Alternative shown: ex.read-age.v1 (8 min), rank 2, priority 4: the latest answer on this skill was correct
  Task:      Read one estimate and its margin of error.
  Earlier answer: evt.a.1 (event 1) on item.read-income.v1
    Prompt:  A table reports the median household income of block group 1 as $37,284 ± $20,922 (ACS, 90 percent margin of error). Which reading is correct?
    Chose (a): The estimate is $37,284 and the margin of error is also in dollars, so the 90 percent confidence interval runs from $16,362 to $58,206.
    Key:     correct. ACS margins of error are in the same units as the estimate and are published at 90 percent confidence. Estimate plus or minus MOE gives the interval.
  Judgment tested: skill.read-estimate (Read an ACS estimate with its margin of error)
  Teaching: psg.age-values, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "This example uses 2024 ACS 1-year data. So the median age for the U.S. is 39.2 while the median age for the total population of New York is 40.1."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  Teaching: psg.age-moes, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "For the U.S. MOE, 0.1 squared is 0.01. For New York MOE, 0.2 squared equals 0.04."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  Teaching: psg.moe-plusminus, Using American Community Survey Estimates and Margins of Error, transcript PDF p7
    "our MOEs are always displayed with a plus or minus sign. Now this is a good clue to remember that the estimate plus or minus the margin of error provides the confidence interval."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7

Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1 (recent_miss) comes before priority 4 (further_practice).

Rule (lower priority number wins):
  1 recent miss on a goal skill
  2 untested goal skill
  3 two-case exercise, once both component skills have a correct latest answer
  4 further practice on a skill already answered correctly
  ties: authored order, then id; only exercises within the time budget and not yet attempted

Result path:
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.2)-[:ANSWERED]->(item.income-claim.v1)-[:TARGETS]->(skill.withhold-claim)<-[:REQUIRES]-(goal.census-briefing)
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:CITES]->(psg.slide-bg1, psg.slide-bg5, psg.income-not-different)
   ✓ the old decision still cites evt.a.2
   ✓ and does not mention the later answer

━━ 6. Inspect the file itself
$ ./demo inspect
Store work/demo.rl
Nodes:         Goal 1, Skill 3, Lesson 2, Passage 17, ExerciseVersion 7, Option 22, Learner 2, Attempt 7, Fact 4, Conclusion 2, Recommendation 4, Candidate 12, Need 3
Relationships: REQUIRES 3, BELONGS_TO 17, TARGETS 6, SUPPORTED_BY 20, OFFERS 22, DRAWS_ON 2, CITES 87, PURSUES 2, MADE 7, ANSWERED 7, SELECTED 7, STATED_IN 11, FOR_LEARNER 4, FOR_GOAL 4, HAS_CANDIDATE 12, CHOSE 4, CONSIDERED 4, USED 25, HAS_NEED 3, OF 12, ABOUT 16, PROMPTED_BY 1
Sources (passage, PDF page, used by exercises/options/facts):
  psg.age-moes               p12  3/0/2  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  psg.age-significant        p12  3/8/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  psg.age-values             p10  3/1/2  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  psg.bg1-hypothetical       p7   0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7
  psg.bg5-moe                p8   0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=8
  psg.critical-value         p5   0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=5
  psg.hypothetical-moes      p8   0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=8
  psg.income-cannot-conclude p8   0/2/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=8
  psg.income-not-different   p10  3/10/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  psg.intro-confidence       p6   1/1/0  https://www2.census.gov/about/training-workshops/2025/2025-08-20-intro-to-acs-transcript.pdf#page=6
  psg.intro-units            p6   1/3/0  https://www2.census.gov/about/training-workshops/2025/2025-08-20-intro-to-acs-transcript.pdf#page=6
  psg.moe-plusminus          p7   2/4/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7
  psg.slide-bg1              p16  2/0/1  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  psg.slide-bg5              p16  2/0/1  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  psg.slide-rule             p24  0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=24
  psg.slide-units            p8   0/0/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=8
  psg.test-rule              p12  0/4/0  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
   ✓ decisions and candidates are nodes in the store

━━ 6. (continued) A read-only query, run directly on the file
$ ./demo query MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:CHOSE]->(x:ExerciseVersion) RETURN r.id AS decision, l.name AS learner, r.cutoff AS evidence_to, x.id AS chose ORDER BY decision
decision  learner    evidence_to  chose                
--------  ---------  -----------  ---------------------
dec.a.1   Learner A  3            ex.income-headline.v1
dec.a.2   Learner A  4            ex.match-both.v1     
dec.b.1   Learner B  3            ex.age-sentence.v1   
dec.b.2   Learner B  3            ex.age-sentence.v1   
   ✓ lists every recorded decision

━━ Control: before the change (scratch copy)
$ env DEMO_STORE=work/control.rl ./demo plan A --minutes 15
Learner A · decision dec.a.1 · 15 min · evidence up to event 3
Score so far: 2/3 (the score plays no part in the choice)
Next:        ex.income-headline.v1 (10 min)
  because    the latest answer on this skill was wrong [skill.withhold-claim]
  evidence   evt.a.2 on item.income-claim.v1 (wrong)
Alternative: ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.a.1 on item.read-income.v1 (correct)
Explain:     ./demo why dec.a.1
   ✓ A's winner is the income headline

━━ Control: delete one TARGETS relationship
$ ./demo query --store work/control.rl --write MATCH (:ExerciseVersion {id: 'ex.income-headline.v1'})-[t:TARGETS]->(:Skill) DELETE t
(no rows)  {"nodes_created":0,"nodes_deleted":0,"relationships_created":0,"relationships_deleted":1,"properties_set":0,"labels_added":0,"labels_removed":0,"indexes_added":0,"indexes_removed":0,"constraints_added":0,"constraints_removed":0}

━━ Control: after the change
$ env DEMO_STORE=work/control.rl ./demo plan A --minutes 15
Learner A · decision dec.a.2 · 15 min · evidence up to event 3
Score so far: 2/3 (the score plays no part in the choice)
Next:        ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.a.1 on item.read-income.v1 (correct)
Alternative: ex.age-sentence.v1 (10 min)
  because    the latest answer on this skill was correct [skill.defend-comparison]
  evidence   evt.a.3 on item.age-claim.v1 (correct)
Open need:   skill.withhold-claim (latest answer evt.a.2 was wrong): no fresh exercise for this need
Explain:     ./demo why dec.a.2
   ✓ the income headline is no longer a candidate
   ✓ A's need is still reported, with nothing fresh to practise

━━ Control: the new decision's explanation no longer mentions it
$ env DEMO_STORE=work/control.rl ./demo why dec.a.2
Decision dec.a.2 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.read-age.v1 (8 min), rank 1, priority 4: the latest answer on this skill was correct
  Task:      Read one estimate and its margin of error.
  Earlier answer: evt.a.1 (event 1) on item.read-income.v1
    Prompt:  A table reports the median household income of block group 1 as $37,284 ± $20,922 (ACS, 90 percent margin of error). Which reading is correct?
    Chose (a): The estimate is $37,284 and the margin of error is also in dollars, so the 90 percent confidence interval runs from $16,362 to $58,206.
    Key:     correct. ACS margins of error are in the same units as the estimate and are published at 90 percent confidence. Estimate plus or minus MOE gives the interval.
  Judgment tested: skill.read-estimate (Read an ACS estimate with its margin of error)
  Teaching: psg.age-values, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "This example uses 2024 ACS 1-year data. So the median age for the U.S. is 39.2 while the median age for the total population of New York is 40.1."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  Teaching: psg.age-moes, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "For the U.S. MOE, 0.1 squared is 0.01. For New York MOE, 0.2 squared equals 0.04."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  Teaching: psg.moe-plusminus, Using American Community Survey Estimates and Margins of Error, transcript PDF p7
    "our MOEs are always displayed with a plus or minus sign. Now this is a good clue to remember that the estimate plus or minus the margin of error provides the confidence interval."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7

Alternative shown: ex.age-sentence.v1 (10 min), rank 2, priority 4: the latest answer on this skill was correct
  Task:      Further practice on the age case: decide whether a sentence can stay.
  Earlier answer: evt.a.3 (event 3) on item.age-claim.v1
    Prompt:  Your briefing compares 2024 ACS 1-year median age: the US is 39.2 ± 0.1 years and New York State is 40.1 ± 0.2 years. Which sentence, with its reason, can you defend?
    Chose (a): New York State's median age is higher than the national median: the Bureau's test finds the difference statistically significant at 90 percent confidence.
    Key:     correct. The comparison is supported by the Bureau's worked test, so it can be stated.
  Judgment tested: skill.defend-comparison (Recognise when a comparison can be defended)
  Teaching: psg.age-values, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "This example uses 2024 ACS 1-year data. So the median age for the U.S. is 39.2 while the median age for the total population of New York is 40.1."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  Teaching: psg.age-moes, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "For the U.S. MOE, 0.1 squared is 0.01. For New York MOE, 0.2 squared equals 0.04."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  Teaching: psg.age-significant, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "Since 4.02 is greater than 1, we can say with 90 percent confidence that the median age of the population of New York is statistically different than the national median age."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12

Why ex.read-age.v1 ranks above ex.age-sentence.v1: same priority (further_practice); authored order 1 comes before 3.
Open need: skill.withhold-claim (latest answer evt.a.2 was wrong): no fresh exercise for this need.

Rule (lower priority number wins):
  1 recent miss on a goal skill
  2 untested goal skill
  3 two-case exercise, once both component skills have a correct latest answer
  4 further practice on a skill already answered correctly
  ties: authored order, then id; only exercises within the time budget and not yet attempted

Result path:
  (dec.a.2)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.1)-[:ANSWERED]->(item.read-income.v1)-[:TARGETS]->(skill.read-estimate)<-[:REQUIRES]-(goal.census-briefing)
  (dec.a.2)-[:HAS_CANDIDATE]->(rank 1)-[:CITES]->(psg.age-values, psg.age-moes, psg.moe-plusminus)
   ✓ no row for the removed exercise

TERMINAL RUN PASS
```
