# Terminal run from a fresh clone

Recorded 2026-12-08 from a fresh, signed-out clone of github.com/oleastudy/what-to-study-next at b60ddea (Node v22.23.3, @relate/relate 1.5.0, linux-arm64), with:

```sh
git clone https://github.com/oleastudy/what-to-study-next.git && cd what-to-study-next
npm ci && npm run check
```

This is the `scripts/terminal-run.sh` part of that output. Each `./demo` line is a separate process reopening the same `.rl` file.

```text

━━ 1. Start clean, then compare two learners with the same 2/3 score
$ ./demo reset
Fresh writable store work/demo.rl (copied from fixtures/census.rl; fixture unchanged, sha256 10ce2dbceebf…)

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

Chosen: ex.income-headline.v1 (10 min), the latest answer on this skill was wrong
  Skill:   Withhold a comparison when the uncertainty is too large (skill.withhold-claim)
  Answer:  evt.a.2, event 2, on item.income-claim.v1: chose (a), wrong
  Source:  "The red “NO” in the statistically different column tells us that they are not statistically different from each other."
           Using American Community Survey Estimates and Margins of Error, transcript PDF p10 (psg.income-not-different)
  Context: The sentences before it on this page name the pair: block group 1 ($37,284) and block group 5 ($76,850) median household incomes, tested and found not statistically different. (our summary, not a quotation)
  Graph:   (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.2)-[:ANSWERED]->(item.income-claim.v1)-[:TARGETS]->(skill.withhold-claim)

Alternative shown: ex.read-age.v1 (8 min), the latest answer on this skill was correct
  Skill:   Read an ACS estimate with its margin of error (skill.read-estimate)
  Answer:  evt.a.1, event 1, on item.read-income.v1: chose (a), correct
  Source:  "the margin of error provided by the Census Bureau are always in the same units as the respective estimates. For instance, a percent estimate will have a margin of error that's in percents, and a median income estimate will have a margin of error in dollars."
           Introduction to the American Community Survey, transcript PDF p6 (psg.intro-units)
  Context: Published ACS margins of error are in the same units as the estimate, so an income MOE is in dollars. (our summary, not a quotation)

Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1 (the latest answer on this skill was wrong) comes before priority 4 (the latest answer on this skill was correct).

More: ./demo why dec.a.1 --full   (prompts, rationales, all sources, the rule, the graph path)
   ✓ shows A's earlier wrong answer
   ✓ names the judgment it tested
   ✓ cites the Census source with its page
   ✓ says why the reading task ranks lower

━━ 2. (continued) The full record, with the graph path
$ ./demo why dec.a.1 --full
Decision dec.a.1 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.income-headline.v1 (10 min), rank 1, priority 1: the latest answer on this skill was wrong
  Task:      Back to the income case: choose a headline you can defend.
  Earlier answer: evt.a.2 (event 2) on item.income-claim.v1
    Prompt:  Your briefing compares median household income in two hypothetical block groups: block group 1 is $37,284 ± $20,922 and block group 5 is $76,850 ± $47,200. Which sentence, with its reason, can you defend?
    Chose (a): Block group 5 has the higher median income, because its estimate is more than twice block group 1's.
    Key:     wrong. A large gap between estimates is not enough on its own. With these margins of error, the Bureau's test finds no statistically significant difference.
  Judgment tested: skill.withhold-claim (Withhold a comparison when the uncertainty is too large)
  Source:   psg.slide-bg1, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 1 37,284 +/-20,922"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Source:   psg.slide-bg5, Using American Community Survey Estimates and Margins of Error, slides PDF p16
    "Block Group 5 76,850 +/-47,200"
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-presentation.pdf#page=16
  Source:   psg.income-not-different, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "The red “NO” in the statistically different column tells us that they are not statistically different from each other."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10

Alternative shown: ex.read-age.v1 (8 min), rank 2, priority 4: the latest answer on this skill was correct
  Task:      Read one estimate and its margin of error.
  Earlier answer: evt.a.1 (event 1) on item.read-income.v1
    Prompt:  In the Bureau's hypothetical example, block group 1 has a median household income estimate of $37,284 ± $20,922. Margins of error here are at the 90 percent confidence level, the level ACS uses. Which reading is correct?
    Chose (a): The estimate is $37,284 and the margin of error is also in dollars, so the 90 percent confidence interval runs from $16,362 to $58,206.
    Key:     correct. ACS margins of error are in the same units as the estimate and are published at 90 percent confidence. Estimate plus or minus MOE gives the interval.
  Judgment tested: skill.read-estimate (Read an ACS estimate with its margin of error)
  Source:   psg.age-values, Using American Community Survey Estimates and Margins of Error, transcript PDF p10
    "This example uses 2024 ACS 1-year data. So the median age for the U.S. is 39.2 while the median age for the total population of New York is 40.1."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
  Source:   psg.age-moes, Using American Community Survey Estimates and Margins of Error, transcript PDF p12
    "For the U.S. MOE, 0.1 squared is 0.01. For New York MOE, 0.2 squared equals 0.04."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  Source:   psg.moe-plusminus, Using American Community Survey Estimates and Margins of Error, transcript PDF p7
    "our MOEs are always displayed with a plus or minus sign. Now this is a good clue to remember that the estimate plus or minus the margin of error provides the confidence interval."
    https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=7

Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1 (the latest answer on this skill was wrong) comes before priority 4 (the latest answer on this skill was correct).

Rule (lower priority number wins):
  1 a goal skill whose latest answer was wrong
  2 a goal skill with no answer yet
  3 the two-case exercise, once both of its skills have a correct latest answer
  4 further practice on a skill whose latest answer was correct
  ties: authored order, then id; only unattempted exercises within the time budget

Result path:
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.2)-[:ANSWERED]->(item.income-claim.v1)-[:TARGETS]->(skill.withhold-claim)<-[:REQUIRES]-(goal.census-exam)
  (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:CITES]->(psg.slide-bg1, psg.slide-bg5, psg.income-not-different)

Not candidates (stored with the decision):
  ex.match-both.v1: its component skills did not all have a correct latest answer (skill.defend-comparison: evt.a.3 correct; skill.withhold-claim: evt.a.2 wrong)
   ✓ gives a result path with stable ids

━━ 3. A practises the chosen exercise (non-interactive form: --option)
$ ./demo practise dec.a.1 --option b
Recorded dec.a.1.answer (event 4) for learner.a: ex.income-headline.v1, option b, correct.
  This reports the estimates without claiming more than the test supports.
Next: ./demo plan learner.a --minutes 15
   ✓ the answer is stored with an event id

━━ 4. A new process plans again for A
$ ./demo plan A --minutes 15
Learner A · decision dec.a.2 · 15 min · evidence up to event 4
Score so far: 3/4 (the score plays no part in the choice)
Next:        ex.match-both.v1 (15 min)
  because    both skills it combines have a correct latest answer [skill.defend-comparison + skill.withhold-claim]
  evidence   evt.a.3 on item.age-claim.v1 (correct), dec.a.1.answer on ex.income-headline.v1 (correct)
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
Before: ex.income-headline.v1 (priority 1: the latest answer on this skill was wrong)
After:  ex.match-both.v1 (priority 3: both skills it combines have a correct latest answer)
New evidence:
  dec.a.1.answer (event 4) answered ex.income-headline.v1 with option b: correct; used by the new decision for rank 1 ex.match-both.v1
So: the new choice rests on new evidence dec.a.1.answer.
Ranking changes:
  ex.income-headline.v1: rank 1, priority 1 -> not a candidate (already attempted as dec.a.1.answer, and only exercises not yet attempted are eligible)
  ex.match-both.v1: not a candidate -> rank 1, priority 3 (before: its component skills did not all have a correct latest answer)
   ✓ the winner moved
   ✓ to the two-case exercise
   ✓ because of the new attempt
   ✓ and says why the old choice dropped out

━━ 5. (continued) The original explanation still shows the evidence it had
$ ./demo why dec.a.1
Decision dec.a.1 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.income-headline.v1 (10 min), the latest answer on this skill was wrong
  Skill:   Withhold a comparison when the uncertainty is too large (skill.withhold-claim)
  Answer:  evt.a.2, event 2, on item.income-claim.v1: chose (a), wrong
  Source:  "The red “NO” in the statistically different column tells us that they are not statistically different from each other."
           Using American Community Survey Estimates and Margins of Error, transcript PDF p10 (psg.income-not-different)
  Context: The sentences before it on this page name the pair: block group 1 ($37,284) and block group 5 ($76,850) median household incomes, tested and found not statistically different. (our summary, not a quotation)
  Graph:   (dec.a.1)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.2)-[:ANSWERED]->(item.income-claim.v1)-[:TARGETS]->(skill.withhold-claim)

Alternative shown: ex.read-age.v1 (8 min), the latest answer on this skill was correct
  Skill:   Read an ACS estimate with its margin of error (skill.read-estimate)
  Answer:  evt.a.1, event 1, on item.read-income.v1: chose (a), correct
  Source:  "the margin of error provided by the Census Bureau are always in the same units as the respective estimates. For instance, a percent estimate will have a margin of error that's in percents, and a median income estimate will have a margin of error in dollars."
           Introduction to the American Community Survey, transcript PDF p6 (psg.intro-units)
  Context: Published ACS margins of error are in the same units as the estimate, so an income MOE is in dollars. (our summary, not a quotation)

Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1 (the latest answer on this skill was wrong) comes before priority 4 (the latest answer on this skill was correct).

More: ./demo why dec.a.1 --full   (prompts, rationales, all sources, the rule, the graph path)
   ✓ the old decision still cites evt.a.2
   ✓ and does not mention the later answer

━━ 6. Bob answers his own exercise
$ ./demo practise dec.b.2 --option a
Recorded dec.b.2.answer (event 4) for learner.b: ex.age-sentence.v1, option a, correct.
  The claim is supported, and the reason given is the one that supports it.
Next: ./demo plan learner.b --minutes 15
   ✓ B's answer is stored with an event id

━━ 6. (continued) A new process plans again for B
$ ./demo plan B --minutes 15
Learner B · decision dec.b.3 · 15 min · evidence up to event 4
Score so far: 3/4 (the score plays no part in the choice)
Next:        ex.match-both.v1 (15 min)
  because    both skills it combines have a correct latest answer [skill.defend-comparison + skill.withhold-claim]
  evidence   dec.b.2.answer on ex.age-sentence.v1 (correct), evt.b.2 on item.income-claim.v1 (correct)
Alternative: ex.read-age.v1 (8 min)
  because    the latest answer on this skill was correct [skill.read-estimate]
  evidence   evt.b.1 on item.read-income.v1 (correct)
Explain:     ./demo why dec.b.3
   ✓ B reaches the two-case exercise too
   ✓ by B's own route

━━ 7. Inspect the file itself
$ ./demo inspect
Store work/demo.rl
Nodes:         Goal 1, Skill 3, Lesson 2, Passage 18, ExerciseVersion 7, Option 22, Learner 2, Attempt 8, Fact 4, Conclusion 2, Recommendation 5, Exclusion 5, Candidate 15, Need 3
Relationships: REQUIRES 3, BELONGS_TO 18, TARGETS 6, SUPPORTED_BY 21, OFFERS 22, DRAWS_ON 2, CITES 106, PURSUES 2, MADE 8, ANSWERED 8, SELECTED 8, STATED_IN 13, FOR_LEARNER 5, FOR_GOAL 5, EXCLUDED 5, HAS_CANDIDATE 15, CHOSE 5, CONSIDERED 5, USED 40, HAS_NEED 3, OF 20, ABOUT 23, PROMPTED_BY 2
Sources (passage, PDF page, used by exercises/options/facts):
  psg.age-moes               p12  3/0/2  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=12
  psg.age-ny-state           p10  1/0/1  https://www2.census.gov/about/training-workshops/2026/2026-03-11-using-acs-estimates-margins-of-error-transcript.pdf#page=10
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

━━ 7. (continued) A read-only query, run directly on the file
$ ./demo query MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:CHOSE]->(x:ExerciseVersion) RETURN r.id AS decision, l.name AS learner, r.cutoff AS evidence_to, x.id AS chose ORDER BY decision
decision  learner    evidence_to  chose                
--------  ---------  -----------  ---------------------
dec.a.1   Learner A  3            ex.income-headline.v1
dec.a.2   Learner A  4            ex.match-both.v1     
dec.b.1   Learner B  3            ex.age-sentence.v1   
dec.b.2   Learner B  3            ex.age-sentence.v1   
dec.b.3   Learner B  4            ex.match-both.v1     
   ✓ lists every recorded decision
   ✓ including B's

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
Still to work on: skill.withhold-claim (latest answer evt.a.2 was wrong): no fresh exercise for this need
Explain:     ./demo why dec.a.2
   ✓ the income headline is no longer a candidate
   ✓ A's need is still reported, with nothing fresh to practise

━━ Control: the new decision's explanation no longer mentions it
$ env DEMO_STORE=work/control.rl ./demo why dec.a.2
Decision dec.a.2 for Learner A: 15 min, evidence up to event 3, rule priority-v1, recorded <time>

Chosen: ex.read-age.v1 (8 min), the latest answer on this skill was correct
  Skill:   Read an ACS estimate with its margin of error (skill.read-estimate)
  Answer:  evt.a.1, event 1, on item.read-income.v1: chose (a), correct
  Source:  "the margin of error provided by the Census Bureau are always in the same units as the respective estimates. For instance, a percent estimate will have a margin of error that's in percents, and a median income estimate will have a margin of error in dollars."
           Introduction to the American Community Survey, transcript PDF p6 (psg.intro-units)
  Context: Published ACS margins of error are in the same units as the estimate, so an income MOE is in dollars. (our summary, not a quotation)
  Graph:   (dec.a.2)-[:HAS_CANDIDATE]->(rank 1)-[:USED]->(evt.a.1)-[:ANSWERED]->(item.read-income.v1)-[:TARGETS]->(skill.read-estimate)

Alternative shown: ex.age-sentence.v1 (10 min), the latest answer on this skill was correct
  Skill:   Recognise when a comparison can be defended (skill.defend-comparison)
  Answer:  evt.a.3, event 3, on item.age-claim.v1: chose (a), correct
  Source:  "Since 4.02 is greater than 1, we can say with 90 percent confidence that the median age of the population of New York is statistically different than the national median age."
           Using American Community Survey Estimates and Margins of Error, transcript PDF p12 (psg.age-significant)
  Context: In the worked example on this page, the U.S. and New York State median ages are found statistically different at 90 percent confidence. (our summary, not a quotation)

Why ex.read-age.v1 ranks above ex.age-sentence.v1: both have priority 4 (the latest answer on this skill was correct); authored order 1 comes before 3.

Still to work on: skill.withhold-claim (latest answer evt.a.2 was wrong): no fresh exercise for this need.

More: ./demo why dec.a.2 --full   (prompts, rationales, all sources, the rule, the graph path)
   ✓ no row for the removed exercise

TERMINAL RUN PASS
```
