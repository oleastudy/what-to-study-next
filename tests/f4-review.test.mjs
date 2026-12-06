// F4: behaviour added after the Gate 2 review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, symlinkSync, rmSync } from "node:fs";
import path from "node:path";
import { ROOT, freshStore, demo, demoText, cypher } from "./helpers.mjs";

const attempts = (s) => cypher(s, `MATCH (t:Attempt) RETURN t.id AS id ORDER BY id`)[0].map((r) => r.id);
const needSet = (d) => d.needs.map((n) => [n.skill, n.attempt]);

test("a decision takes one answer: an exact replay is fine, anything else is refused", () => {
  const s = freshStore("f4-once");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(demo(s, "practise", d.decision, "--option", "b").status, 0);
  const after = attempts(s);
  const replay = demo(s, "practise", d.decision, "--option", "b");
  assert.equal(replay.status, 0);
  assert.equal(replay.json.replayed, true);
  const other = demo(s, "practise", d.decision, "--option", "a");
  assert.notEqual(other.status, 0);
  assert.match(other.error, /already answered/);
  const again = demo(s, "practise", d.decision, "--option", "a", "--event", "evt.client.9");
  assert.notEqual(again.status, 0);
  assert.match(again.error, /already answered/);
  assert.deepEqual(attempts(s), after);
});

test("a decision overtaken by newer evidence is refused", () => {
  const s = freshStore("f4-stale");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(demo(s, "practise", d2.decision, "--option", "b").status, 0);
  const before = attempts(s);
  const stale = demo(s, "practise", d1.decision, "--option", "b");
  assert.notEqual(stale.status, 0);
  assert.match(stale.error, /has answered since/);
  assert.deepEqual(attempts(s), before);
});

test("a client-chosen event id never blocks a later default", () => {
  const s = freshStore("f4-ids");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(demo(s, "practise", d1.decision, "--option", "b", "--event", "evt.a.5").status, 0);
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const r = demo(s, "practise", d2.decision, "--option", "a");
  assert.equal(r.status, 0, r.error);
  assert.equal(r.json.event, `${d2.decision}.answer`);
});

test("replaying an event id against a different decision is refused", () => {
  const s = freshStore("f4-cross");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  const first = demo(s, "practise", d1.decision, "--option", "b").json;
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const r = demo(s, "practise", d2.decision, "--option", "b", "--event", first.event);
  assert.notEqual(r.status, 0);
  assert.match(r.error, /different payload/);
  // Same exercise and option, different decision: still not the same event.
  const t = freshStore("f4-cross-same");
  const e1 = demo(t, "plan", "A", "--minutes", "15").json;
  const e2 = demo(t, "plan", "A", "--minutes", "15").json;
  assert.equal(e1.rows[0].exercise, e2.rows[0].exercise);
  const ans = demo(t, "practise", e1.decision, "--option", "b").json;
  const cross = demo(t, "practise", e2.decision, "--option", "b", "--event", ans.event);
  assert.notEqual(cross.status, 0);
  assert.match(cross.error, /different payload/);
});

test("a need whose fresh exercise is over budget says so and names it", () => {
  const s = freshStore("f4-budget-need");
  const d = demo(s, "plan", "A", "--minutes", "8").json;
  const need = d.needs.find((n) => n.skill === "skill.withhold-claim");
  assert.deepEqual([need.fresh, need.over_budget], [[], ["ex.income-headline.v1 (10 min)"]]);
  const text = demoText(s, "plan", "A", "--minutes", "8").stdout;
  assert.match(text, /nothing fresh within 8 minutes; ex\.income-headline\.v1 \(10 min\) does not fit/);
  assert.doesNotMatch(text, /no fresh exercise for this need/);
});

test("the need set is exact and respects the cutoff", () => {
  const s = freshStore("f4-needs");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.deepEqual(needSet(d1), [["skill.withhold-claim", "evt.a.2"]]); // correct skills are not needs
  const b = demo(s, "plan", "B", "--minutes", "15").json;
  assert.deepEqual(needSet(b), [["skill.defend-comparison", "evt.b.3"]]);
  demo(s, "practise", d1.decision, "--option", "b");
  assert.deepEqual(needSet(demo(s, "plan", "A", "--minutes", "15").json), []);
  const replay = demo(s, "plan", "A", "--minutes", "15", "--cutoff", "3").json;
  assert.deepEqual(needSet(replay), [["skill.withhold-claim", "evt.a.2"]]);
});

