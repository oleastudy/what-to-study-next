// F5: behaviour added after the F4 review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, linkSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, freshStore, demo, demoText, cypher } from "./helpers.mjs";

const FIXTURE = path.join(ROOT, "fixtures/census.rl");
const sum = () => createHash("sha256").update(readFileSync(FIXTURE)).digest("hex");

test("reset refuses to target the shipped fixture, and a hard link is refused too", () => {
  const before = sum();
  const r = demo(FIXTURE, "reset");
  assert.notEqual(r.status, 0);
  assert.match(r.error, /refusing to reset onto the shipped fixture/);
  assert.ok(existsSync(FIXTURE));
  const hard = path.join(ROOT, "work/tests/fixture-hard.rl");
  rmSync(hard, { force: true });
  linkSync(FIXTURE, hard);
  for (const args of [["reset"], ["plan", "A", "--minutes", "15"]]) {
    const x = demo(hard, ...args);
    assert.notEqual(x.status, 0, args[0]);
    assert.match(x.error, /refusing to/);
  }
  const q = demo(freshStore("f5-unused"), "query", "--store", hard, "--write", "CREATE (:X)");
  assert.notEqual(q.status, 0);
  rmSync(hard, { force: true });
  assert.equal(sum(), before);
});

test("an old explanation uses the order and minutes stored at decision time", () => {
  const s = freshStore("f5-stored");
  cypher(s, `MATCH (g:Goal) CREATE (:Learner {id: 'learner.c', name: 'Learner C'})-[:PURSUES]->(g)`);
  const d = demo(s, "plan", "C", "--minutes", "15").json;
  const before = demo(s, "why", d.decision).json;
  assert.equal(before.comparison.by, "order");
  cypher(s, `MATCH (x:ExerciseVersion {id: 'ex.read-age.v1'}) SET x.ord = 9, x.minutes = 14`);
  const after = demo(s, "why", d.decision).json;
  assert.deepEqual([after.winner.ord, after.winner.minutes], [before.winner.ord, before.winner.minutes]);
  assert.equal(after.comparison.text, before.comparison.text);
});

test("decision ids skip any id still in use, even after a decision is deleted", () => {
  const s = freshStore("f5-ids");
  demo(s, "plan", "A", "--minutes", "15");
  demo(s, "plan", "A", "--minutes", "15");
  cypher(s, `MATCH (r:Recommendation {id: 'dec.a.1'}) OPTIONAL MATCH (r)-[:HAS_CANDIDATE|HAS_NEED]->(c) DETACH DELETE c, r`);
  assert.equal(demo(s, "plan", "A", "--minutes", "15").json.decision, "dec.a.3");
  cypher(s, `MATCH (r:Recommendation {id: 'dec.a.3'}) DETACH DELETE r`); // leaves its candidates behind
  const again = demo(s, "plan", "A", "--minutes", "15");
  assert.equal(again.status, 0, again.error);
  assert.equal(again.json.decision, "dec.a.4");
});

test("needs: the fresh list respects the cutoff, and over_budget holds only exercises over the budget", () => {
  const s = freshStore("f5-needs");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.deepEqual(d1.needs[0].over_budget, []);
  demo(s, "practise", d1.decision, "--option", "a");
  const replay = demo(s, "plan", "A", "--minutes", "15", "--cutoff", "3").json;
  assert.deepEqual(replay.needs[0].fresh, ["ex.income-headline.v1"]);
});

test("an over-budget need is stored on the decision and shown by why", () => {
  const s = freshStore("f5-why-budget");
  const d = demo(s, "plan", "A", "--minutes", "8").json;
  const w = demo(s, "why", d.decision).json;
  assert.deepEqual(w.needs[0].over_budget, ["ex.income-headline.v1 (10 min)"]);
  assert.match(demoText(s, "why", d.decision).stdout, /nothing fresh within 8 minutes; ex\.income-headline\.v1 \(10 min\)/);
});

test("answer ids: a reserved .answer id from another decision is refused", () => {
  const s = freshStore("f5-reserved");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  const r = demo(s, "practise", d1.decision, "--option", "b", "--event", "dec.a.2.answer");
  assert.notEqual(r.status, 0);
  assert.match(r.error, /reserved for another decision/);
});

test("why labels the passage summary as ours, and an unknown alternative is an error", () => {
  const s = freshStore("f5-why");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const text = demoText(s, "why", d.decision).stdout;
  assert.match(text, /Context: .*\(our summary, not a quotation\)/);
  assert.doesNotMatch(text, /Bureau's worked/);
  assert.notEqual(demo(s, "why", d.decision, "--alternative", "nonesuch").status, 0);
});

test("practise on a decision that chose nothing says so", () => {
  const s = freshStore("f5-empty");
  const d = demo(s, "plan", "A", "--minutes", "7").json;
  assert.match(demo(s, "practise", d.decision, "--option", "a").error, /chose no exercise/);
});

test("diff says why an exercise dropped out of the ranking", () => {
  const s = freshStore("f5-diff-why");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  demo(s, "practise", d1.decision, "--option", "b");
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const d = demo(s, "diff", d1.decision, d2.decision).json;
  const dropped = d.moves.find((m) => m.exercise === "ex.income-headline.v1");
  assert.equal(dropped.after, null);
  assert.deepEqual(dropped.why_not.attempted, [`${d1.decision}.answer`]);
  const added = d.moves.find((m) => m.exercise === "ex.match-both.v1");
  assert.equal(added.before, null);
  assert.ok(added.why_not_before.draws_on.length === 2);
  assert.match(demoText(s, "diff", d1.decision, d2.decision).stdout,
    /ex\.match-both\.v1: not a candidate -> rank 1, priority 3 \(before: its component skills did not all have a correct latest answer\)/);
  assert.match(demoText(s, "diff", d1.decision, d2.decision).stdout,
    /ex\.income-headline\.v1: rank 1, priority 1 -> not a candidate \(already attempted as dec\.a\.1\.answer/);
});
