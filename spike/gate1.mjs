// Gate 1 spike: does one parameterised Cypher query, run against an embedded
// Relate file, give equally scoring learners different and explainable
// recommendations, and re-rank after a real write and a reopen?
//
//   npm run gate1
//
// Every graph operation runs in its own Node process. Ranking happens only in
// queries/plan.cypher; this script just sets up stores and checks the rows.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, open, run, cypher, inTransaction, NO_CUTOFF, plain } from "../src/store.mjs";

const here = fileURLToPath(import.meta.url);
const WORK = path.join(ROOT, "work", "gate1");
const GOAL = "g.briefing";

// ------------------------------------------------------------ child stages
const MUTATIONS = {
  // Re-point the MADE edges of A and B to each other, in Cypher.
  swap: [
    `MATCH (l:Learner)-[r:MADE]->(t:Attempt) WHERE l.id IN ['learner.a', 'learner.b']
     SET t.was = l.id DELETE r`,
    `MATCH (t:Attempt) WHERE t.was IS NOT NULL
     MATCH (l:Learner {id: CASE t.was WHEN 'learner.a' THEN 'learner.b' ELSE 'learner.a' END})
     CREATE (l)-[:MADE]->(t) REMOVE t.was`,
  ],
  rename: [`MATCH (l:Learner {id: 'learner.a'}) SET l.id = 'learner.renamed', l.name = 'Someone else'`],
  cut: [`MATCH (:ExerciseVersion {id: 'x.withhold'})-[r:TARGETS]->(:Skill {id: 's.withhold'}) DELETE r`],
  // A answers its recommended exercise correctly.
  // ...then gets the original income item wrong again (seq 5).
  "answer-a5": [
    `MATCH (l:Learner {id: 'learner.a'}), (x:ExerciseVersion {id: 'i2'})
     CREATE (l)-[:MADE]->(:Attempt {id: 'a5', seq: 5, correct: false})-[:ANSWERED]->(x)`,
  ],
  "answer-a4": [
    `MATCH (l:Learner {id: 'learner.a'}), (x:ExerciseVersion {id: 'x.withhold'})
     CREATE (l)-[:MADE]->(:Attempt {id: 'a4', seq: 4, correct: true})-[:ANSWERED]->(x)`,
  ],
};

const stages = {
  seed(file) {
    const { db, conn } = open(file);
    inTransaction(conn, () => conn.query(cypher("spike/fixture.cypher")));
    db.checkpoint();
  },
  mutate(file, op) {
    const { db, conn } = open(file);
    const { bookmark } = inTransaction(conn, () => MUTATIONS[op].map((q) => plain(conn.query(q).stats)));
    db.checkpoint();
    process.stdout.write(JSON.stringify({ op, bookmark }));
  },
  plan(file, requestsJson) {
    const { conn } = open(file, { readOnly: true });
    const out = JSON.parse(requestsJson).map((r) => {
      const params = { learner: r.learner, goal: GOAL, minutes: r.minutes, cutoff: r.cutoff ?? NO_CUTOFF, limit: 100 };
      return {
        ...r,
        score: run(conn, "score", params)[0],
        rows: run(conn, "plan", params),
        top2: run(conn, "plan", { ...params, limit: 2 }),
      };
    });
    process.stdout.write(JSON.stringify(out));
  },
};

if (process.argv[2]) {
  stages[process.argv[2]](...process.argv.slice(3));
  process.exit(0);
}

// ------------------------------------------------------------ driver
const child = (...args) => {
  const r = spawnSync(process.execPath, [here, ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stderr);
    throw new Error(`child ${args.join(" ")} exited ${r.status}`);
  }
  return r.stdout ? JSON.parse(r.stdout) : null;
};
let processes = 0;
const plan = (file, requests) => (processes++, child("plan", file, JSON.stringify(requests)));
const mutate = (file, op) => (processes++, child("mutate", file, op));

