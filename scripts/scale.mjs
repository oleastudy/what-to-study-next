// Synthetic scale run: a semester-sized graph (4 courses x 32 lectures, 400
// learners) pushed through the unchanged ranking query and decide().
// Everything generated here is synthetic. Usage: npm run scale
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, open, inTransaction, plain, run } from "../src/store.mjs";
import { decide, rank } from "../src/decisions.mjs";

const OUT = path.join(ROOT, "work/scale");
const STORE = path.join(OUT, "scale.rl");
const SCRATCH = path.join(OUT, "scratch.rl");
const SELF = fileURLToPath(import.meta.url);

const COURSES = 4, WEEKS = 16, PER_WEEK = 2, STUDENTS_PER_COURSE = Number(process.env.SCALE_STUDENTS_PER_COURSE ?? 100);
const COVERED_WEEKS = 10, MINUTES = 15, REPLAY_SAMPLE = 20, SEED = 20261207;
const AT = "2026-01-01T00:00:00.000Z"; // fixed so decisions are byte-identical run to run
const RULE_VERSION = "priority-v1";
const LABELS = ["Goal", "Skill", "Lesson", "Passage", "ExerciseVersion", "Option", "Learner",
  "Attempt", "Recommendation", "Candidate", "Need"];

// ---------- deterministic generator ----------
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pad = (n, w = 2) => String(n).padStart(w, "0");

export function generate() {
  const rnd = mulberry32(SEED);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const d = { goals: [], skills: [], lessons: [], passages: [], exercises: [], options: [], learners: [], attempts: [] };
  const skillsByCourse = [], exByCourse = [];
  for (let c = 1; c <= COURSES; c++) {
    const cid = `c${c}`;
    d.goals.push({ id: `goal.${cid}.exam`, title: `Synthetic course ${c} exam` });
    const skills = [], ex = new Map();
    let ord = 0;
    for (let L = 1; L <= WEEKS * PER_WEEK; L++) {
      const w = Math.ceil(L / PER_WEEK), tag = `${cid}.w${pad(w)}l${L % PER_WEEK === 0 ? 2 : 1}`;
      d.lessons.push({ id: `lesson.${tag}`, title: `Synthetic course ${c}, week ${w}, lecture ${L}` });
      const psg = [1, 2, 3].map((i) => {
        const p = { id: `psg.${tag}.${i}`, lesson: `lesson.${tag}`, quote: `Synthetic passage ${i} for ${tag}.`,
          locator: `https://example.invalid/synthetic/${cid}/${tag}#p${i}` };
        d.passages.push(p);
        return p.id;
      });
      const sk = ["a", "b"].map((j) => {
        const s = { id: `skill.${tag}.${j}`, goal: `goal.${cid}.exam`, title: `Synthetic skill ${tag}.${j}`, diff: gauss() * 0.4 };
        d.skills.push(s);
        return s;
      });
      skills.push(...sk);
      const add = (id, role, minutes, scope, targets, draws, cites, task) => {
        const x = { id, role, ord: role === "menu" ? ++ord : null, minutes, case: tag, scope, task,
          prompt: `Synthetic question ${id}.`, targets, draws_on: draws, cites, course: c };
        d.exercises.push(x);
        const correct = "abc"[Math.floor(rnd() * 3)];
        x.correct = correct;
        for (const key of "abc") {
          const n = 1 + Math.floor(rnd() * 2);
          d.options.push({ id: `${id}/${key}`, exercise: id, key, text: `Synthetic option ${key}.`, correct: key === correct,
            rationale: `Synthetic rationale ${key}.`, cites: psg.slice(0, n).map((_, i) => psg[(i + Math.floor(rnd() * 3)) % 3]).filter((v, i, a) => a.indexOf(v) === i) });
        }
        ex.set(id, x);
        return x;
      };
      sk.forEach((s, i) => add(`item.${tag}.${"ab"[i]}`, "history", 5, null, [s.id], [], [psg[i], psg[2]], null));
      sk.forEach((s, i) => add(`ex.${tag}.${"ab"[i]}`, "menu", 5 + Math.floor(rnd() * 6), "same-case", [s.id], [], [psg[i], psg[2]],
        `Synthetic single-skill exercise for ${tag}.${"ab"[i]}.`));
      add(`ex.${tag}.x`, "menu", 12 + Math.floor(rnd() * 4), "integration", [], sk.map((s) => s.id), psg,
        `Synthetic integration exercise for ${tag}.`);
    }
    skillsByCourse.push(skills);
    exByCourse.push(ex);
  }
  // Learners and attempt histories (weeks 1..COVERED_WEEKS, per-learner seq).
  let n = 0;
  for (let c = 1; c <= COURSES; c++) {
    const cid = `c${c}`, ex = exByCourse[c - 1];
    for (let i = 1; i <= STUDENTS_PER_COURSE; i++) {
      const sfx = `s${pad(++n, 4)}`, lid = `learner.${sfx}`;
      d.learners.push({ id: lid, name: `Synthetic student ${sfx}`, goal: `goal.${cid}.exam` });
      const ability = gauss(), mastery = new Map(), tries = new Map(), done = new Set();
      for (const s of skillsByCourse[c - 1]) mastery.set(s.id, ability * 0.6 + gauss() * 0.8 + s.diff);
      let seq = 0;
      const attempt = (x) => {
        const sid = x.targets[0], t = tries.get(sid) ?? 0;
        const ok = rnd() < 1 / (1 + Math.exp(-(mastery.get(sid) + 0.15 * t)));
        tries.set(sid, t + 1);
        const wrong = [..."abc"].filter((k) => k !== x.correct);
        d.attempts.push({ id: `evt.${sfx}.${++seq}`, learner: lid, seq, exercise: x.id, option: ok ? x.correct : wrong[Math.floor(rnd() * 2)] });
        done.add(x.id);
      };
      for (let L = 1; L <= COVERED_WEEKS * PER_WEEK; L++) {
        const tag = `${cid}.w${pad(Math.ceil(L / PER_WEEK))}l${L % PER_WEEK === 0 ? 2 : 1}`;
        attempt(ex.get(`item.${tag}.a`));
        if (rnd() < 0.5) attempt(ex.get(`item.${tag}.b`));
        if (rnd() < 0.25) {
          const x = ex.get(`ex.${tag}.${rnd() < 0.5 ? "a" : "b"}`);
          if (!done.has(x.id)) attempt(x);
        }
      }
    }
  }
  return d;
}

