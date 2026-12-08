// Build a native Relate store from the public seed inputs.
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT, open, cypher, inTransaction, plain } from "./store.mjs";

export const SEED_FILE = path.join(ROOT, "fixtures/seed/census.json");
export const MANIFEST_FILE = path.join(ROOT, "sources/manifest.json");

const LABELS = ["Goal", "Skill", "Lesson", "Passage", "ExerciseVersion", "Option", "Learner",
  "Attempt", "Fact", "Conclusion", "Recommendation", "Candidate", "Need"];

/** Flatten the seed and manifest into the parameter lists seed.cypher expects. */
export function seedParams() {
  const seed = JSON.parse(readFileSync(SEED_FILE, "utf8"));
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"));
  const docs = new Map(manifest.documents.map((d) => [d.id, d]));
  return {
    rule_version: seed.rule_version,
    goal: seed.goal,
    skills: seed.skills,
    lessons: manifest.lessons,
    passages: manifest.passages.map((p) => {
      const d = docs.get(p.document);
      return { ...p, lesson: d.lesson, doc_type: d.type, url: d.url, locator: `${d.url}#page=${p.pdf_page}`, slide: p.slide ?? null };
    }),
    exercises: seed.exercises.map((x) => ({
      id: x.id, role: x.role, ord: x.ord ?? null, minutes: x.minutes, case: x.case,
      task: x.task ?? null, scope: x.scope ?? null, prompt: x.prompt,
      targets: x.targets ?? [], draws_on: x.draws_on ?? [], cites: x.cites,
    })),
    options: seed.exercises.flatMap((x) =>
      x.options.map((o) => ({ id: `${x.id}/${o.key}`, exercise: x.id, key: o.key, text: o.text,
        correct: o.correct, rationale: o.rationale, cites: o.cites }))),
    learners: seed.learners.map(({ id, name, goal }) => ({ id, name, goal })),
    attempts: seed.learners.flatMap((l) => l.attempts.map((a) => ({ ...a, learner: l.id }))),
    facts: manifest.facts,
    conclusions: manifest.conclusions,
  };
}

/**
 * Remove a store file before it is replaced. Only a `.rl` file is removed, and
 * never a directory, so a mistyped DEMO_STORE or --out cannot delete anything else.
 */
export function removeStoreFile(file) {
  if (path.extname(file) !== ".rl") throw new Error(`refusing to replace ${file}: a store file name must end in .rl`);
  if (existsSync(file) && statSync(file).isDirectory()) throw new Error(`refusing to replace ${file}: it is a directory`);
  rmSync(file, { force: true });
}

/** Create `file` from scratch. Returns the stats of each statement. */
export function buildStore(file) {
  removeStoreFile(file);
  const params = seedParams();
  const { db, conn } = open(file);
  for (const label of LABELS) {
    conn.query(`CREATE CONSTRAINT ${label.toLowerCase()}_id IF NOT EXISTS FOR (n:${label}) REQUIRE n.id IS UNIQUE`);
  }
  const statements = cypher("seed").split(/^;\s*$/m).map((s) => s.trim()).filter(Boolean);
  const { out } = inTransaction(conn, () => statements.map((q) => plain(conn.query(q, params).stats)));
  const made = conn.query("MATCH (t:Attempt) RETURN count(t) AS n").single().n;
  if (Number(made) !== params.attempts.length) {
    throw new Error(`seed created ${made} attempts, expected ${params.attempts.length}`);
  }
  db.checkpoint();
  return out;
}
