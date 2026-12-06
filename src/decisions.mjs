// Application operations over the graph: choose, record and explain.
// Ranking, eligibility and evidence all come from Cypher in queries/; this
// module binds parameters, sets transaction boundaries and shapes output.
import { cypher, run, inTransaction, plain, NO_CUTOFF } from "./store.mjs";

export const DISPLAYED = 2;

export function resolveLearner(conn, ref) {
  const rows = run(conn, "resolve-learner", { ref: String(ref) });
  if (rows.length !== 1) throw new Error(rows.length ? `"${ref}" matches more than one learner` : `no learner "${ref}"`);
  return rows[0];
}

/** All ranked candidate rows for a learner, without recording anything. */
export function rank(conn, { learner, goal, minutes, cutoff = NO_CUTOFF, limit = 100 }) {
  return run(conn, "plan", { learner, goal, minutes, cutoff, limit }).map((r, i) => ({ rank: i + 1, ...r }));
}

export function score(conn, { learner, cutoff = NO_CUTOFF }) {
  return run(conn, "score", { learner, cutoff })[0];
}

function runStatements(conn, name, params) {
  for (const q of cypher(name).split(/^;\s*$/m).map((s) => s.trim()).filter(Boolean)) conn.query(q, params);
}

/**
 * Choose and record. The plan query and the write share one transaction, and
 * the rows written are exactly the rows the plan query returned.
 */
export function decide(conn, { ref, minutes, cutoff, at = new Date().toISOString() }) {
  if (!Number.isInteger(minutes) || minutes <= 0) throw new Error("--minutes must be a positive whole number");
  const who = resolveLearner(conn, ref);
  const { out } = inTransaction(conn, () => {
    const latest = run(conn, "latest-seq", { learner: who.learner })[0];
    const pinned = cutoff ?? latest.seq; // pin the evidence available now
    const rows = rank(conn, { learner: who.learner, goal: who.goal, minutes, cutoff: pinned });
    const needs = run(conn, "needs", { learner: who.learner, goal: who.goal, minutes, cutoff: pinned });
    const id = `dec.${who.learner.split(".").pop()}.${latest.decisions + 1}`;
    runStatements(conn, "record-decision", {
      id, learner: who.learner, goal: who.goal, minutes, cutoff: pinned, at, rows, needs,
    });
    return { decision: id, learner: who.learner, name: who.name, goal: who.goal, rule_version: who.rule_version,
      minutes, cutoff: pinned, rows, needs };
  });
  return { ...out, score: score(conn, { learner: out.learner, cutoff: out.cutoff }) };
}

/** Read a stored decision. `alternative` names any exercise to compare with the winner. */
export function explain(conn, decisionId, alternative) {
  const rows = run(conn, "why", { decision: decisionId });
  if (!rows.length) throw new Error(`no decision "${decisionId}"`);
  const d = rows[0];
  d.candidates.sort((a, b) => a.rank - b.rank);
  const winner = d.candidates[0] ?? null;
  let other = d.candidates[1] ?? null;
  let notCandidate = null;
  if (alternative) {
    const want = String(alternative).toLowerCase();
    const match = (c) => c.exercise.toLowerCase() === want || c.exercise.toLowerCase().includes(want);
    other = d.candidates.find(match) ?? null;
    if (!other) {
      const id = alternative.includes(".") ? alternative : null;
      const facts = run(conn, "why-not", { decision: decisionId, exercise: id ?? `ex.${alternative}.v1` });
      notCandidate = facts[0] ?? { exercise: alternative, unknown: true };
    }
  }
  return { ...plain(d), winner, other, not_candidate: notCandidate, comparison: compareRows(winner, other) };
}

export const REASONS = {
  recent_miss: "the latest answer on this skill was wrong",
  untested: "no answer on this skill yet",
  integration_ready: "every skill it combines has a correct latest answer",
  further_practice: "the latest answer on this skill was correct",
};

export const RULE = [
  "1 recent miss on a goal skill",
  "2 untested goal skill",
  "3 two-case exercise, once both component skills have a correct latest answer",
  "4 further practice on a skill already answered correctly",
  "ties: authored order, then id; only exercises within the time budget and not yet attempted",
];

function compareRows(a, b) {
  if (!a || !b) return null;
  if (a.exercise === b.exercise) return { same: true };
  if (a.tier !== b.tier) {
    return { by: "priority", text: `priority ${a.tier} (${a.reason}) comes before priority ${b.tier} (${b.reason})` };
  }
  if (a.ord !== b.ord) return { by: "order", text: `same priority (${a.reason}); authored order ${a.ord} comes before ${b.ord}` };
  return { by: "id", text: `same priority and order; id ${a.exercise} sorts before ${b.exercise}` };
}

