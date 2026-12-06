// demo: terminal interface for "What should I study next?".
//
// Every command opens the store, runs named Cypher from queries/, and exits.
// Add --json to any command for machine-readable output.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT, open, run } from "./store.mjs";
import { buildStore } from "./seed.mjs";

export const FIXTURE = path.join(ROOT, "fixtures/census.rl");
export const STORE = process.env.DEMO_STORE ? path.resolve(process.env.DEMO_STORE) : path.join(ROOT, "work/demo.rl");

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const rel = (file) => path.relative(process.cwd(), file) || file;

function usage() {
  return `usage: ./demo <command> [options] [--json]

  seed [--out FILE]      rebuild the shipped fixture (default fixtures/census.rl)
  reset                  copy the fixture to a fresh writable store (${rel(STORE)})
  inspect [--store F]    counts, source locators and the shared query names (read-only)
  verify-fixture         seed a fresh store and compare it with the shipped fixture

Set DEMO_STORE to use a different writable store.`;
}

function parse(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[key] = true;
      else args[key] = argv[++i];
    } else args._.push(a);
  }
  return args;
}

/** Logical content of a store: sorted nodes and relationships by id. */
export function logicalDump(file) {
  const { conn } = open(file, { readOnly: true });
  const rows = run(conn, "dump");
  const key = (r) => JSON.stringify(r);
  const nodes = rows.filter((r) => r.kind === "node").map(({ id, labels, props }) => ({ id, labels: labels.sort(), props }));
  const rels = rows.filter((r) => r.kind === "rel").map(({ from, type, to, props }) => ({ from, type, to, props }));
  return { nodes: nodes.map(key).sort(), rels: rels.map(key).sort() };
}

const commands = {
  seed(args) {
    const out = path.resolve(args.out ?? FIXTURE);
    mkdirSync(path.dirname(out), { recursive: true });
    const stats = buildStore(out);
    const sum = (k) => stats.reduce((n, s) => n + Number(s[k] ?? 0), 0);
    return {
      store: rel(out),
      nodes_created: sum("nodes_created"),
      relationships_created: sum("relationships_created"),
      sha256: sha256(out),
    };
  },

  reset() {
    if (!existsSync(FIXTURE)) throw new Error(`missing ${rel(FIXTURE)}: run ./demo seed first`);
    const before = sha256(FIXTURE);
    mkdirSync(path.dirname(STORE), { recursive: true });
    rmSync(STORE, { recursive: true, force: true });
    copyFileSync(FIXTURE, STORE);
    const after = sha256(FIXTURE);
    if (before !== after) throw new Error("the shipped fixture changed during reset");
    return { store: rel(STORE), from: rel(FIXTURE), fixture_sha256: after, fixture_unchanged: true };
  },

  inspect(args) {
    const file = path.resolve(args.store ?? (existsSync(STORE) ? STORE : FIXTURE));
    const { conn } = open(file, { readOnly: true });
    const counts = run(conn, "inspect-counts");
    return {
      store: rel(file),
      nodes: Object.fromEntries(counts.filter((c) => c.kind === "node").map((c) => [c.name, c.n])),
      relationships: Object.fromEntries(counts.filter((c) => c.kind === "relationship").map((c) => [c.name, c.n])),
      sources: run(conn, "inspect-sources"),
    };
  },

  "verify-fixture"() {
    if (!existsSync(FIXTURE)) throw new Error(`missing ${rel(FIXTURE)}`);
    const fresh = path.join(ROOT, "work/verify-fresh.rl");
    mkdirSync(path.dirname(fresh), { recursive: true });
    // Build in a separate process: a .rl file cannot be opened read-only
    // while this process still holds its writer handle.
    const built = spawnSync(process.execPath, [path.join(ROOT, "demo"), "seed", "--out", fresh, "--json"], { encoding: "utf8" });
    if (built.status !== 0) throw new Error(`fresh seed failed: ${built.stderr}`);
    const a = logicalDump(FIXTURE);
    const b = logicalDump(fresh);
    const diff = (x, y) => x.filter((v) => !y.includes(v));
    const result = {
      shipped: rel(FIXTURE),
      fresh: rel(fresh),
      nodes: a.nodes.length,
      relationships: a.rels.length,
      only_in_shipped: [...diff(a.nodes, b.nodes), ...diff(a.rels, b.rels)],
      only_in_fresh: [...diff(b.nodes, a.nodes), ...diff(b.rels, a.rels)],
    };
    rmSync(fresh, { force: true });
    result.identical = result.only_in_shipped.length === 0 && result.only_in_fresh.length === 0;
    if (!result.identical) process.exitCode = 1;
    return result;
  },
};

// ------------------------------------------------------------ rendering
const render = {
  seed: (r) => `Seeded ${r.store}: ${r.nodes_created} nodes, ${r.relationships_created} relationships\nsha256 ${r.sha256}`,
  reset: (r) => `Fresh writable store ${r.store} (copied from ${r.from}; fixture unchanged, sha256 ${r.fixture_sha256.slice(0, 12)}…)`,
  inspect: (r) =>
    [
      `Store ${r.store}`,
      `Nodes:         ${Object.entries(r.nodes).map(([k, v]) => `${k} ${v}`).join(", ")}`,
      `Relationships: ${Object.entries(r.relationships).map(([k, v]) => `${k} ${v}`).join(", ")}`,
      "Sources (passage, PDF page, used by exercises/options/facts):",
      ...r.sources.map((s) => `  ${s.passage.padEnd(26)} p${String(s.pdf_page).padEnd(3)} ${s.exercises}/${s.options}/${s.facts}  ${s.locator}`),
    ].join("\n"),
  "verify-fixture": (r) =>
    r.identical
      ? `Fresh seed matches ${r.shipped}: ${r.nodes} nodes and ${r.relationships} relationships, identical by logical id.`
      : `MISMATCH between ${r.shipped} and a fresh seed:\n  only in shipped: ${r.only_in_shipped.join("\n    ")}\n  only in fresh: ${r.only_in_fresh.join("\n    ")}`,
};

export function main(argv) {
  const args = parse(argv);
  const [name] = args._;
  if (!name || args.help || !commands[name]) {
    console.log(usage());
    return name && !commands[name] ? 2 : 0;
  }
  try {
    const result = commands[name](args);
    console.log(args.json ? JSON.stringify(result, null, 2) : render[name](result));
    return process.exitCode ?? 0;
  } catch (e) {
    console.error(`demo ${name}: ${e.message}`);
    return 1;
  }
}
