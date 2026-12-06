// F1: choose, compare and explain, against the Census fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStore, demo, demoText, cypher, winner, ids } from "./helpers.mjs";

const strip = (rows) => rows.map(({ rank, exercise, tier, reason, evidence }) => ({ rank, exercise, tier, reason, evidence }));

test("equal 2/3 scores, same goal, menu and budget: different first recommendations", () => {
  const s = freshStore("compare");
  const { status, json } = demo(s, "compare", "A", "B", "--minutes", "15");
  assert.equal(status, 0);
  assert.ok(json.same_goal && json.same_score && json.different_choice);
  const [a, b] = json.decisions;
  assert.deepEqual([a.score, b.score], [{ attempted: 3, correct: 2 }, { attempted: 3, correct: 2 }]);
  assert.equal(winner(a), "ex.income-headline.v1");
  assert.deepEqual(a.rows[0].evidence.map((e) => e.attempt), ["evt.a.2"]);
  assert.equal(winner(b), "ex.age-sentence.v1");
  assert.deepEqual(b.rows[0].evidence.map((e) => e.attempt), ["evt.b.3"]);
});

test("swapping the attempt histories swaps the recommendations, evidence included", () => {
  const s = freshStore("swap");
  const before = { a: demo(s, "plan", "A", "--minutes", "15").json, b: demo(s, "plan", "B", "--minutes", "15").json };
  cypher(s, [
    `MATCH (l:Learner)-[r:MADE]->(t:Attempt) WHERE l.id IN ['learner.a', 'learner.b'] SET t.was = l.id DELETE r`,
    `MATCH (t:Attempt) WHERE t.was IS NOT NULL
     MATCH (l:Learner {id: CASE t.was WHEN 'learner.a' THEN 'learner.b' ELSE 'learner.a' END})
     CREATE (l)-[:MADE]->(t) REMOVE t.was`,
  ]);
  const after = { a: demo(s, "plan", "A", "--minutes", "15").json, b: demo(s, "plan", "B", "--minutes", "15").json };
  assert.deepEqual(strip(after.a.rows), strip(before.b.rows));
  assert.deepEqual(strip(after.b.rows), strip(before.a.rows));
});

test("renaming a learner (id and display name) changes nothing", () => {
  const s = freshStore("rename");
  const before = demo(s, "plan", "A", "--minutes", "15").json;
  cypher(s, `MATCH (l:Learner {id: 'learner.a'}) SET l.id = 'learner.zed', l.name = 'Zed'`);
  const after = demo(s, "plan", "learner.zed", "--minutes", "15").json;
  assert.equal(after.name, "Zed");
  assert.deepEqual(strip(after.rows), strip(before.rows));
});

test("the budget is an inclusive ceiling, and an empty result is explicit", () => {
  const s = freshStore("budget");
  const eight = demo(s, "plan", "A", "--minutes", "8").json;
  assert.deepEqual(ids(eight), ["ex.read-age.v1"]); // exactly 8 minutes fits
  const seven = demo(s, "plan", "A", "--minutes", "7");
  assert.equal(seven.status, 0);
  assert.deepEqual(seven.json.rows, []);
  const text = demoText(s, "plan", "B", "--minutes", "7").stdout;
  assert.match(text, /No exercise fits/);
  const why = demo(s, "why", seven.json.decision).json;
  assert.equal(why.winner, null);
});

test("ties break by authored order, then id, deterministically", () => {
  const s = freshStore("ties");
  cypher(s, `MATCH (x:ExerciseVersion {id: 'ex.age-sentence.v1'}) SET x.ord = 1`); // same ord as ex.read-age.v1
  const runs = [1, 2, 3].map(() => demo(s, "plan", "A", "--minutes", "15").json);
  for (const r of runs) {
    assert.deepEqual(ids(r), ["ex.income-headline.v1", "ex.age-sentence.v1", "ex.read-age.v1"]);
  }
  const why = demo(s, "why", runs[0].decision, "--alternative", "read").json;
  assert.equal(why.comparison.by, "priority");
  const tie = demo(s, "why", runs[0].decision, "--alternative", "ex.read-age.v1").json;
  assert.equal(tie.other.rank, 3);
});

test("cold start: a learner with no history gets an in-budget starter with an explicit no-evidence reason", () => {
  const s = freshStore("cold");
  cypher(s, `MATCH (g:Goal {id: 'goal.census-briefing'}) CREATE (:Learner {id: 'learner.c', name: 'Learner C'})-[:PURSUES]->(g)`);
  const d = demo(s, "plan", "C", "--minutes", "15").json;
  assert.equal(d.score.attempted, 0);
  assert.equal(d.cutoff, 0);
  assert.equal(winner(d), "ex.read-age.v1");
  assert.equal(d.rows[0].reason, "untested");
  assert.ok(d.rows.every((r) => r.evidence.every((e) => e.attempt === null)));
  assert.ok(!ids(d).includes("ex.match-both.v1"), "the two-case exercise needs evidence first");
  assert.match(demoText(s, "why", d.decision).stdout, /Earlier answer: none on this skill/);
});

