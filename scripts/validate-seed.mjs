// Validate fixtures/seed/census.json against sources/manifest.json before it
// is loaded into a graph. Exits non-zero with a list of problems.
//
//   npm run validate
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seed = JSON.parse(readFileSync(path.join(ROOT, "fixtures/seed/census.json"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(ROOT, "sources/manifest.json"), "utf8"));
const BUDGET = 15;

const problems = [];
const expect = (cond, msg) => cond || problems.push(msg);
const passages = new Set(manifest.passages.map((p) => p.id));
const skills = new Set(seed.skills.map((s) => s.id));
const exercises = new Map(seed.exercises.map((x) => [x.id, x]));

expect(exercises.size === seed.exercises.length, "exercise ids are unique");
const ords = [];
for (const x of seed.exercises) {
  const where = `exercise ${x.id}`;
  expect(/\.v\d+$/.test(x.id), `${where}: id carries a version suffix`);
  expect(["history", "menu"].includes(x.role), `${where}: role is history or menu`);
  if (x.role === "menu") {
    expect(Number.isInteger(x.ord), `${where}: menu exercise has an integer ord`);
    ords.push(x.ord);
    expect(typeof x.task === "string" && x.task.length > 0, `${where}: menu exercise states its task`);
    expect(["same-case", "new-case", "integration"].includes(x.scope), `${where}: menu exercise has a scope label`);
    expect((x.scope === "integration") === Boolean(x.draws_on), `${where}: only integration exercises draw on several skills`);
  } else {
    expect(x.ord === undefined, `${where}: history item has no ord`);
  }
  expect(Number.isInteger(x.minutes) && x.minutes > 0, `${where}: minutes is a positive integer`);
  const t = x.targets ?? [], d = x.draws_on ?? [];
  expect((t.length === 1) !== (d.length >= 2), `${where}: targets exactly one skill, or draws on two or more`);
  for (const s of [...t, ...d]) expect(skills.has(s), `${where}: skill ${s} exists`);
  expect(x.cites?.length > 0, `${where}: cites at least one passage`);
  for (const c of x.cites ?? []) expect(passages.has(c), `${where}: cited passage ${c} is in the manifest`);
  const keys = x.options.map((o) => o.key);
  expect(new Set(keys).size === keys.length, `${where}: option keys are unique`);
  expect(x.options.filter((o) => o.correct === true).length === 1, `${where}: exactly one option is keyed correct`);
  for (const o of x.options) {
    expect(typeof o.correct === "boolean", `${where}/${o.key}: has a boolean key`);
    expect(o.text && o.rationale, `${where}/${o.key}: has text and a rationale`);
    expect(o.cites?.length > 0, `${where}/${o.key}: cites at least one passage`);
    for (const c of o.cites ?? []) expect(passages.has(c), `${where}/${o.key}: cited passage ${c} is in the manifest`);
  }
}
expect(new Set(ords).size === ords.length, "menu ord values are unique");

// Learners: identical items, equal 2/3 scores, the planned misses.
const marked = (l) =>
  l.attempts.map((a) => {
    const x = exercises.get(a.exercise);
    const o = x?.options.find((o) => o.key === a.option);
    expect(x && o, `${l.id} ${a.event}: exercise and option exist`);
    return { ...a, correct: !!o?.correct, skill: x?.targets?.[0] };
  });
const [A, B] = seed.learners.map((l) => ({ id: l.id, rows: marked(l) }));
const events = seed.learners.flatMap((l) => l.attempts.map((a) => a.event));
expect(new Set(events).size === events.length, "attempt event ids are unique");
for (const l of seed.learners) {
  const seqs = l.attempts.map((a) => a.seq);
  expect(seqs.every((s, i) => i === 0 || s > seqs[i - 1]), `${l.id}: seq strictly increases`);
  expect(l.goal === seed.goal.id, `${l.id}: pursues the seed goal`);
  for (const a of l.attempts) expect(exercises.get(a.exercise)?.role === "history", `${l.id} ${a.event}: answers a history item`);
}
const items = (L) => L.rows.map((r) => r.exercise).join(",");
expect(items(A) === items(B), "both learners answered the same items in the same order");
const score = (L) => L.rows.filter((r) => r.correct).length;
expect(score(A) === 2 && score(B) === 2 && A.rows.length === 3 && B.rows.length === 3, "both learners score 2/3");
const missOf = (L) => L.rows.filter((r) => !r.correct).map((r) => r.skill).join(",");
expect(missOf(A) === "skill.withhold-claim", "A's only miss is the income claim (withhold)");
expect(missOf(B) === "skill.defend-comparison", "B's only miss is the age claim (defend)");

// Menu coverage: a fresh in-budget exercise for each skill, plus integration.
const menu = seed.exercises.filter((x) => x.role === "menu" && x.minutes <= BUDGET);
for (const s of skills) expect(menu.some((x) => x.targets?.includes(s)), `menu has an in-budget exercise targeting ${s}`);
expect(
  menu.some((x) => x.draws_on?.includes("skill.withhold-claim") && x.draws_on?.includes("skill.defend-comparison")),
  "menu has an in-budget integration exercise drawing on both application skills",
);

if (problems.length) {
  console.error(`Seed validation failed (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Seed valid: ${seed.exercises.length} exercises (${menu.length} on the menu), ${seed.learners.length} learners at ${score(A)}/3 each, every option cites the manifest.`);
