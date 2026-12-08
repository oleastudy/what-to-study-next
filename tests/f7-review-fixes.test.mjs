// F7: fixes from the pre-submission review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT, freshStore, demo, demoText, cypher } from "./helpers.mjs";

const run = (env, ...args) => spawnSync(process.execPath, [path.join(ROOT, "demo"), ...args, "--json"],
  { encoding: "utf8", env: { ...process.env, ...env } });

test("reset and seed replace only a .rl file, never a directory or another file", () => {
  const dir = path.join(ROOT, "work", "tests", "f7-dir.rl");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "keep.txt"), "keep");
  const other = path.join(ROOT, "work", "tests", "f7-notes.txt");
  writeFileSync(other, "keep");
  try {
    const r1 = run({ DEMO_STORE: dir }, "reset");
    assert.notEqual(r1.status, 0);
    assert.match(r1.stdout + r1.stderr, /it is a directory/);
    const r2 = run({ DEMO_STORE: other }, "reset");
    assert.notEqual(r2.status, 0);
    assert.match(r2.stdout + r2.stderr, /must end in \.rl/);
    const r3 = run({}, "seed", "--out", dir);
    assert.notEqual(r3.status, 0);
    assert.ok(existsSync(path.join(dir, "keep.txt")));
    assert.equal(readFileSync(other, "utf8"), "keep");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(other, { force: true });
  }
});

test("diff credits the budget, not new evidence, when the earlier choice no longer fits", () => {
  const s = freshStore("f7-budget");
  const d1 = demo(s, "plan", "A", "--minutes", "15").json;       // income headline, 10 min
  const d2 = demo(s, "plan", "A", "--minutes", "8").json;        // reading task, 8 min
  assert.equal(d2.rows[0].exercise, "ex.read-age.v1");
  demo(s, "practise", d2.decision, "--option", "a");
  const d3 = demo(s, "plan", "A", "--minutes", "8").json;
  const d = demo(s, "diff", d1.decision, d3.decision).json;
  assert.equal(d.changed, true);
  assert.match(d.explanation, /^the earlier choice takes 10 min, over the new 8-minute budget/);
  assert.doesNotMatch(d.explanation, /removed or reprioritised/);
});

test("why-not keeps the stored reason when the course links change after the decision", () => {
  const s = freshStore("f7-links");
  const target = "MATCH (x:ExerciseVersion {id: 'ex.income-headline.v1'}), (s:Skill {id: 'skill.withhold-claim'})";
  cypher(s, `${target} MATCH (x)-[t:TARGETS]->(s) DELETE t`);
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  const before = demoText(s, "why", d.decision, "--alternative", "ex.income-headline.v1").stdout;
  assert.match(before, /ex\.income-headline\.v1 was not a candidate in this decision: it did not serve this goal\./);
  cypher(s, `${target} CREATE (x)-[:TARGETS]->(s)`);
  const after = demoText(s, "why", d.decision, "--alternative", "ex.income-headline.v1").stdout;
  assert.equal(after, before);
});

test("why-not falls back to the current course links for a decision without stored exclusions", () => {
  const s = freshStore("f7-links-fallback");
  const target = "MATCH (x:ExerciseVersion {id: 'ex.income-headline.v1'}), (s:Skill {id: 'skill.withhold-claim'})";
  cypher(s, `${target} MATCH (x)-[t:TARGETS]->(s) DELETE t`);
  const d = demo(s, "plan", "A", "--minutes", "15").json;
  // Make it look like a decision recorded before exclusions were stored.
  cypher(s, ["MATCH (:Recommendation {id: $d})-[:EXCLUDED]->(e:Exclusion) DETACH DELETE e",
    "MATCH (r:Recommendation {id: $d}) REMOVE r.excluded, r.off_goal"], { d: d.decision });
  const before = demoText(s, "why", d.decision, "--alternative", "ex.income-headline.v1").stdout;
  assert.match(before, /in the current course map it does not serve this goal/);
  cypher(s, `${target} CREATE (x)-[:TARGETS]->(s)`);
  const after = demoText(s, "why", d.decision, "--alternative", "ex.income-headline.v1").stdout;
  assert.match(after, /would be eligible under the current course links, so they have changed since this decision/);
});
