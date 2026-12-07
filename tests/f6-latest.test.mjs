// F6: "latest" on a skill is the highest seq, then the highest id, whatever the result order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStore, demo, cypher } from "./helpers.mjs";

// A second attempt on the income item with the same seq as evt.a.2 (wrong), answered correctly.
const addTwin = (s, id) => cypher(s, `
  MATCH (l:Learner {id: 'learner.a'}), (x:ExerciseVersion {id: 'item.income-claim.v1'})-[:OFFERS]->(o:Option {key: 'b'})
  CREATE (l)-[:MADE]->(a:Attempt {id: '${id}', seq: 2, correct: true})-[:ANSWERED]->(x), (a)-[:SELECTED]->(o)`);

test("on equal seq the higher id is the latest answer", () => {
  const s = freshStore("f6-tie-high");
  addTwin(s, "evt.a.2z"); // sorts after evt.a.2, so the correct answer is latest
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(d.rows[0].exercise, "ex.match-both.v1");
  assert.deepEqual(d.needs, []);
});

test("on equal seq the lower id is not the latest answer", () => {
  const s = freshStore("f6-tie-low");
  addTwin(s, "evt.a.1z"); // sorts before evt.a.2, so the wrong answer stays latest
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(d.rows[0].exercise, "ex.income-headline.v1");
  assert.deepEqual(d.needs.map((n) => n.attempt), ["evt.a.2"]);
});

test("a new decision id skips ids already used by any stored decision record", () => {
  const s = freshStore("f6-ids");
  const next = () => demo(s, "plan", "A", "--minutes", "15").json.decision;
  assert.equal(next(), "dec.a.1");
  cypher(s, `CREATE (:Candidate {id: 'dec.a.5/1'})`); // a candidate row with no decision
  assert.equal(next(), "dec.a.6");
  cypher(s, `CREATE (:Need {id: 'dec.a.8/skill.withhold-claim'})`); // a need row with no decision
  assert.equal(next(), "dec.a.9");
  cypher(s, `CREATE (:Recommendation {id: 'dec.a.11'})`); // a decision with no rows
  assert.equal(next(), "dec.a.12");
});
