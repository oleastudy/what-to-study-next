// R1 smoke test: prove an embedded Relate .rl store persists, rolls back,
// checkpoints and reopens in a separate process.
//
//   npm run smoke            run all stages, exit non-zero on any failure
//
// Each stage runs in its own Node process, so a reopen really is a reopen.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { Database } = require("@relate/relate");

const here = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(here), "..");
const workDir = path.join(root, "work");
const store = path.join(workDir, "smoke.rl");

const fail = (msg) => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};
const check = (cond, msg) => {
  if (!cond) fail(msg);
  console.log(`  ok  ${msg}`);
};

// ---------------------------------------------------------------- stages
const stages = {
  // Process 1: committed write with bound parameters, then a failed group that is rolled back.
  write() {
    const conn = Database.open(store).connect();
    const created = conn.query(
      "CREATE (a:Probe {id: $a, label: $la})-[:LINKS {weight: $w}]->(b:Probe {id: $b, label: $lb}) RETURN a.id AS a, b.id AS b",
      { a: "probe.a", la: "first", b: "probe.b", lb: "second", w: 3 },
    );
    check(created.stats.nodes_created === 2 && created.stats.relationships_created === 1,
      "autocommit CREATE with bound parameters made 2 nodes and 1 relationship");

    conn.begin();
    conn.query("CREATE (:TxProbe {id: $id})", { id: "tx.committed" });
    const bookmark = conn.commit();
    check(typeof bookmark === "string" && bookmark.startsWith("relate:"), `explicit begin/commit succeeded (${bookmark})`);

    conn.begin();
    let threw = false;
    try {
      conn.query("CREATE (:Probe {id: $id})", { id: "probe.rolled-back" });
      conn.query("MATCH (p:Probe {id: $id}) RETURN 1 / 0 AS boom", { id: "probe.rolled-back" });
      conn.commit();
    } catch (e) {
      threw = true;
      conn.rollback();
      console.log(`      failing statement raised ${e.code ?? e.name} (stage ${e.stage ?? "?"})`);
    }
    check(threw, "a statement inside the explicit transaction failed");
    const leaked = conn.query("MATCH (p:Probe {id: $id}) RETURN count(p) AS n", { id: "probe.rolled-back" }).single().n;
    check(Number(leaked) === 0, "rollback discarded the failed group in the writing process");

  },

  checkpoint() {
    const db = Database.open(store);
    db.checkpoint();
    check(true, "checkpoint() returned in a separate process");
  },

  // Process 3: reopen read-only and read back exactly what was committed.
  read() {
    const conn = Database.open(store, { readOnly: true }).connect();
    const counts = conn.query(
      "MATCH (p:Probe) WITH count(p) AS nodes MATCH ()-[r:LINKS]->() RETURN nodes, count(r) AS rels",
    ).single();
    check(Number(counts.nodes) === 2 && Number(counts.rels) === 1, "reopened store has 2 nodes and 1 relationship");
    const row = conn.query(
      "MATCH (a:Probe {id: $a})-[r:LINKS]->(b:Probe) RETURN a.label AS la, r.weight AS w, b.id AS b",
      { a: "probe.a" },
    ).single();
    check(row.la === "first" && Number(row.w) === 3 && row.b === "probe.b", "properties and relationship survived reopen");
    const tx = conn.query("MATCH (t:TxProbe {id: 'tx.committed'}) RETURN count(t) AS n").single().n;
    check(Number(tx) === 1, "the explicitly committed node survived reopen");
    const ghost = conn.query("MATCH (p:Probe {id: 'probe.rolled-back'}) RETURN count(p) AS n").single().n;
    check(Number(ghost) === 0, "nothing from the rolled-back group is on disk");
    let refused = false;
    try {
      conn.query("CREATE (:Probe {id: 'probe.readonly'})");
    } catch (e) {
      refused = true;
    }
    check(refused, "a read-only handle refuses writes");
  },

  // Process 4: record which Cypher features the ranking query will rely on.
  features() {
    const conn = Database.open(":memory:").connect();
    conn.query(`
      CREATE (l:Learner {id: 'l1'}), (s1:Skill {id: 's1'}), (s2:Skill {id: 's2'}),
             (x1:Ex {id: 'x1', ord: 2, minutes: 10}), (x2:Ex {id: 'x2', ord: 1, minutes: 25}),
             (x1)-[:TARGETS]->(s1), (x2)-[:TARGETS]->(s2),
             (l)-[:MADE]->(:Attempt {id: 'a1', seq: 1, correct: false})-[:ANSWERED]->(x1),
             (l)-[:MADE]->(:Attempt {id: 'a2', seq: 2, correct: true})-[:ANSWERED]->(x1)`);
    const probes = {
      "OPTIONAL MATCH": "MATCH (s:Skill) OPTIONAL MATCH (x:Ex)-[:TARGETS]->(s) RETURN s.id AS s, x.id AS x ORDER BY s",
      "WITH + ORDER BY + LIMIT": "MATCH (x:Ex) WITH x ORDER BY x.ord ASC, x.id ASC LIMIT 1 RETURN x.id AS x",
      "collect() + head()": "MATCH (:Learner)-[:MADE]->(a:Attempt) WITH a ORDER BY a.seq DESC RETURN head(collect(a.id)) AS latest",
      "collect() of maps": "MATCH (a:Attempt) WITH a ORDER BY a.seq RETURN collect({id: a.id, ok: a.correct}) AS rows",
      "CASE": "MATCH (a:Attempt) RETURN a.id AS a, CASE WHEN a.correct THEN 'ok' ELSE 'miss' END AS r ORDER BY a",
      "EXISTS {} subquery": "MATCH (x:Ex) WHERE NOT EXISTS { (:Learner {id: 'l1'})-[:MADE]->(:Attempt)-[:ANSWERED]->(x) } RETURN x.id AS x",
      "COUNT {} subquery": "MATCH (x:Ex) RETURN x.id AS x, COUNT { (x)<-[:ANSWERED]-(:Attempt) } AS n ORDER BY x",
      "COLLECT {} subquery": "MATCH (x:Ex {id: 'x1'}) RETURN COLLECT { MATCH (x)<-[:ANSWERED]-(a:Attempt) RETURN a.id } AS ids",
      "CALL {} subquery": "MATCH (s:Skill) CALL (s) { MATCH (x:Ex)-[:TARGETS]->(s) RETURN count(x) AS n } RETURN s.id AS s, n ORDER BY s",
      "list comprehension": "WITH [1, 2, 3] AS xs RETURN [x IN xs WHERE x > 1 | x * 10] AS ys",
      "all() predicate": "WITH [true, true] AS xs RETURN all(x IN xs WHERE x) AS ok",
      "all() over empty list": "WITH [] AS xs RETURN all(x IN xs WHERE x) AS vacuous",
      "coalesce": "OPTIONAL MATCH (n:Nope) RETURN coalesce(n.id, 'none') AS v",
      "UNWIND": "UNWIND $rows AS r RETURN sum(r.v) AS total",
      "MERGE": "MERGE (t:Tmp {id: 't1'}) ON CREATE SET t.n = 1 ON MATCH SET t.n = t.n + 1 RETURN t.n AS n",
      "UNION ALL": "RETURN 1 AS v UNION ALL RETURN 2 AS v",
      "path return": "MATCH p = (:Learner)-[:MADE]->(:Attempt)-[:ANSWERED]->(:Ex)-[:TARGETS]->(:Skill) RETURN p LIMIT 1",
      "uniqueness constraint": "CREATE CONSTRAINT probe_id IF NOT EXISTS FOR (p:Probe) REQUIRE p.id IS UNIQUE",
      "node key constraint": "CREATE CONSTRAINT probe_key IF NOT EXISTS FOR (p:Key) REQUIRE (p.a, p.b) IS NODE KEY",
      "type constraint": "CREATE CONSTRAINT probe_seq IF NOT EXISTS FOR (p:Attempt) REQUIRE p.seq IS :: INTEGER",
    };
    const report = {};
    for (const [name, q] of Object.entries(probes)) {
      try {
        const r = conn.query(q, { rows: [{ v: 1 }, { v: 2 }] });
        report[name] = { supported: true, sample: JSON.stringify(r.rows.slice(0, 2), (k, v) => (typeof v === "bigint" ? Number(v) : v)).slice(0, 140) };
      } catch (e) {
        report[name] = { supported: false, error: `${e.code ?? e.name}: ${String(e.message).split("\n")[0].slice(0, 140)}` };
      }
    }
    // Does a uniqueness constraint actually reject a duplicate?
    if (report["uniqueness constraint"].supported) {
      try {
        conn.query("CREATE (:Probe {id: 'dup'})");
        conn.query("CREATE (:Probe {id: 'dup'})");
        report["uniqueness constraint"].enforced = false;
      } catch (e) {
        report["uniqueness constraint"].enforced = true;
      }
    }
    for (const [name, r] of Object.entries(report)) {
      console.log(`  ${r.supported ? "yes" : "NO "} ${name}${r.supported ? "" : `  (${r.error})`}`);
    }
    writeFileSync(path.join(workDir, "cypher-features.json"), JSON.stringify(report, null, 2) + "\n");
  },
};

// ---------------------------------------------------------------- driver
const stage = process.argv[2];
if (stage) {
  stages[stage]();
  process.exit(0);
}

mkdirSync(workDir, { recursive: true });
rmSync(store, { recursive: true, force: true });
const relateVersion = require("@relate/relate/package.json").version;
console.log(`Relate smoke test: node ${process.version}, @relate/relate ${relateVersion}, ${os.platform()}-${os.arch()}`);
console.log(`store: ${path.relative(root, store)}`);
for (const s of ["write", "checkpoint", "read", "features"]) {
  console.log(`[process: ${s}]`);
  const r = spawnSync(process.execPath, [here, s], { stdio: "inherit" });
  if (r.status !== 0) fail(`stage ${s} exited ${r.status}`);
}
check(existsSync(store), "store file exists on disk");
writeFileSync(
  path.join(workDir, "smoke-env.json"),
  JSON.stringify({ node: process.version, relate: relateVersion, platform: `${os.platform()}-${os.arch()}`, ran_at: new Date().toISOString() }, null, 2) + "\n",
);
console.log("SMOKE PASS");
