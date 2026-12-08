// F8: every decision stores why each other menu exercise was not a candidate,
// so `why --alternative` and `diff` do not depend on later course edits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStore, demo, demoText, cypher } from "./helpers.mjs";

/** The stored exclusions of one decision, read straight from the graph. */
const stored = (s, decision) => Object.fromEntries(cypher(s, `
  MATCH (:Recommendation {id: $d})-[:EXCLUDED]->(e:Exclusion)-[:OF]->(x:ExerciseVersion)
  RETURN x.id AS exercise, e.id AS id, e.reason AS reason, e.minutes AS minutes, e.budget AS budget,
         COLLECT { MATCH (e)-[u:USED]->(a:Attempt) RETURN a.id + coalesce(' ' + u.skill, '') AS a ORDER BY a } AS used,
         COLLECT { MATCH (e)-[:ABOUT]->(k:Skill) RETURN k.id ORDER BY k.id } AS about`, { d: decision })[0]
  .map(({ exercise, ...rest }) => [exercise, rest]));
/** The menu exercises outside the goal, stored as a list on the decision. */
const offGoal = (s, decision) => cypher(s, "MATCH (r:Recommendation {id: $d}) RETURN r.off_goal AS o", { d: decision })[0][0].o;

test("each reason is stored with the attempts behind it", () => {
  const s = freshStore("f8-reasons");
  // A menu exercise for a skill the goal does not require.
  cypher(s, `CREATE (:Skill {id: 'skill.extra', title: 'Extra'})<-[:TARGETS]-
    (:ExerciseVersion {id: 'ex.extra.v1', role: 'menu', ord: 5, minutes: 5, task: 'Extra'})`);

  const d1 = demo(s, "plan", "A", "--minutes", "15").json;            // income headline, read-age, age-sentence
  const x1 = stored(s, d1.decision);
  assert.deepEqual(Object.keys(x1), ["ex.match-both.v1"]);
  assert.deepEqual(offGoal(s, d1.decision), ["ex.extra.v1"]);
  assert.deepEqual(x1["ex.match-both.v1"], { id: `${d1.decision}/x/ex.match-both.v1`, reason: "components_not_ready",
    minutes: 15, budget: 15, used: ["evt.a.2 skill.withhold-claim", "evt.a.3 skill.defend-comparison"],
    about: ["skill.withhold-claim"] });

  const d2 = demo(s, "plan", "A", "--minutes", "9").json;             // only read-age fits
  const x2 = stored(s, d2.decision);
  for (const x of ["ex.income-headline.v1", "ex.age-sentence.v1", "ex.match-both.v1"]) {
    assert.equal(x2[x].reason, "over_budget", x);
    assert.equal(x2[x].budget, 9);
    assert.deepEqual(x2[x].used, []);
  }
  assert.equal(x2["ex.extra.v1"], undefined);                        // not_in_goal is checked before the budget
  assert.deepEqual(offGoal(s, d2.decision), ["ex.extra.v1"]);

  // An untried component skill: at cutoff 2 Alice has not answered the age claim yet.
  const d3 = demo(s, "plan", "A", "--minutes", "15", "--cutoff", "2").json;
  assert.deepEqual(stored(s, d3.decision)["ex.match-both.v1"],
    { id: `${d3.decision}/x/ex.match-both.v1`, reason: "components_not_ready", minutes: 15, budget: 15,
      used: ["evt.a.2 skill.withhold-claim"], about: ["skill.defend-comparison", "skill.withhold-claim"] });

  demo(s, "practise", d1.decision, "--option", "b");                  // correct: both components now ready
  const d4 = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(d4.rows[0].exercise, "ex.match-both.v1");
  const x4 = stored(s, d4.decision);
  assert.deepEqual(x4["ex.income-headline.v1"], { id: `${d4.decision}/x/ex.income-headline.v1`, reason: "already_attempted",
    minutes: 10, budget: 15, used: [`${d1.decision}.answer`], about: [] });
  assert.equal(x4["ex.match-both.v1"], undefined);

  // Exclusion ids do not disturb decision numbering.
  assert.deepEqual([d1, d2, d3, d4].map((d) => d.decision), ["dec.a.1", "dec.a.2", "dec.a.3", "dec.a.4"]);
  assert.equal(demo(s, "plan", "A", "--minutes", "15").json.decision, "dec.a.5");

  // The stored reasons read back through why.
  const why = (d, x) => demoText(s, "why", d, "--alternative", x).stdout;
  assert.match(why(d1.decision, "extra"), /ex\.extra\.v1 was not a candidate in this decision: it did not serve this goal\./);
  assert.match(why(d2.decision, "match-both"), /it takes 15 min, over the 9 min budget/);
  assert.match(why(d4.decision, "income-headline"),
    /already attempted as dec\.a\.1\.answer, and only exercises not yet attempted are eligible/);
  const json = demo(s, "why", d1.decision, "--alternative", "match-both").json;
  assert.equal(json.not_candidate.stored, true);
  assert.deepEqual(json.not_candidate.draws_on, ["skill.defend-comparison", "skill.withhold-claim"]);
  assert.match(demoText(s, "why", d1.decision, "--full").stdout,
    /Not candidates \(stored with the decision\):\n  ex\.match-both\.v1: its component skills did not all have a correct latest answer \(skill\.defend-comparison: evt\.a\.3 correct; skill\.withhold-claim: evt\.a\.2 wrong\)\n  did not serve this goal: ex\.extra\.v1\n/);
});

