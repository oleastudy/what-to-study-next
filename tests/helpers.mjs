// Test helpers: every test gets its own copy of the shipped fixture, and every
// command runs in a separate process through the real CLI.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = path.join(ROOT, "work", "tests");

export function freshStore(name) {
  mkdirSync(TMP, { recursive: true });
  const file = path.join(TMP, `${name}.rl`);
  rmSync(file, { force: true });
  copyFileSync(path.join(ROOT, "fixtures/census.rl"), file);
  return file;
}

/** Run ./demo with --json against `store`; returns { status, json, stdout, stderr }. */
export function demo(store, ...args) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "demo"), ...args, "--json"], {
    encoding: "utf8",
    env: { ...process.env, DEMO_STORE: store },
  });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {}
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr, error: json?.error ?? r.stderr };
}

/** Run ./demo without --json (human output). */
export function demoText(store, ...args) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "demo"), ...args], {
    encoding: "utf8",
    env: { ...process.env, DEMO_STORE: store },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Run Cypher statements against `store` in a separate process, in one transaction. */
export function cypher(store, statements, params = {}) {
  const src = `
    import { open, inTransaction, plain } from ${JSON.stringify(path.join(ROOT, "src/store.mjs"))};
    const { db, conn } = open(process.argv[1]);
    const qs = JSON.parse(process.argv[2]); const params = JSON.parse(process.argv[3]);
    const { out } = inTransaction(conn, () => qs.map((q) => plain(conn.query(q, params).rows)));
    db.checkpoint();
    process.stdout.write(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", src, store, JSON.stringify([].concat(statements)), JSON.stringify(params)], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

export const winner = (d) => d.rows[0]?.exercise;
export const ids = (d) => d.rows.map((r) => r.exercise);