// ---------- loading ----------
const chunks = (a, k) => Array.from({ length: Math.ceil(a.length / k) }, (_, i) => a.slice(i * k, (i + 1) * k));

function buildStore(file, d) {
  rmSync(file, { recursive: true, force: true });
  const { db, conn } = open(file);
  for (const l of LABELS) conn.query(`CREATE CONSTRAINT ${l.toLowerCase()}_id IF NOT EXISTS FOR (n:${l}) REQUIRE n.id IS UNIQUE`);
  const stmts = [
    ["UNWIND $rows AS g CREATE (:Goal {id: g.id, title: g.title, rule_version: $rv})", d.goals, 1000],
    ["UNWIND $rows AS s MATCH (g:Goal {id: s.goal}) CREATE (g)-[:REQUIRES]->(:Skill {id: s.id, title: s.title})", d.skills, 1000],
    ["UNWIND $rows AS l CREATE (:Lesson {id: l.id, title: l.title, publisher: 'Synthetic', url: 'https://example.invalid/synthetic'})", d.lessons, 1000],
    [`UNWIND $rows AS p MATCH (l:Lesson {id: p.lesson})
      CREATE (:Passage {id: p.id, doc_type: 'synthetic', locator: p.locator, quote: p.quote})-[:BELONGS_TO]->(l)`, d.passages, 1000],
    [`UNWIND $rows AS x CREATE (:ExerciseVersion {id: x.id, role: x.role, ord: x.ord, minutes: x.minutes,
      case: x.case, scope: x.scope, task: x.task, prompt: x.prompt})`, d.exercises, 1000],
    ["UNWIND $rows AS x UNWIND x.targets AS sid MATCH (e:ExerciseVersion {id: x.id}), (s:Skill {id: sid}) CREATE (e)-[:TARGETS]->(s)", d.exercises, 500],
    ["UNWIND $rows AS x UNWIND x.draws_on AS sid MATCH (e:ExerciseVersion {id: x.id}), (s:Skill {id: sid}) CREATE (e)-[:DRAWS_ON]->(s)", d.exercises, 500],
    ["UNWIND $rows AS x UNWIND x.cites AS pid MATCH (e:ExerciseVersion {id: x.id}), (p:Passage {id: pid}) CREATE (e)-[:SUPPORTED_BY]->(p)", d.exercises, 500],
    [`UNWIND $rows AS o MATCH (e:ExerciseVersion {id: o.exercise})
      CREATE (e)-[:OFFERS]->(:Option {id: o.id, key: o.key, text: o.text, correct: o.correct, rationale: o.rationale})`, d.options, 1000],
    ["UNWIND $rows AS o UNWIND range(0, size(o.cites) - 1) AS i MATCH (opt:Option {id: o.id}), (p:Passage {id: o.cites[i]}) CREATE (opt)-[:CITES {ord: i}]->(p)", d.options, 500],
    ["UNWIND $rows AS l MATCH (g:Goal {id: l.goal}) CREATE (:Learner {id: l.id, name: l.name})-[:PURSUES]->(g)", d.learners, 1000],
    [`UNWIND $rows AS a MATCH (l:Learner {id: a.learner}), (e:ExerciseVersion {id: a.exercise})-[:OFFERS]->(o:Option {key: a.option})
      CREATE (l)-[:MADE]->(t:Attempt {id: a.id, seq: a.seq, correct: o.correct, source: 'synthetic'}), (t)-[:ANSWERED]->(e), (t)-[:SELECTED]->(o)`, d.attempts, 1000],
  ];
  inTransaction(conn, () => {
    for (const [q, rows, k] of stmts) for (const part of chunks(rows, k)) conn.query(q, { rows: part, rv: RULE_VERSION });
  });
  db.checkpoint();
  return { db, conn };
}