/** The exercise a decision chose, ready to present (no answer keys). */
export function practisePrompt(conn, decisionId) {
  const rows = run(conn, "practise-prompt", { decision: decisionId });
  if (!rows.length) throw new Error(`decision "${decisionId}" does not exist or chose no exercise`);
  return rows[0];
}

/**
 * Record one answer to the exercise a decision presented. Replaying the same
 * event id with the same payload returns the stored event; a different payload
 * for that id is refused. An option the exercise does not offer is refused.
 * Either refusal leaves the attempt history untouched.
 */
export function practise(conn, { decision, option, event }) {
  const shown = practisePrompt(conn, decision);
  const key = String(option ?? "").trim().toLowerCase();
  if (!shown.options.some((o) => o.key === key)) {
    throw new Error(`option "${option}" is not offered by ${shown.exercise}; choose one of ${shown.options.map((o) => o.key).join(", ")}`);
  }
  const { out } = inTransaction(conn, () => {
    const id = event ?? `evt.${shown.learner.split(".").pop()}.${run(conn, "latest-seq", { learner: shown.learner })[0].seq + 1}`;
    const existing = run(conn, "find-event", { event: id })[0];
    if (existing) {
      const same = existing.learner === shown.learner && existing.exercise === shown.exercise &&
        existing.option === key && existing.decision === decision;
      if (!same) {
        throw new Error(`event ${id} is already recorded with a different payload ` +
          `(${existing.learner}, ${existing.exercise}, option ${existing.option}, decision ${existing.decision}); nothing was written`);
      }
      return { ...existing, replayed: true };
    }
    const rows = run(conn, "record-attempt", { decision, exercise: shown.exercise, option: key, event: id });
    if (rows.length !== 1) throw new Error("the answer did not match the presented exercise; nothing was written");
    return { ...rows[0], replayed: false };
  });
  return { ...out, prompt: shown };
}

/** Compare two stored decisions for one learner and name the evidence that changed the ranking. */
export function diff(conn, oldId, newId) {
  const rows = run(conn, "diff", { old: oldId, new: newId });
  if (!rows.length) throw new Error(`need two existing decisions, got "${oldId}" and "${newId}"`);
  const d = rows[0];
  if (d.learner !== d.learner_new) throw new Error("the two decisions are for different learners");
  const a = explain(conn, oldId);
  const b = explain(conn, newId);
  const before = a.winner, after = b.winner;
  const changed = (before?.exercise ?? null) !== (after?.exercise ?? null);
  const decisive = d.new_evidence.filter((e) => e.used_by_new.some((u) => u.rank === 1));
  const ranks = (w) => Object.fromEntries(w.candidates.map((c) => [c.exercise, { rank: c.rank, tier: c.tier, reason: c.reason }]));
  const ra = ranks(a), rb = ranks(b);
  const moves = [...new Set([...Object.keys(ra), ...Object.keys(rb)])].map((x) => ({ exercise: x, before: ra[x] ?? null, after: rb[x] ?? null }))
    .filter((m) => JSON.stringify(m.before) !== JSON.stringify(m.after));
  let explanation;
  if (!d.new_evidence.length && d.old_minutes === d.new_minutes) {
    explanation = changed ? "no new evidence and the same budget, yet the choice changed (the menu or graph itself changed)"
      : "the ordering persisted: no new evidence was recorded between the two decisions";
  } else if (!changed) {
    explanation = "new evidence was recorded, but the same exercise still ranks first";
  } else if (decisive.length) {
    explanation = `the new choice rests on new evidence ${decisive.map((e) => e.attempt).join(", ")}`;
  } else {
    explanation = d.new_evidence.length
      ? `new evidence ${d.new_evidence.map((e) => e.attempt).join(", ")} removed or reprioritised the earlier choice`
      : "the budget changed";
  }
  return {
    learner: d.learner, name: d.name, old: oldId, new: newId,
    old_cutoff: d.old_cutoff, new_cutoff: d.new_cutoff, old_minutes: d.old_minutes, new_minutes: d.new_minutes,
    before: before && { exercise: before.exercise, tier: before.tier, reason: before.reason },
    after: after && { exercise: after.exercise, tier: after.tier, reason: after.reason, evidence: after.evidence.map((e) => e.attempt) },
    changed, new_evidence: d.new_evidence, decisive: decisive.map((e) => e.attempt), moves, explanation,
  };
}