test("why: the decisive answer, the judgment it tested and the teaching, for winner and alternative", () => {
  const s = freshStore("why");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const w = demo(s, "why", d.decision).json;
  assert.equal(w.winner.exercise, "ex.income-headline.v1");
  assert.deepEqual(w.winner.evidence.map((e) => [e.attempt, e.item, e.option, e.correct, e.skill]),
    [["evt.a.2", "item.income-claim.v1", "a", false, "skill.withhold-claim"]]);
  assert.ok(w.winner.cites.some((c) => c.passage === "psg.income-not-different" && c.pdf_page === 10));
  assert.equal(w.other.exercise, "ex.read-age.v1");
  assert.deepEqual(w.other.evidence.map((e) => e.attempt), ["evt.a.1"]);
  assert.ok(w.other.cites.length > 0);
  assert.equal(w.comparison.by, "priority");
});

test("why --alternative explains a comparator that ranked third", () => {
  const s = freshStore("third");
  const d = demo(s, "plan", "B", "--minutes", "15").json;
  assert.equal(d.rows[2].exercise, "ex.income-headline.v1");
  const w = demo(s, "why", d.decision, "--alternative", "income").json;
  assert.equal(w.other.exercise, "ex.income-headline.v1");
  assert.equal(w.other.rank, 3);
  assert.equal(w.other.displayed, false);
  assert.deepEqual(w.other.evidence.map((e) => e.attempt), ["evt.b.2"]);
  assert.match(w.comparison.text, /priority 1 .* before priority 4/);
});

test("why --alternative on a non-candidate says why it was not eligible", () => {
  const s = freshStore("notcand");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const both = demo(s, "why", d.decision, "--alternative", "ex.match-both.v1").json;
  assert.equal(both.other, null);
  assert.deepEqual(both.not_candidate.draws_on.sort(), ["skill.defend-comparison", "skill.withhold-claim"]);
  assert.match(demoText(s, "why", d.decision, "--alternative", "ex.match-both.v1").stdout, /component skills did not all have a correct latest answer/);
  assert.match(demoText(s, "why", d.decision, "--alternative", "item.age-claim.v1").stdout, /earlier assessment item/);
});

test("each decision stores rule version, budget, cutoff and every candidate row that produced it", () => {
  const s = freshStore("record");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const [[rec]] = cypher(s, `
    MATCH (r:Recommendation {id: $id})
    RETURN r.rule_version AS rule, r.minutes AS minutes, r.cutoff AS cutoff, r.candidates AS n,
           COLLECT { MATCH (r)-[:HAS_CANDIDATE]->(c:Candidate)-[:OF]->(x) RETURN [c.rank, x.id, c.tier] } AS rows,
           COLLECT { MATCH (r)-[:CHOSE]->(x) RETURN x.id } AS chose,
           COLLECT { MATCH (r)-[:CONSIDERED]->(x) RETURN x.id } AS considered,
           COLLECT { MATCH (r)-[:USED]->(a) RETURN a.id } AS used`, { id: d.decision });
  assert.equal(rec.rule, "priority-v1");
  assert.equal(rec.minutes, 15);
  assert.equal(rec.cutoff, 3);
  assert.equal(rec.n, d.rows.length);
  assert.deepEqual(rec.rows.sort((a, b) => a[0] - b[0]), d.rows.map((r) => [r.rank, r.exercise, r.tier]));
  assert.deepEqual(rec.chose, ["ex.income-headline.v1"]);
  assert.deepEqual(rec.considered, ["ex.read-age.v1"]);
  assert.deepEqual(rec.used.sort(), ["evt.a.1", "evt.a.2"]);
});

test("a need with no fresh exercise stays visible", () => {
  const s = freshStore("need");
  // A answers the income headline wrong as well: no fresh withhold exercise is left.
  cypher(s, `MATCH (l:Learner {id: 'learner.a'}), (x:ExerciseVersion {id: 'ex.income-headline.v1'})-[:OFFERS]->(o:Option {key: 'a'})
             CREATE (l)-[:MADE]->(t:Attempt {id: 'evt.a.test', seq: 4, correct: o.correct, source: 'test'}),
                    (t)-[:ANSWERED]->(x), (t)-[:SELECTED]->(o)`);
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.ok(!ids(d).includes("ex.income-headline.v1"));
  assert.ok(!ids(d).includes("ex.match-both.v1"));
  const need = d.needs.find((n) => n.skill === "skill.withhold-claim");
  assert.equal(need.attempt, "evt.a.test");
  assert.deepEqual(need.fresh, []);
  assert.deepEqual(need.revisit, ["ex.income-headline.v1"]);
  assert.match(demoText(s, "why", d.decision).stdout, /no fresh exercise for this need/);
});