test("an eligible exercise cut by the candidate limit is stored as beyond_candidate_limit", () => {
  const s = freshStore("f8-limit");
  // 100 more reading exercises: with the three eligible menu exercises, 103 rows for a 100-row cap.
  cypher(s, `MATCH (k:Skill {id: 'skill.read-estimate'}) UNWIND range(1, 100) AS i
    CREATE (:ExerciseVersion {id: 'ex.more-' + toString(1000 + i) + '.v1', role: 'menu', ord: 100 + i, minutes: 5})-[:TARGETS]->(k)`);
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  assert.equal(d.rows.length, 100);
  const cut = Object.entries(stored(s, d.decision)).filter(([, e]) => e.reason === "beyond_candidate_limit").map(([x]) => x).sort();
  assert.deepEqual(cut, ["ex.more-1098.v1", "ex.more-1099.v1", "ex.more-1100.v1"]);
  assert.match(demoText(s, "why", d.decision, "--alternative", "ex.more-1100.v1").stdout,
    /was not a candidate in this decision: it was eligible, but ranked below the number of candidates a decision keeps\./);
});

test("old explanations do not change when course links are removed or added later", () => {
  const s = freshStore("f8-stable");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;
  demo(s, "practise", d1.decision, "--option", "b");
  const d2 = demo(s, "plan", "A", "--minutes", "15").json;
  const snapshot = () => ({
    old_alt: demoText(s, "why", d1.decision, "--alternative", "match-both").stdout,
    new_alt: demoText(s, "why", d2.decision, "--alternative", "income-headline").stdout,
    diff_text: demoText(s, "diff", d1.decision, d2.decision).stdout,
    diff_moves: demo(s, "diff", d1.decision, d2.decision).json.moves,
  });
  const before = snapshot();
  assert.match(before.old_alt, /its component skills did not all have a correct latest answer/);
  assert.match(before.diff_text, /ex\.match-both\.v1: not a candidate -> rank 1, priority 3 \(before: its component skills did not all have a correct latest answer\)/);
  assert.match(before.diff_text, /ex\.income-headline\.v1: rank 1, priority 1 -> not a candidate \(already attempted as dec\.a\.1\.answer/);

  // Remove the links both explanations rest on.
  cypher(s, ["MATCH (:ExerciseVersion {id: 'ex.match-both.v1'})-[d:DRAWS_ON]->() DELETE d",
    "MATCH (:ExerciseVersion {id: 'ex.income-headline.v1'})-[t:TARGETS]->() DELETE t"]);
  assert.deepEqual(snapshot(), before);

  // Put them back, and add one that was not there.
  cypher(s, ["MATCH (x:ExerciseVersion {id: 'ex.match-both.v1'}), (k:Skill) WHERE k.id IN ['skill.withhold-claim', 'skill.defend-comparison'] CREATE (x)-[:DRAWS_ON]->(k)",
    "MATCH (x:ExerciseVersion {id: 'ex.income-headline.v1'}), (k:Skill {id: 'skill.withhold-claim'}) CREATE (x)-[:TARGETS]->(k)",
    "MATCH (x:ExerciseVersion {id: 'ex.match-both.v1'}), (k:Skill {id: 'skill.read-estimate'}) CREATE (x)-[:DRAWS_ON]->(k)"]);
  assert.deepEqual(snapshot(), before);
});

test("an exercise added to the menu after a decision was not on its menu", () => {
  const s = freshStore("f8-new-exercise");
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  cypher(s, `MATCH (k:Skill {id: 'skill.read-estimate'})
    CREATE (:ExerciseVersion {id: 'ex.late.v1', role: 'menu', ord: 6, minutes: 5})-[:TARGETS]->(k)`);
  assert.match(demoText(s, "why", d.decision, "--alternative", "ex.late.v1").stdout,
    /ex\.late\.v1 was not a candidate in this decision: it was not on the menu when this decision was made\./);
  // An earlier assessment item is still explained as one.
  assert.match(demoText(s, "why", d.decision, "--alternative", "item.age-claim.v1").stdout,
    /it is an earlier assessment item, not a menu exercise/);
});
