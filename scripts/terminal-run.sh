#!/usr/bin/env bash
# The full terminal demonstration, start to finish, with checks.
# Every ./demo call is a separate process that reopens the same .rl file.
#
#   scripts/terminal-run.sh            run and check (exit 1 on any failed check)
#
set -uo pipefail
cd "$(dirname "$0")/.."
unset DEMO_STORE
fails=0
out=""

step() { # step "title" cmd...
  printf '\n━━ %s\n$ %s\n' "$1" "${*:2}"
  out="$("${@:2}" 2>&1)"
  local status=$?
  printf '%s\n' "$out"
  [ $status -eq 0 ] || { printf '!! exit %s\n' "$status"; fails=$((fails + 1)); }
}
expect() { # expect "description" pattern  (checked against the last step's output)
  if grep -Eq -- "$2" <<<"$out"; then printf '   ✓ %s\n' "$1"; else printf '   ✗ %s (no match for /%s/)\n' "$1" "$2"; fails=$((fails + 1)); fi
}
reject() { # reject "description" pattern
  if grep -Eq -- "$2" <<<"$out"; then printf '   ✗ %s (unexpected /%s/)\n' "$1" "$2"; fails=$((fails + 1)); else printf '   ✓ %s\n' "$1"; fi
}

step "1. Start clean, then compare two learners with the same 2/3 score" ./demo reset
step "1. (continued)" ./demo compare A B --minutes 15
expect "same goal, budget and score; different next exercise" "same score: yes · different next exercise: yes"
expect "A is sent to the income headline, on evidence evt.a.2" "Next: +ex.income-headline.v1"
expect "B is sent to the age sentence, on evidence evt.b.3" "Next: +ex.age-sentence.v1"

step "2. Why A's exercise, and why not the simpler reading task?" ./demo why dec.a.1 --alternative read
expect "shows A's earlier wrong answer" "Answer: +evt.a.2, event 2, on item.income-claim.v1: chose \(a\), wrong"
expect "names the judgment it tested" "Skill: +Withhold a comparison .*\(skill.withhold-claim\)"
expect "cites the Census source with its page" "transcript PDF p10 \\(psg.income-not-different\\)"
expect "says why the reading task ranks lower" "Why ex.income-headline.v1 ranks above ex.read-age.v1: priority 1"
step "2. (continued) The full record, with the graph path" ./demo why dec.a.1 --full
expect "gives a result path with stable ids" "\(dec.a.1\)-\[:HAS_CANDIDATE\]->\(rank 1\)-\[:USED\]->\(evt.a.2\)"

step "3. A practises the chosen exercise (non-interactive form: --option)" ./demo practise dec.a.1 --option b
expect "the answer is stored with an event id" "Recorded dec.a.1.answer \(event 4\)"

step "4. A new process plans again for A" ./demo plan A --minutes 15
expect "A now gets the two-case exercise" "Next: +ex.match-both.v1"
expect "on A's new answer plus the age answer" "evt.a.3 on item.age-claim.v1 \(correct\), dec.a.1.answer on ex.income-headline.v1 \(correct\)"
step "4. (continued) B is planned from B's own work" ./demo plan B --minutes 15
expect "B is unchanged" "Next: +ex.age-sentence.v1"
expect "B's evidence stops at B's own event 3" "evidence up to event 3"

step "5. What changed between A's two decisions?" ./demo diff dec.a.1 dec.a.2
expect "the winner moved" "Before: ex.income-headline.v1 \(priority 1"
expect "to the two-case exercise" "After:  ex.match-both.v1 \(priority 3"
expect "because of the new attempt" "So: the new choice rests on new evidence dec.a.1.answer"
expect "and says why the old choice dropped out" "ex.income-headline.v1: rank 1, priority 1 -> not a candidate \\(already attempted as dec.a.1.answer"
step "5. (continued) The original explanation still shows the evidence it had" ./demo why dec.a.1
expect "the old decision still cites evt.a.2" "Answer: +evt.a.2"
reject "and does not mention the later answer" "dec.a.1.answer"

step "6. Bob answers his own exercise" ./demo practise dec.b.2 --option a
expect "B's answer is stored with an event id" "Recorded dec.b.2.answer \(event 4\)"
step "6. (continued) A new process plans again for B" ./demo plan B --minutes 15
expect "B reaches the two-case exercise too" "Next: +ex.match-both.v1"
expect "by B's own route" "dec.b.2.answer on ex.age-sentence.v1 \(correct\), evt.b.2 on item.income-claim.v1 \(correct\)"

step "7. Inspect the file itself" ./demo inspect
expect "decisions and candidates are nodes in the store" "Recommendation [0-9]+, (Exclusion [0-9]+, )?Candidate [0-9]+"
step "7. (continued) A read-only query, run directly on the file" ./demo query "MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:CHOSE]->(x:ExerciseVersion) RETURN r.id AS decision, l.name AS learner, r.cutoff AS evidence_to, x.id AS chose ORDER BY decision"
expect "lists every recorded decision" "dec.a.2 +Learner A +4 +ex.match-both.v1"
expect "including B's" "dec.b.3 +Learner B +4 +ex.match-both.v1"

# Control: change one relationship in a scratch copy; the program is untouched.
cp fixtures/census.rl work/control.rl
step "Control: before the change (scratch copy)" env DEMO_STORE=work/control.rl ./demo plan A --minutes 15
expect "A's winner is the income headline" "Next: +ex.income-headline.v1"
step "Control: delete one TARGETS relationship" ./demo query --store work/control.rl --write "MATCH (:ExerciseVersion {id: 'ex.income-headline.v1'})-[t:TARGETS]->(:Skill) DELETE t"
step "Control: after the change" env DEMO_STORE=work/control.rl ./demo plan A --minutes 15
reject "the income headline is no longer a candidate" "ex.income-headline.v1"
expect "A's need is still reported, with nothing fresh to practise" "Still to work on: +skill.withhold-claim .*no fresh exercise"
step "Control: the new decision's explanation no longer mentions it" env DEMO_STORE=work/control.rl ./demo why dec.a.2
reject "no row for the removed exercise" "ex.income-headline.v1"
rm -f work/control.rl

printf '\n'
if [ $fails -eq 0 ]; then echo "TERMINAL RUN PASS"; else echo "TERMINAL RUN FAIL: $fails check(s) failed"; exit 1; fi
