// demo: terminal interface for "What should I study next?".
//
// Every command opens the store, runs named Cypher from queries/, and exits.
// Add --json to any command for machine-readable output.
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT, open, run, plain } from "./store.mjs";
import { buildStore, removeStoreFile } from "./seed.mjs";
import { decide, explain, practise, practisePrompt, diff, REASONS, RULE, answerRefusal } from "./decisions.mjs";
import { readSync } from "node:fs";

export const FIXTURE = path.join(ROOT, "fixtures/census.rl");
export const STORE = process.env.DEMO_STORE ? path.resolve(process.env.DEMO_STORE) : path.join(ROOT, "work/demo.rl");

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const rel = (file) => path.relative(process.cwd(), file) || file;

function usage() {
  return `usage: ./demo <command> [options] [--json]

  reset                  copy the fixture to a fresh writable store (${rel(STORE)})
  plan LEARNER --minutes N [--cutoff SEQ]
                         choose the next exercise and record the decision
  compare A B --minutes N
                         plan for two learners side by side
  why DECISION [--alternative EXERCISE]
                         explain a recorded decision from the graph
  practise DECISION [--option KEY] [--event ID]
                         answer the chosen exercise; without --option, asks in the terminal
  diff OLD NEW           what changed between two decisions, and which evidence changed it
  seed [--out FILE]      rebuild the shipped fixture (default fixtures/census.rl)
  inspect [--store F]    counts, source locators and the shared query names (read-only)
  query CYPHER|FILE [--store F] [--param k=v ...]
                         run one read-only statement (or a .cypher file) against the store
                         --write is accepted only together with --store, for scratch copies
  verify-fixture         seed a fresh store and compare it with the shipped fixture

Set DEMO_STORE to use a different writable store.`;
}

const BOOLEAN_FLAGS = new Set(["json", "write", "help", "full"]);