test("diff counts as decisive only the evidence the new winner rests on", () => {
  const s = freshStore("f4-decisive");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  demo(s, "practise", d1.decision, "--option", "a"); // wrong again: nothing fresh for this skill
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const d = demo(s, "diff", d1.decision, d2.decision).json;
  assert.equal(d.changed, true);
  assert.deepEqual(d.new_evidence.map((e) => e.attempt), [`${d1.decision}.answer`]);
  assert.deepEqual(d.decisive, []);
  assert.match(d.explanation, /removed or reprioritised/);
});

test("a reversed diff is explained, and a cutoff beyond the history is clamped", () => {
  const s = freshStore("f4-reverse");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  demo(s, "practise", d1.decision, "--option", "b");
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const back = demo(s, "diff", d2.decision, d1.decision).json;
  assert.equal(back.backwards, true);
  assert.match(back.explanation, /looked at older evidence/);
  assert.equal(demo(s, "plan", "A", "--minutes", "15", "--cutoff", "999").json.cutoff, 4);
});

test("minutes must be a plain positive whole number", () => {
  const s = freshStore("f4-minutes");
  for (const bad of [[], ["1e1"], ["0x10"], ["0"], ["-5"], ["7.5"]]) {
    const r = demo(s, "plan", "A", "--minutes", ...bad);
    assert.notEqual(r.status, 0, `--minutes ${bad.join(" ")} should be refused`);
  }
  assert.equal(cypher(s, "MATCH (r:Recommendation) RETURN count(r) AS n")[0][0].n, 0);
});

test("writable opens of the shipped fixture are refused, even through a link", () => {
  const fixture = path.join(ROOT, "fixtures/census.rl");
  const sum = () => createHash("sha256").update(readFileSync(fixture)).digest("hex");
  const before = sum();
  const link = path.join(ROOT, "work/tests/fixture-link.rl");
  rmSync(link, { force: true });
  symlinkSync(fixture, link);
  for (const store of [fixture, link]) {
    const r = demo(store, "plan", "A", "--minutes", "15");
    assert.notEqual(r.status, 0);
    assert.match(r.error, /refusing to write to the shipped fixture/);
  }
  const q = demo(freshStore("f4-unused"), "query", "--store", link, "--write", "CREATE (:X)");
  assert.notEqual(q.status, 0);
  rmSync(link, { force: true });
  assert.equal(sum(), before);
});

test("--alternative is exact or unambiguous, and naming the winner is refused", () => {
  const s = freshStore("f4-alt");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.match(demo(s, "why", d.decision, "--alternative", "age").error, /matches .*name one exactly/);
  assert.equal(demo(s, "why", d.decision, "--alternative", "ex.read-age.v1").json.other.exercise, "ex.read-age.v1");
  assert.equal(demo(s, "why", d.decision, "--alternative", "age-sentence").json.other.exercise, "ex.age-sentence.v1");
  assert.match(demo(s, "why", d.decision, "--alternative", "income-headline").error, /is the chosen exercise/);
});

test("decision ids stay unique when two learners share an id suffix", () => {
  const s = freshStore("f4-suffix");
  cypher(s, `MATCH (g:Goal) CREATE (:Learner {id: 'cohort2.a', name: 'Another A'})-[:PURSUES]->(g)`);
  const one = demo(s, "plan", "learner.a", "--minutes", "15");
  const two = demo(s, "plan", "cohort2.a", "--minutes", "15");
  assert.equal(two.status, 0, two.error);
  assert.notEqual(one.json.decision, two.json.decision);
});

test("the default why is short and points to --full; --full keeps the detail", () => {
  const s = freshStore("f4-why");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const short = demoText(s, "why", d.decision).stdout;
  assert.match(short, /Answer: +evt\.a\.2, event 2, on item\.income-claim\.v1: chose \(a\), wrong/);
  assert.match(short, /Source: +"The red “NO”/); // the passage the chosen option cites first
  assert.match(short, /--full/);
  assert.match(short, /Graph: +\(dec\.a\.1\)-\[:HAS_CANDIDATE\]->\(rank 1\)-\[:USED\]->\(evt\.a\.2\)-\[:ANSWERED\]->\(item\.income-claim\.v1\)-\[:TARGETS\]->\(skill\.withhold-claim\)/);
  assert.doesNotMatch(short, /recent_miss|integration_ready|further_practice/);
  const full = demoText(s, "why", d.decision, "--full").stdout;
  assert.match(full, /Prompt:/);
  assert.match(full, /Result path:/);
});