const count = (conn, q) => plain(conn.query(q).rows);
function sizes(conn) {
  const nodes = {}, rels = {};
  for (const r of count(conn, "MATCH (n) RETURN labels(n)[0] AS k, count(n) AS n")) nodes[r.k] = r.n;
  for (const r of count(conn, "MATCH ()-[r]->() RETURN type(r) AS k, count(r) AS n")) rels[r.k] = r.n;
  return { nodes, relationships: rels, total_nodes: Object.values(nodes).reduce((a, b) => a + b, 0), total_relationships: Object.values(rels).reduce((a, b) => a + b, 0) };
}

// ---------- decisions ----------
function decideAll(conn, learners) {
  const out = new Map(), ms = [];
  const t0 = performance.now();
  for (const l of learners) {
    const t = performance.now();
    const r = decide(conn, { ref: l.id, minutes: MINUTES, at: AT });
    ms.push(performance.now() - t);
    out.set(l.id, { decision: r.decision, chosen: r.rows[0]?.exercise ?? null, tier: r.rows[0]?.tier ?? null, candidates: r.rows.length });
  }
  return { out, ms, total_ms: performance.now() - t0 };
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const round = (x) => Math.round(x * 100) / 100;
const stats = (ms, u = "_ms") => ({ ["p50" + u]: round(pct(ms, 0.5)), ["p95" + u]: round(pct(ms, 0.95)), ["max" + u]: round(Math.max(...ms)), ["mean" + u]: round(ms.reduce((a, b) => a + b, 0) / ms.length) });

// ---------- child process: replay from the file ----------
function replayMain(file, ids) {
  const { conn } = open(file, { readOnly: true });
  const res = ids.map((id) => {
    const st = run(conn, "why", { decision: id })[0];
    const stored = st.candidates.sort((a, b) => a.rank - b.rank).map((c) => c.exercise);
    const who = run(conn, "resolve-learner", { ref: st.learner })[0];
    const again = rank(conn, { learner: who.learner, goal: who.goal, minutes: st.minutes, cutoff: st.cutoff }).map((r) => r.exercise);
    return { decision: id, stored_chosen: stored[0] ?? null, replayed_chosen: again[0] ?? null,
      same_choice: stored[0] === again[0], same_ranking: JSON.stringify(stored) === JSON.stringify(again) };
  });
  console.log(JSON.stringify(res));
}

// ---------- phase 1 (own process): build, decide for every learner, check ----------
function buildMain() {
  const checks = [];
  const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`); };
  mkdirSync(OUT, { recursive: true });

  const t = performance.now();
  const d = generate();
  const digest = createHash("sha256").update(JSON.stringify(d)).digest("hex");
  const { db, conn } = buildStore(STORE, d);
  const build_ms = performance.now() - t;
  const size = sizes(conn);
  const store_bytes = statSync(STORE).size;
  console.error(`graph: ${size.total_nodes} nodes, ${size.total_relationships} relationships, ${(store_bytes / 1048576).toFixed(1)} MiB, built in ${(build_ms / 1000).toFixed(1)} s`);

  // one decision per student, through the real decide()
  const first = decideAll(conn, d.learners);
  const lat = stats(first.ms);
  console.error(`decisions: ${d.learners.length}, p50 ${lat.p50_ms} ms, p95 ${lat.p95_ms} ms, max ${lat.max_ms} ms, total ${(first.total_ms / 1000).toFixed(1)} s`);
  const nrec = Number(count(conn, "MATCH (r:Recommendation) RETURN count(r) AS n")[0].n);
  check("one persisted decision per student", nrec === d.learners.length, `${nrec} Recommendation nodes for ${d.learners.length} learners`);

  // isolation: every attempt reachable from a recommendation was made by its own learner
  const iso = count(conn, `MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner)
    OPTIONAL MATCH (r)-[:HAS_CANDIDATE]->(:Candidate)-[u:USED]->(a:Attempt)
    RETURN count(u) AS used, count(CASE WHEN a IS NOT NULL AND NOT EXISTS { (l)-[:MADE]->(a) } THEN 1 END) AS foreign`)[0];
  const isoRec = count(conn, `MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:USED]->(a:Attempt)
    RETURN count(a) AS used, count(CASE WHEN NOT EXISTS { (l)-[:MADE]->(a) } THEN 1 END) AS foreign`)[0];
  const isoNeed = count(conn, `MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:HAS_NEED]->(:Need)-[:USED]->(a:Attempt)
    RETURN count(a) AS used, count(CASE WHEN NOT EXISTS { (l)-[:MADE]->(a) } THEN 1 END) AS foreign`)[0];
  const isoExcl = count(conn, `MATCH (r:Recommendation)-[:FOR_LEARNER]->(l:Learner), (r)-[:EXCLUDED]->(:Exclusion)-[:USED]->(a:Attempt)
    RETURN count(a) AS used, count(CASE WHEN NOT EXISTS { (l)-[:MADE]->(a) } THEN 1 END) AS foreign`)[0];
  const isolation = { recommendations: nrec, candidate_used_links: Number(iso.used), recommendation_used_links: Number(isoRec.used), need_used_links: Number(isoNeed.used),
    exclusion_used_links: Number(isoExcl.used),
    foreign: Number(iso.foreign) + Number(isoRec.foreign) + Number(isoNeed.foreign) + Number(isoExcl.foreign) };
  check("isolation: every USED attempt belongs to the recommendation's learner", isolation.foreign === 0 && isolation.candidate_used_links > 0,
    `${isolation.candidate_used_links} candidate links, ${isolation.recommendation_used_links} recommendation links, ${isolation.need_used_links} need links, ${isolation.exclusion_used_links} exclusion links checked across ${nrec} recommendations; ${isolation.foreign} foreign`);

  // personalisation
  const distinctSets = {}, tiers = { 1: 0, 2: 0, 3: 0, 4: 0, none: 0 }, tierByCourse = {};
  for (const l of d.learners) {
    const c = l.goal.split(".")[1], o = first.out.get(l.id), k = o.tier ?? "none";
    (distinctSets[c] ??= new Set()).add(o.chosen);
    tiers[k]++;
    (tierByCourse[c] ??= { 1: 0, 2: 0, 3: 0, 4: 0, none: 0 })[k]++;
  }
  const distinct = Object.fromEntries(Object.entries(distinctSets).map(([k, v]) => [k, v.size]));
  console.error(`distinct chosen exercises per course: ${JSON.stringify(distinct)}; winning tiers: ${JSON.stringify(tiers)}`);
  check("choices differ within a course: more than one chosen exercise in every course", Object.values(distinct).every((n) => n > 1), JSON.stringify(distinct));

  db.checkpoint();
  const r = {
    synthetic: true, seed: SEED, data_digest_sha256: digest,
    parameters: { courses: COURSES, weeks: WEEKS, lectures_per_week: PER_WEEK, students_per_course: STUDENTS_PER_COURSE, covered_weeks: COVERED_WEEKS, minutes_budget: MINUTES },
    graph: { ...size, store_bytes_after_build: store_bytes, store_bytes_after_decisions: statSync(STORE).size, build_ms: round(build_ms) },
    decisions: { count: d.learners.length, ...lat, total_ms: round(first.total_ms), candidates_per_decision: stats([...first.out.values()].map((o) => o.candidates), "") },
    isolation, personalisation: { distinct_chosen_per_course: distinct, winning_tiers: tiers, winning_tiers_by_course: tierByCourse },
    checks, learners: d.learners, decisions_by_learner: Object.fromEntries(first.out), control_inputs: controlInputs(d),
  };
  writeFileSync(path.join(OUT, "phase1.json"), JSON.stringify(r));
}

// What the control needs from the generator: each quiz item's correct option key.
function controlInputs(d) {
  const o = {};
  for (const x of d.exercises) if (x.role === "history") o[x.id] = { correct: x.correct };
  return o;
}

// ---------- orchestrator ----------
function main() {
  mkdirSync(OUT, { recursive: true });
  rmSync(path.join(OUT, "phase1.json"), { force: true });
  const b = spawnSync(process.execPath, [SELF, "--build"], { stdio: ["ignore", "inherit", "inherit"] });
  if (b.status !== 0 || !existsSync(path.join(OUT, "phase1.json"))) { console.log("FAIL  build phase did not complete"); process.exit(1); }
  const p1 = JSON.parse(readFileSync(path.join(OUT, "phase1.json"), "utf8"));
  const { learners, decisions_by_learner: first, control_inputs } = p1;
  const checks = [...p1.checks];
  const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`); };

  // replay: a new process opens the file read-only and re-runs the ranking at each stored cutoff
  const step = Math.max(1, Math.floor(learners.length / REPLAY_SAMPLE));
  const sample = learners.filter((_, i) => i % step === 0).slice(0, REPLAY_SAMPLE).map((l) => first[l.id].decision);
  const child = spawnSync(process.execPath, [SELF, "--replay", STORE, JSON.stringify(sample)], { encoding: "utf8" });
  let replay = [];
  try { replay = JSON.parse(child.stdout); } catch { /* reported by the check below */ }
  const stored = new Map(learners.map((l) => [first[l.id].decision, first[l.id].chosen]));
  const ok = child.status === 0 && replay.length === sample.length &&
    replay.every((r, i) => r.decision === sample[i] && r.same_choice && r.same_ranking && r.stored_chosen === stored.get(r.decision));
  check("replay from the file in a new process", ok,
    `${replay.filter((r) => r.same_choice).length}/${sample.length} same chosen exercise, ${replay.filter((r) => r.same_ranking).length}/${sample.length} same full ranking`);

  // control on a scratch copy: add one attempt for one student, re-decide the whole course
  copyFileSync(STORE, SCRATCH);
  const { db: sdb, conn: sconn } = open(SCRATCH);
  const course = "c1", inCourse = learners.filter((l) => l.goal === `goal.${course}.exam`);
  // A student whose stored decision has at least two priority-1 candidates: answering the
  // winning skill correctly must then move the choice. The change is one new, latest attempt.
  let target = null;
  for (const l of inCourse) {
    const row = count(sconn, `MATCH (:Recommendation {id: '${first[l.id].decision}'})-[:HAS_CANDIDATE]->(c:Candidate)
      RETURN count(CASE WHEN c.tier = 1 THEN 1 END) AS t1`)[0];
    if (Number(row.t1) >= 2) { target = l; break; }
  }
  let control = { ok: false };
  if (!target) check("control: only the changed student's decision changes", false, "no suitable student found to flip");
  else {
    const win = first[target.id].chosen;                      // ex.<tag>.a|b: a single-skill exercise
    const item = win.replace(/^ex\./, "item.");               // the quiz item for the same skill
    const skill = win.replace(/^ex\./, "skill.");
    const key = control_inputs[item].correct;                 // latest answer was wrong; the new one is correct
    const maxSeq = Number(count(sconn, `MATCH (:Learner {id: '${target.id}'})-[:MADE]->(a:Attempt) RETURN max(a.seq) AS m`)[0].m);
    inTransaction(sconn, () => sconn.query(`MATCH (l:Learner {id: $l}), (e:ExerciseVersion {id: $e})-[:OFFERS]->(o:Option {key: $k})
      CREATE (l)-[:MADE]->(t:Attempt {id: $id, seq: $seq, correct: o.correct, source: 'synthetic-control'}), (t)-[:ANSWERED]->(e), (t)-[:SELECTED]->(o)`,
      { l: target.id, e: item, k: key, id: `evt.${target.id.split(".")[1]}.control`, seq: maxSeq + 1 }));
    const again = decideAll(sconn, inCourse);
    const changed = inCourse.filter((l) => again.out.get(l.id).chosen !== first[l.id].chosen).map((l) => l.id);
    const before = first[target.id], after = again.out.get(target.id);
    control = { ok: changed.length === 1 && changed[0] === target.id, learner: target.id, new_attempt_on_skill: skill,
      students_redecided: inCourse.length, changed_count: changed.length,
      before: { exercise: before.chosen, tier: before.tier }, after: { exercise: after.chosen, tier: after.tier },
      redecide_total_ms: round(again.total_ms), redecide_latency: stats(again.ms) };
    check("control: only the changed student's decision changes", control.ok,
      `new correct answer on ${skill} for ${target.id}; re-decided ${inCourse.length} students in ${course}; ${changed.length} changed (${before.chosen} tier ${before.tier} -> ${after.chosen} tier ${after.tier})`);
  }
  sdb.checkpoint();

  const { learners: _l, decisions_by_learner: _d, control_inputs: _c, checks: _k, ...rest } = p1;
  const summary = { node: process.version, relate: "1.5.0", platform: `${process.platform}-${process.arch}`, ...rest,
    replay: { sample: sample.length, process: "separate node process, store opened read-only", results: replay }, control, checks };
  writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  rmSync(path.join(OUT, "phase1.json"), { force: true });
  const failed = checks.filter((c) => !c.ok);
  console.log(failed.length ? `SCALE FAIL (${failed.length} check(s))` : "SCALE PASS");
  process.exitCode = failed.length ? 1 : 0;
}

if (process.argv[2] === "--replay") replayMain(process.argv[3], JSON.parse(process.argv[4]));
else if (process.argv[2] === "--build") buildMain();
else main();