function parse(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (BOOLEAN_FLAGS.has(key) || next === undefined || next.startsWith("--")) args[key] = true;
      else {
        const v = argv[++i];
        args[key] = key in args ? [].concat(args[key], v) : v;
      }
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
    if (isFixture(STORE)) throw new Error("refusing to reset onto the shipped fixture; DEMO_STORE must name a separate file");
    const before = sha256(FIXTURE);
    mkdirSync(path.dirname(STORE), { recursive: true });
    removeStoreFile(STORE);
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

  plan(args) {
    const [, ref] = args._;
    if (!ref) throw new Error("plan needs a learner, e.g. ./demo plan A --minutes 15");
    const { conn } = openWritable(STORE);
    return decide(conn, { ref, minutes: minutesArg(args), cutoff: optionalInt(args.cutoff, "--cutoff") });
  },

  compare(args) {
    const [, a, b] = args._;
    if (!a || !b) throw new Error("compare needs two learners, e.g. ./demo compare A B --minutes 15");
    const { conn } = openWritable(STORE);
    const minutes = minutesArg(args);
    const left = decide(conn, { ref: a, minutes });
    const right = decide(conn, { ref: b, minutes });
    return {
      minutes,
      same_goal: left.goal === right.goal,
      same_score: left.score.correct === right.score.correct && left.score.attempted === right.score.attempted,
      different_choice: left.rows[0]?.exercise !== right.rows[0]?.exercise,
      decisions: [left, right],
    };
  },

  why(args) {
    const [, id] = args._;
    if (!id) throw new Error("why needs a decision id, e.g. ./demo why dec.a.1");
    const { conn } = open(existsSync(STORE) ? STORE : FIXTURE, { readOnly: true });
    return { ...explain(conn, id, args.alternative === true ? undefined : args.alternative), full: !!args.full };
  },

  practise(args) {
    const [, id] = args._;
    if (!id) throw new Error("practise needs a decision id, e.g. ./demo practise dec.a.1");
    const { conn } = openWritable(STORE);
    let option = args.option;
    if (option === undefined || option === true) {
      const shown = practisePrompt(conn, id);
      const refusal = answerRefusal(shown, id);
      if (refusal) throw new Error(refusal);
      if (!process.stdin.isTTY) throw new Error("no terminal to ask in: pass --option KEY");
      console.log(renderPrompt(shown));
      option = readLine(`Your answer (${shown.options.map((o) => o.key).join("/")}): `);
    }
    return practise(conn, { decision: id, option, event: args.event === true ? undefined : args.event });
  },

  diff(args) {
    const [, a, b] = args._;
    if (!a || !b) throw new Error("diff needs two decision ids, e.g. ./demo diff dec.a.1 dec.a.2");
    const { conn } = open(existsSync(STORE) ? STORE : FIXTURE, { readOnly: true });
    return diff(conn, a, b);
  },

  query(args) {
    const [, text] = args._;
    if (!text) throw new Error('query needs a statement, e.g. ./demo query "MATCH (l:Learner) RETURN l.id"');
    if (args.write && !args.store) throw new Error("--write needs an explicit --store (use a scratch copy, never the shipped fixture)");
    const file = path.resolve(args.store ?? (existsSync(STORE) ? STORE : FIXTURE));
    const statement = text.endsWith(".cypher") ? readFileSync(path.resolve(text), "utf8") : text;
    const params = Object.fromEntries([].concat(args.param ?? []).map((kv) => {
      const i = kv.indexOf("=");
      const v = kv.slice(i + 1);
      return [kv.slice(0, i), /^-?\d+$/.test(v) ? Number(v) : v];
    }));
    const { db, conn } = args.write ? openWritable(file) : open(file, { readOnly: true });
    const result = conn.query(statement, params);
    const out = { store: rel(file), columns: result.columns, rows: plain(result.rows), stats: plain(result.stats) };
    if (args.write) db.checkpoint();
    return out;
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

function minutesArg(args) {
  const m = optionalInt(args.minutes, "--minutes");
  if (m === undefined) throw new Error("--minutes is required");
  return m;
}
function optionalInt(v, flag) {
  if (v === undefined) return undefined;
  if (typeof v !== "string" || !/^\d+$/.test(v)) throw new Error(`${flag} needs a whole number, e.g. ${flag} 15`);
  return Number(v);
}

/** Open the writable demo store; never the shipped fixture, whatever path or link names it. */
/** True when `file` is the shipped fixture by path, symbolic link or hard link. */
function isFixture(file) {
  const real = (f) => (existsSync(f) ? realpathSync(f) : path.resolve(f));
  if (real(file) === real(FIXTURE)) return true;
  if (!existsSync(file) || !existsSync(FIXTURE)) return false;
  const a = statSync(file), b = statSync(FIXTURE);
  return a.dev === b.dev && a.ino === b.ino;
}

function openWritable(file) {
  if (isFixture(file)) throw new Error("refusing to write to the shipped fixture; run ./demo reset and use work/demo.rl");
  return open(file);
}

function readLine(question) {
  process.stdout.write(question);
  const buf = Buffer.alloc(256);
  let line = "";
  for (;;) {
    const n = readSync(0, buf, 0, buf.length, null);
    if (n <= 0) break;
    line += buf.toString("utf8", 0, n);
    if (line.includes("\n")) break;
  }
  return line.split("\n")[0].trim();
}

// ------------------------------------------------------------ rendering
function renderPrompt(p) {
  return [`${p.name} · ${p.exercise} (${p.minutes} min) · from decision ${p.decision}`, p.task ? `Task: ${p.task}` : "", "",
    p.prompt, "", ...p.options.map((o) => `  (${o.key}) ${o.text}`), ""].filter((l, i) => l !== "" || i > 1).join("\n");
}

const skillOf = (row) => row.evidence.map((e) => e.skill).join(" + ");
const evidenceOf = (row) => {
  const used = row.evidence.filter((e) => e.attempt);
  if (!used.length) return "no earlier answer on this skill, so this is a starting point";
  return used.map((e) => `${e.attempt} on ${e.item} (${e.correct ? "correct" : "wrong"})`).join(", ");
};

function renderDecision(d, { indent = "" } = {}) {
  const [win, alt] = d.rows;
  const lines = [
    `${indent}${d.name} · decision ${d.decision} · ${d.minutes} min · evidence up to event ${d.cutoff}`,
    `${indent}Score so far: ${d.score.correct}/${d.score.attempted} (the score plays no part in the choice)`,
  ];
  if (!win) {
    lines.push(`${indent}No exercise fits: nothing on the menu is unattempted, serves the goal and fits ${d.minutes} minutes.`);
  } else {
    lines.push(`${indent}Next:        ${win.exercise} (${win.minutes} min)`);
    lines.push(`${indent}  because    ${REASONS[win.reason]} [${skillOf(win)}]`);
    lines.push(`${indent}  evidence   ${evidenceOf(win)}`);
    if (alt) {
      lines.push(`${indent}Alternative: ${alt.exercise} (${alt.minutes} min)`);
      lines.push(`${indent}  because    ${REASONS[alt.reason]} [${skillOf(alt)}]`);
      lines.push(`${indent}  evidence   ${evidenceOf(alt)}`);
    }
  }
  for (const n of d.needs.filter((n) => n.fresh.length === 0)) lines.push(`${indent}Still to work on: ${needText(n, d.minutes)}`);
  lines.push(`${indent}Explain:     ./demo why ${d.decision}`);
  return lines.join("\n");
}

/** Why an exercise was not a candidate, from the Exclusion stored with the decision. */
const STORED_REASONS = {
  already_attempted: (n) => `already attempted as ${n.attempted.join(", ")}, and only exercises not yet attempted are eligible`,
  not_in_goal: () => "it did not serve this goal",
  over_budget: (n) => `it takes ${n.minutes} min, over the ${n.budget} min budget`,
  components_not_ready: () => "its component skills did not all have a correct latest answer",
  beyond_candidate_limit: () => "it was eligible, but ranked below the number of candidates a decision keeps",
  not_on_menu: () => "it was not on the menu when this decision was made",
};

/**
 * Why an exercise was not a candidate. A stored reason is used as recorded.
 * Otherwise (a decision recorded without exclusions) the why-not query's facts
 * are used: attempts and budget are the decision's own, course links are read
 * as they are now, so when the current facts would make it eligible, say that
 * the links have changed.
 */
function notCandidateText(n) {
  if (n.reason && STORED_REASONS[n.reason]) return STORED_REASONS[n.reason](n);
  const componentsReady = (n.components ?? []).length > 0 && n.components.every((c) => c.latest?.correct === true);
  return n.history_item ? "it is an earlier assessment item, not a menu exercise"
    : n.attempted?.length ? `already attempted as ${n.attempted.join(", ")}, and only exercises not yet attempted are eligible`
    : !n.serves_goal ? "in the current course map it does not serve this goal"
    : n.minutes > n.budget ? `it takes ${n.minutes} min, over the ${n.budget} min budget`
    : n.draws_on?.length && !componentsReady ? "its component skills did not all have a correct latest answer"
    : "it would be eligible under the current course links, so they have changed since this decision";
}

/** One stored Exclusion row from why.cypher, with the latest answers behind a components_not_ready reason. */
function exclusionText(e) {
  const text = notCandidateText({ ...e, attempted: e.used.map((u) => u.attempt) });
  if (e.reason !== "components_not_ready") return text;
  const skills = [...new Set([...e.used.map((u) => u.skill), ...e.not_ready])].sort();
  const latest = skills.map((sk) => {
    const u = e.used.find((x) => x.skill === sk);
    return `${sk}: ${u ? `${u.attempt} ${u.correct ? "correct" : "wrong"}` : "no answer yet"}`;
  });
  return `${text} (${latest.join("; ")})`;
}

function needText(n, minutes) {
  const head = `${n.skill} (latest answer ${n.attempt} was wrong): `;
  const over = n.over_budget ?? [];
  const body = over.length
    ? `nothing fresh within ${minutes} minutes; ${over.join(", ")} does not fit the budget`
    : "no fresh exercise for this need";
  return head + body + (n.revisit.length ? `; revisit available: ${n.revisit.join(", ")}` : "");
}

/** The passage behind an answer: the first source its option cites (falls back to the exercise's). */
function sourceFor(c, e) {
  return (e && e.option_cites?.[0]) || c.cites[0] || null;
}

function compactCandidate(label, c) {
  const out = [`${label}: ${c.exercise} (${c.minutes} min), ${REASONS[c.reason]}`];
  out.push(`  Skill:   ${c.skills.map((s) => `${s.title} (${s.id})`).join("; ")}`);
  const answers = c.evidence.length ? c.evidence : [null];
  for (const e of answers) {
    out.push(e ? `  Answer:  ${e.attempt}, event ${e.seq}, on ${e.item}: chose (${e.option}), ${e.correct ? "correct" : "wrong"}`
      : "  Answer:  none yet on this skill, so there is no evidence to build on");
    const p = sourceFor(c, e);
    if (p) {
      out.push(`  Source:  "${p.quote}"`);
      out.push(`           ${p.lesson}, ${p.doc_type} PDF p${p.pdf_page} (${p.passage})`);
      out.push(`  Context: ${p.supports} (our summary, not a quotation)`);
    }
  }
  return out.join("\n");
}

function renderCandidate(label, c) {
  const out = [`${label}: ${c.exercise} (${c.minutes} min), rank ${c.rank}, priority ${c.tier}: ${REASONS[c.reason]}`];
  if (c.task) out.push(`  Task:      ${c.task}`);
  if (!c.evidence.length) out.push("  Earlier answer: none on this skill (no evidence yet)");
  for (const e of c.evidence) {
    out.push(`  Earlier answer: ${e.attempt} (event ${e.seq}) on ${e.item}`);
    out.push(`    Prompt:  ${e.prompt}`);
    out.push(`    Chose (${e.option}): ${e.option_text}`);
    out.push(`    Key:     ${e.correct ? "correct" : "wrong"}. ${e.rationale}`);
  }
  out.push(`  Judgment tested: ${c.skills.map((s) => `${s.id} (${s.title})`).join("; ")}`);
  for (const p of c.cites) {
    out.push(`  Source:   ${p.passage}, ${p.lesson}, ${p.doc_type} PDF p${p.pdf_page}`);
    out.push(`    "${p.quote}"`);
    out.push(`    ${p.locator}`);
  }
  return out.join("\n");
}

const render = {
  query: (r) => {
    if (!r.rows.length) return `(no rows)${r.stats && Object.values(r.stats).some((v) => v) ? `  ${JSON.stringify(r.stats)}` : ""}`;
    const cell = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
    const w = r.columns.map((c) => Math.min(60, Math.max(c.length, ...r.rows.map((row) => cell(row[c]).length))));
    const line = (vals) => vals.map((v, i) => cell(v).slice(0, 60).padEnd(w[i])).join("  ");
    return [line(r.columns), line(w.map((n) => "-".repeat(n))), ...r.rows.map((row) => line(r.columns.map((c) => row[c])))].join("\n");
  },
  plan: (d) => renderDecision(d),
  practise: (r) =>
    [
      `${r.replayed ? "Already recorded" : "Recorded"} ${r.event} (event ${r.seq}) for ${r.learner}: ${r.exercise}, option ${r.option}, ${r.correct ? "correct" : "wrong"}.`,
      `  ${r.rationale}`,
      `Next: ./demo plan ${r.learner} --minutes ${r.prompt.budget}`,
    ].join("\n"),
  diff: (r) => {
    const fmt = (w) => (w ? `${w.exercise} (priority ${w.tier}: ${REASONS[w.reason]})` : "nothing");
    const lines = [
      `${r.name}: ${r.old} (evidence up to event ${r.old_cutoff}, ${r.old_minutes} min) -> ${r.new} (evidence up to event ${r.new_cutoff}, ${r.new_minutes} min)`,
      `Before: ${fmt(r.before)}`,
      `After:  ${fmt(r.after)}`,
      r.backwards ? "Evidence the newer-numbered decision did not see:" : r.new_evidence.length ? "New evidence:" : "New evidence: none",
      ...r.new_evidence.map((e) => `  ${e.attempt} (event ${e.seq}) answered ${e.exercise} with option ${e.option}: ${e.correct ? "correct" : "wrong"}` +
        (e.used_by_new.length ? `; used by the new decision for ${e.used_by_new.map((u) => `rank ${u.rank} ${u.exercise}`).join(", ")}` : "")),
      `So: ${r.explanation}.`,
    ];
    if (r.moves.length) {
      lines.push("Ranking changes:");
      for (const m of r.moves) {
        const f = (x) => (x ? `rank ${x.rank}, priority ${x.tier}` : "not a candidate");
        const why = !m.after && m.why_not ? ` (${notCandidateText(m.why_not)})`
          : !m.before && m.why_not_before ? ` (before: ${notCandidateText(m.why_not_before)})` : "";
        lines.push(`  ${m.exercise}: ${f(m.before)} -> ${f(m.after)}${why}`);
      }
    }
    return lines.join("\n");
  },
  compare: (r) =>
    [
      `Same goal: ${r.same_goal ? "yes" : "NO"} · same menu and budget (${r.minutes} min) · same score: ${r.same_score ? "yes" : "NO"} · different next exercise: ${r.different_choice ? "yes" : "no"}`,
      "",
      ...r.decisions.map((d) => renderDecision(d, { indent: "  " }) + "\n"),
    ].join("\n"),
  why: (w) => {
    const head = `Decision ${w.decision} for ${w.name}: ${w.minutes} min, evidence up to event ${w.cutoff}, rule ${w.rule_version}, recorded ${w.at}`;
    const needLines = (w.needs ?? []).filter((n) => n.fresh.length === 0).map((n) => `Still to work on: ${needText(n, w.minutes)}.`);
    if (!w.winner) return [head, "No exercise fitted; nothing was chosen.", ...needLines].join("\n");
    const show = w.full ? renderCandidate : compactCandidate;
    const parts = [head, "", show("Chosen", w.winner)];
    if (!w.full) {
      for (const e of w.winner.evidence) {
        parts.push(`  Graph:   (${w.decision})-[:HAS_CANDIDATE]->(rank ${w.winner.rank})-[:USED]->(${e.attempt})-[:ANSWERED]->(${e.item})-[:TARGETS]->(${e.skill})`);
      }
    }
    if (w.other) {
      parts.push("", show(w.other.displayed ? "Alternative shown" : "Compared with", w.other));
      parts.push("", `Why ${w.winner.exercise} ranks above ${w.other.exercise}: ${w.comparison.text}.`);
    } else if (w.not_candidate) {
      const n = w.not_candidate;
      parts.push("", `${n.exercise} was not a candidate in this decision: ${notCandidateText(n)}.`);
    }
    if (needLines.length) parts.push("", ...needLines);
    if (!w.full) {
      parts.push("", `More: ./demo why ${w.decision}${w.other && !w.other.displayed ? ` --alternative ${w.other.exercise}` : ""} --full   (prompts, rationales, all sources, the rule, the graph path)`);
      return parts.join("\n");
    }
    parts.push("", "Rule (lower priority number wins):", ...RULE.map((r) => `  ${r}`));
    const w1 = w.winner;
    const path1 = w1.evidence.length
      ? w1.evidence.map((e) => `(${w.decision})-[:HAS_CANDIDATE]->(rank ${w1.rank})-[:USED]->(${e.attempt})-[:ANSWERED]->(${e.item})-[:TARGETS]->(${e.skill})<-[:REQUIRES]-(${w.goal})`)
      : [`(${w.decision})-[:HAS_CANDIDATE]->(rank ${w1.rank})-[:OF]->(${w1.exercise}); no attempt used`];
    parts.push("", "Result path:", ...path1.map((p) => `  ${p}`), `  (${w.decision})-[:HAS_CANDIDATE]->(rank ${w1.rank})-[:CITES]->(${w1.cites.map((c) => c.passage).join(", ")})`);
    if (w.exclusions?.length || w.off_goal?.length) {
      parts.push("", "Not candidates (stored with the decision):", ...w.exclusions.map((e) => `  ${e.exercise}: ${exclusionText(e)}`));
      if (w.off_goal?.length) parts.push(`  did not serve this goal: ${w.off_goal.join(", ")}`);
    }
    return parts.join("\n");
  },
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
    const busy = e.stage === "internal" || /internal error/i.test(e.message);
    const message = busy ? "the store is in use by another ./demo process (or could not be opened); try again" : e.message;
    if (args.json) console.log(JSON.stringify({ error: message, command: name }, null, 2));
    else console.error(`demo ${name}: ${message}`);
    return 1;
  }
}
