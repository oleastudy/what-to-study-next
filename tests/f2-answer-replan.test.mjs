// F2: answer, persist, reopen and replan, against the Census fixture.
// Every ./demo call is a new process, so each replan is a reopen of the file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStore, demo, demoText, cypher, winner, ids } from "./helpers.mjs";

const attempts = (s) => cypher(s, `MATCH (t:Attempt) RETURN t.id AS id ORDER BY id`)[0].map((r) => r.id);
const strip = (rows) => rows.map(({ rank, exercise, tier, reason, evidence }) => ({ rank, exercise, tier, reason, evidence }));

test("a correct answer moves A to the two-case exercise; diff names the new attempt; B is untouched", () => {
  const s = freshStore("f2-correct");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const b1 = demo(s, "plan", "B", "--minutes", "15").json;
  const whyBefore = demo(s, "why", a1.decision).json;

  const ans = demo(s, "practise", a1.decision, "--option", "b");
  assert.equal(ans.status, 0, ans.stderr);
  assert.deepEqual([ans.json.event, ans.json.seq, ans.json.correct, ans.json.exercise], ["dec.a.1.answer", 4, true, "ex.income-headline.v1"]);

  const a2 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(winner(a2), "ex.match-both.v1");
  assert.equal(a2.rows[0].tier, 3);
  assert.deepEqual(a2.rows[0].evidence.map((e) => e.attempt).sort(), ["dec.a.1.answer", "evt.a.3"]);

  const d = demo(s, "diff", a1.decision, a2.decision).json;
  assert.equal(d.changed, true);
  assert.deepEqual([d.before.exercise, d.before.tier, d.after.exercise, d.after.tier], ["ex.income-headline.v1", 1, "ex.match-both.v1", 3]);
  assert.deepEqual(d.new_evidence.map((e) => e.attempt), ["dec.a.1.answer"]);
  assert.deepEqual(d.decisive, ["dec.a.1.answer"]);

  const b2 = demo(s, "plan", "B", "--minutes", "15").json;
  assert.deepEqual(strip(b2.rows), strip(b1.rows));
  assert.equal(b2.cutoff, 3);

  // The earlier decision still explains itself with the evidence it had.
  assert.deepEqual(demo(s, "why", a1.decision).json, whyBefore);
});

test("a wrong answer keeps the need visible with no fresh exercise and a labelled revisit", () => {
  const s = freshStore("f2-wrong");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const ans = demo(s, "practise", a1.decision, "--option", "a").json;
  assert.equal(ans.correct, false);
  const a2 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.ok(!ids(a2).includes("ex.match-both.v1"));
  const need = a2.needs.find((n) => n.skill === "skill.withhold-claim");
  assert.deepEqual([need.attempt, need.fresh, need.revisit], ["dec.a.1.answer", [], ["ex.income-headline.v1"]]);
  const text = demoText(s, "plan", "A", "--minutes", "15").stdout;
  assert.match(text, /no fresh exercise for this need; revisit available: ex\.income-headline\.v1/);
  const d = demo(s, "diff", a1.decision, a2.decision).json;
  assert.deepEqual(d.new_evidence.map((e) => [e.attempt, e.correct]), [["dec.a.1.answer", false]]);
});

test("replaying an event id with the same payload returns the same event; a conflicting payload fails cleanly", () => {
  const s = freshStore("f2-idem");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const first = demo(s, "practise", a1.decision, "--option", "b", "--event", "evt.client.1").json;
  const before = attempts(s);
  const again = demo(s, "practise", a1.decision, "--option", "b", "--event", "evt.client.1");
  assert.equal(again.status, 0);
  assert.equal(again.json.replayed, true);
  assert.deepEqual([again.json.event, again.json.seq], [first.event, first.seq]);
  const clash = demo(s, "practise", a1.decision, "--option", "c", "--event", "evt.client.1");
  assert.notEqual(clash.status, 0);
  assert.match(clash.error, /already recorded with a different payload/);
  assert.deepEqual(attempts(s), before);
});

test("an invalid option leaves the attempt history untouched", () => {
  const s = freshStore("f2-invalid");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const before = attempts(s);
  const bad = demo(s, "practise", a1.decision, "--option", "z");
  assert.notEqual(bad.status, 0);
  assert.match(bad.error, /not offered/);
  assert.deepEqual(attempts(s), before);
  const missing = demo(s, "practise", "dec.nope.9", "--option", "a");
  assert.notEqual(missing.status, 0);
  assert.deepEqual(attempts(s), before);
});

test("diff with no new evidence says the ordering persisted", () => {
  const s = freshStore("f2-persist");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const a2 = demo(s, "plan", "A", "--minutes", "15").json;
  const d = demo(s, "diff", a1.decision, a2.decision).json;
  assert.equal(d.changed, false);
  assert.deepEqual(d.new_evidence, []);
  assert.match(d.explanation, /ordering persisted/);
});

test("practise without --option and without a terminal asks for --option instead of hanging", () => {
  const s = freshStore("f2-noninteractive");
  const a1 = demo(s, "plan", "A", "--minutes", "15").json;
  const r = demo(s, "practise", a1.decision);
  assert.notEqual(r.status, 0);
  assert.match(r.error, /pass --option/);
});

test("every command can emit JSON", () => {
  const s = freshStore("f2-json");
  const a1 = demo(s, "plan", "A", "--minutes", "15");
  for (const args of [["inspect"], ["compare", "A", "B", "--minutes", "15"], ["why", a1.json.decision], ["diff", a1.json.decision, a1.json.decision]]) {
    const r = demo(s, ...args);
    assert.equal(r.status, 0, `${args[0]}: ${r.stderr}`);
    assert.ok(r.json, `${args[0]} printed JSON`);
  }
});
