// Thin helpers over the embedded Relate binding: open a store, load named
// .cypher files, and run them with bound parameters.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { Database } = require("@relate/relate");

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const cache = new Map();
/** Load queries/<name>.cypher (or an explicit path ending in .cypher). */
export function cypher(name) {
  const file = name.endsWith(".cypher") ? path.resolve(ROOT, name) : path.join(ROOT, "queries", `${name}.cypher`);
  if (!cache.has(file)) cache.set(file, readFileSync(file, "utf8"));
  return cache.get(file);
}

export function open(file, { readOnly = false } = {}) {
  const db = Database.open(file, { readOnly });
  return { db, conn: db.connect() };
}

/** JSON-safe rows: bigint -> number (all ids and counts here are small). */
export function plain(value) {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? Number(v) : v)));
}

export function run(conn, name, params = {}) {
  return plain(conn.query(cypher(name), params).rows);
}

/** Run fn inside an explicit transaction; roll back and rethrow on failure. */
export function inTransaction(conn, fn) {
  conn.begin();
  try {
    const out = fn();
    const bookmark = conn.commit();
    return { out, bookmark };
  } catch (e) {
    conn.rollback();
    throw e;
  }
}

export const NO_CUTOFF = Number.MAX_SAFE_INTEGER;