const results = [];
const check = (n, label, cond, detail) => {
  results.push({ n, label, pass: !!cond, detail });
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${n}. ${label}`);
  if (!cond) console.log(`        ${JSON.stringify(detail)}`);
};
const ids = (rows) => rows.map((r) => r.exercise);
const row = (rows, id) => rows.find((r) => r.exercise === id);
const attempts = (r) => r?.evidence.map((e) => e.attempt) ?? [];
const brief = (r) => (r ? `${r.exercise} (tier ${r.tier} ${r.reason}; ${attempts(r).filter(Boolean).join("+") || "no evidence"})` : "none");

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
const main = path.join(WORK, "gate1.rl");
const copy = (name) => {
  const f = path.join(WORK, `${name}.rl`);
  copyFileSync(main, f);
  return f;
};

console.log("Gate 1: two equally scoring learners, one query, one .rl file\n");
processes++;
child("seed", main);

// --- before any new answer
const [A15, B15, A30, C15, A5] = plan(main, [
  { learner: "learner.a", minutes: 15 },
  { learner: "learner.b", minutes: 15 },
  { learner: "learner.a", minutes: 30 },
  { learner: "learner.c", minutes: 15 },
  { learner: "learner.a", minutes: 5 },
]);
console.log(`  A: ${A15.score.correct}/${A15.score.attempted} -> ${brief(A15.top2[0])}, alternative ${brief(A15.top2[1])}`);
console.log(`  B: ${B15.score.correct}/${B15.score.attempted} -> ${brief(B15.top2[0])}, alternative ${brief(B15.top2[1])}\n`);

check(1, "A at 15 min: x.withhold (recent miss a2); alternative x.defend (a3); x.long over budget; x.both ineligible",
  A15.top2[0]?.exercise === "x.withhold" && A15.top2[0].tier === 1 && attempts(A15.top2[0])[0] === "a2" &&
  A15.top2[1]?.exercise === "x.defend" && A15.top2[1].tier === 4 && attempts(A15.top2[1])[0] === "a3" &&
  !ids(A15.rows).includes("x.long") && !ids(A15.rows).includes("x.both") && !ids(A15.rows).includes("x.other"),
  A15.rows);
check(2, "B at 15 min: x.defend (recent miss b3); alternative x.withhold (b2); same 2/3 score as A, different winner",
  B15.top2[0]?.exercise === "x.defend" && B15.top2[0].tier === 1 && attempts(B15.top2[0])[0] === "b3" &&
  B15.top2[1]?.exercise === "x.withhold" && B15.top2[1].tier === 4 && attempts(B15.top2[1])[0] === "b2" &&
  A15.score.correct === 2 && B15.score.correct === 2 && A15.score.attempted === 3 && B15.score.attempted === 3 &&
  A15.top2[0].exercise !== B15.top2[0].exercise,
  { A: A15.score, B: B15.score, rows: B15.rows });

// --- scratch copies, taken before the new answer
const swapFile = copy("swap");
const renameFile = copy("rename");
const cutFile = copy("cut");
mutate(swapFile, "swap");
mutate(renameFile, "rename");
mutate(cutFile, "cut");
const [sA, sB] = plan(swapFile, [{ learner: "learner.a", minutes: 15 }, { learner: "learner.b", minutes: 15 }]);
check(3, "Swapping the attempt histories (edges re-pointed in Cypher) swaps every row, reasons and attempt ids included",
  JSON.stringify(sA.rows) === JSON.stringify(B15.rows) && JSON.stringify(sB.rows) === JSON.stringify(A15.rows),
  { A: sA.top2, B: sB.top2 });
const [rA] = plan(renameFile, [{ learner: "learner.renamed", minutes: 15 }]);
check(4, "Renaming learner A (id and display name) changes nothing",
  JSON.stringify(rA.rows) === JSON.stringify(A15.rows), rA.rows);

check(5, "A at 30 min: x.long wins (tier 1, earlier ord), so the budget is a filter, not a fixed answer",
  A30.top2[0]?.exercise === "x.long" && A30.top2[0].tier === 1 && A30.top2[1]?.exercise === "x.withhold",
  A30.top2);
check(6, "Cold start: C gets x.withhold (untested, no evidence); C's candidates are exactly the in-budget menu (no history items, no x.both, no out-of-goal x.other); A at 5 min gets an empty result",
  C15.top2[0]?.exercise === "x.withhold" && C15.top2[0].tier === 2 && attempts(C15.top2[0]).every((a) => a === null) &&
  JSON.stringify(ids(C15.rows)) === JSON.stringify(["x.withhold", "x.defend", "x.read"]) &&
  C15.score.attempted === 0 && A5.rows.length === 0,
  { C: C15.rows, A5: A5.rows });

// --- a real write, then a fresh process
const write = mutate(main, "answer-a4");
const [A15b, B15b, A15cut] = plan(main, [
  { learner: "learner.a", minutes: 15 },
  { learner: "learner.b", minutes: 15 },
  { learner: "learner.a", minutes: 15, cutoff: 3 },
]);
console.log(`\n  after a4 (commit ${write.bookmark}), new process: A -> ${brief(A15b.top2[0])}`);
check(7, "After A answers x.withhold correctly (a4), a new process ranks x.both first on a4+a3; B unchanged; cutoff 3 replays result 1",
  A15b.top2[0]?.exercise === "x.both" && A15b.top2[0].tier === 3 && A15b.top2[0].minutes === 15 &&
  JSON.stringify(attempts(A15b.top2[0]).sort()) === JSON.stringify(["a3", "a4"]) &&
  JSON.stringify(B15b.rows) === JSON.stringify(B15.rows) &&
  JSON.stringify(A15cut.rows) === JSON.stringify(A15.rows),
  { A: A15b.top2, B: B15b.top2, replay: A15cut.top2 });

const [cA, cB] = plan(cutFile, [{ learner: "learner.a", minutes: 15 }, { learner: "learner.b", minutes: 15 }]);
check(8, "Deleting x.withhold's TARGETS edge removes it from A's candidates; A falls to x.defend for a different reason than B",
  !ids(cA.rows).includes("x.withhold") && cA.top2[0]?.exercise === "x.defend" && cA.top2[0].tier === 4 &&
  attempts(cA.top2[0])[0] === "a3" && cB.top2[0]?.exercise === "x.defend" && cB.top2[0].tier === 1 &&
  attempts(cB.top2[0])[0] === "b3",
  { A: cA.rows, B: cB.top2 });

// --- correct, then wrong again: the latest attempt must decide
const againFile = copy("again");
mutate(againFile, "answer-a5");
const [g30] = plan(againFile, [{ learner: "learner.a", minutes: 30 }]);
check(9, "After a4 (correct) then a5 (wrong again on the income item), A at 30 min gets x.long on a5, and x.both is withdrawn",
  g30.top2[0]?.exercise === "x.long" && g30.top2[0].tier === 1 && attempts(g30.top2[0])[0] === "a5" &&
  !ids(g30.rows).includes("x.both"),
  g30.rows);

const passed = results.filter((r) => r.pass).length;
const report = {
  question: "Same query, same menu, equal scores: different, explainable recommendations that change after a real write?",
  query: "queries/plan.cypher",
  processes,
  passed,
  total: results.length,
  verdict: passed === results.length ? "continue" : "stop",
  results,
  evidence: { A15: A15.top2, B15: B15.top2, A15_after_a4: A15b.top2, C15: C15.top2 },
};
writeFileSync(path.join(WORK, "report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`\n${passed}/${results.length} passed across ${processes} separate processes. Gate 1: ${report.verdict.toUpperCase()}`);
process.exit(passed === results.length ? 0 : 1);
