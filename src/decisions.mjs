// Application operations over the graph: choose, record, explain, answer, diff.
// Ranking, eligibility and evidence all come from Cypher in queries/; this
// module binds parameters, sets transaction boundaries and shapes output.
import { cypher, run, inTransaction, plain, NO_CUTOFF } from "./store.mjs";

export const REASONS = {
  recent_miss: "the latest answer on this skill was wrong",
  untested: "no answer on this skill yet",
  integration_ready: "both skills it combines have a correct latest answer",
  further_practice: "the latest answer on this skill was correct",
};

export const RULE = [
  "1 a goal skill whose latest answer was wrong",
  "2 a goal skill with no answer yet",
  "3 the two-case exercise, once both of its skills have a correct latest answer",
  "4 further practice on a skill whose latest answer was correct",
  "ties: authored order, then id; only unattempted exercises within the time budget",
];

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

const suffix = (learnerId) => learnerId.split(".").pop();

/** Next free decision id with this learner's prefix (dec.<suffix>.<n>). */
function nextDecisionId(learnerId, existing) {
  const prefix = `dec.${suffix(learnerId)}.`;
  const used = existing.map((id) => Number(id.slice(prefix.length))).filter(Number.isInteger);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

/**
 * Choose and record. The plan query, the needs query and the write share one
 * transaction, and the rows written are exactly the rows the plan query returned.
 */
export function decide(conn, { ref, minutes, cutoff, at = new Date().toISOString() }) {
  if (!Number.isInteger(minutes) || minutes <= 0) throw new Error("--minutes must be a positive whole number");
  const who = resolveLearner(conn, ref);
  const { out } = inTransaction(conn, () => {
    const latest = run(conn, "latest-seq", { learner: who.learner, prefix: `dec.${suffix(who.learner)}.` })[0];
    // Pin the evidence available now; a replay may look further back, never ahead.
    const pinned = cutoff === undefined ? latest.seq : Math.min(cutoff, latest.seq);
    const rows = rank(conn, { learner: who.learner, goal: who.goal, minutes, cutoff: pinned });
    const needs = run(conn, "needs", { learner: who.learner, goal: who.goal, minutes, cutoff: pinned });
    const id = nextDecisionId(who.learner, latest.decision_ids);
    runStatements(conn, "record-decision", { id, learner: who.learner, goal: who.goal, minutes, cutoff: pinned, at, rows, needs });
    return { decision: id, learner: who.learner, name: who.name, goal: who.goal, rule_version: who.rule_version,
      minutes, cutoff: pinned, rows, needs };
  });
  return { ...out, score: score(conn, { learner: out.learner, cutoff: out.cutoff }) };
}

/** Find one candidate by exact id, by short name (ex.<name>.v1) or by a unique fragment. */
function pick(candidates, want) {
  const w = String(want).toLowerCase();
  const exact = candidates.filter((c) => c.exercise.toLowerCase() === w || c.exercise.toLowerCase() === `ex.${w}.v1`);
  if (exact.length) return { found: exact[0] };
  const partial = candidates.filter((c) => c.exercise.toLowerCase().includes(w));
  if (partial.length === 1) return { found: partial[0] };
  if (partial.length > 1) return { ambiguous: partial.map((c) => c.exercise) };
  return {};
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
    const { found, ambiguous } = pick(d.candidates, alternative);
    if (ambiguous) throw new Error(`"${alternative}" matches ${ambiguous.join(", ")}; name one exactly`);
    if (found && winner && found.exercise === winner.exercise) {
      throw new Error(`${found.exercise} is the chosen exercise; name a different one to compare`);
    }
    other = found ?? null;
    if (!found) {
      const id = String(alternative).includes(".") ? alternative : `ex.${alternative}.v1`;
      notCandidate = run(conn, "why-not", { decision: decisionId, exercise: id })[0];
      if (!notCandidate) throw new Error(`no exercise "${alternative}"`);
    }
  }
  return { ...plain(d), winner, other, not_candidate: notCandidate, comparison: compareRows(winner, other) };
}

function compareRows(a, b) {
  if (!a || !b) return null;
  if (a.tier !== b.tier) {
    return { by: "priority", text: `priority ${a.tier} (${REASONS[a.reason]}) comes before priority ${b.tier} (${REASONS[b.reason]})` };
  }
  if (a.ord !== b.ord) return { by: "order", text: `both have priority ${a.tier} (${REASONS[a.reason]}); authored order ${a.ord} comes before ${b.ord}` };
  return { by: "id", text: `same priority and authored order; ${a.exercise} sorts before ${b.exercise} by id` };
}

/** The exercise a decision chose, ready to present (no answer keys). */
export function practisePrompt(conn, decisionId) {
  const rows = run(conn, "practise-prompt", { decision: decisionId });
  if (rows.length) return rows[0];
  if (run(conn, "why", { decision: decisionId }).length) {
    throw new Error(`decision ${decisionId} chose no exercise (nothing fitted its budget), so there is nothing to answer`);
  }
  throw new Error(`no decision "${decisionId}"`);
}

/** Why a decision cannot take a new answer, or null if it can. */
export function answerRefusal(shown, decision) {
  if (shown.answered_by.length) {
    return `decision ${decision} was already answered (${shown.answered_by.join(", ")}); run ./demo plan again for a new decision`;
  }
  if ((shown.latest_seq ?? 0) > shown.cutoff) {
    return `decision ${decision} used evidence up to event ${shown.cutoff}, but ${shown.learner} has answered since (event ${shown.latest_seq}); run ./demo plan again`;
  }
  return null;
}

/**
 * Record the one answer a decision allows. The default event id is derived
 * from the decision. Replaying the same event with the same payload returns
 * the stored event. Anything else that would add a second answer, answer a
 * decision overtaken by newer evidence, or reuse an event id with a different
 * payload is refused and writes nothing.
 */
export function practise(conn, { decision, option, event }) {
  const key = String(option ?? "").trim().toLowerCase();
  const { out } = inTransaction(conn, () => {
    const shown = practisePrompt(conn, decision);
    const id = event ?? `${decision}.answer`;
    const existing = run(conn, "find-event", { event: id })[0];
    if (existing) {
      const same = existing.learner === shown.learner && existing.exercise === shown.exercise &&
        existing.option === key && existing.decision === decision;
      if (!same && shown.answered_by.length) throw new Error(answerRefusal(shown, decision));
      if (!same) {
        throw new Error(`event ${id} is already recorded with a different payload ` +
          `(${existing.exercise}, option ${existing.option}, decision ${existing.decision}); nothing was written`);
      }
      return { ...existing, replayed: true, prompt: shown };
    }
    if (id.endsWith(".answer") && id !== `${decision}.answer`) {
      throw new Error(`event id ${id} is reserved for another decision's answer; omit --event or choose a different id`);
    }
    if (!shown.options.some((o) => o.key === key)) {
      throw new Error(`option "${option ?? ""}" is not offered by ${shown.exercise}; choose one of ${shown.options.map((o) => o.key).join(", ")}`);
    }
    const refusal = answerRefusal(shown, decision);
    if (refusal) throw new Error(refusal);
    const rows = run(conn, "record-attempt", { decision, exercise: shown.exercise, option: key, event: id });
    if (rows.length !== 1) throw new Error("the answer did not match the presented exercise; nothing was written");
    return { ...rows[0], replayed: false, prompt: shown };
  });
  return out;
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
  const backwards = d.new_cutoff < d.old_cutoff;
  const decisive = backwards ? [] : d.new_evidence.filter((e) => e.used_by_new.some((u) => u.rank === 1));
  const ranks = (w) => Object.fromEntries(w.candidates.map((c) => [c.exercise, { rank: c.rank, tier: c.tier, reason: c.reason }]));
  const ra = ranks(a), rb = ranks(b);
  const moves = [...new Set([...Object.keys(ra), ...Object.keys(rb)])].map((x) => ({ exercise: x, before: ra[x] ?? null, after: rb[x] ?? null }))
    .filter((m) => JSON.stringify(m.before) !== JSON.stringify(m.after))
    .map((m) => ({
      ...m,
      ...(m.after ? {} : { why_not: run(conn, "why-not", { decision: newId, exercise: m.exercise })[0] ?? null }),
      ...(m.before ? {} : { why_not_before: run(conn, "why-not", { decision: oldId, exercise: m.exercise })[0] ?? null }),
    }));
  const listed = (es) => es.map((e) => e.attempt).join(", ");
  let explanation;
  if (backwards) {
    explanation = `${newId} looked at older evidence (up to event ${d.new_cutoff}) than ${oldId} (up to event ${d.old_cutoff}), ` +
      `so it does not see ${listed(d.new_evidence)}`;
  } else if (!d.new_evidence.length) {
    explanation = d.old_minutes !== d.new_minutes ? `no new evidence; the budget changed from ${d.old_minutes} to ${d.new_minutes} minutes`
      : changed ? "no new evidence and the same budget, yet the choice changed, so the graph itself changed"
      : "the ordering persisted: no new evidence was recorded between the two decisions";
  } else if (!changed) {
    explanation = `new evidence (${listed(d.new_evidence)}) was recorded, but the same exercise still ranks first`;
  } else if (decisive.length) {
    explanation = `the new choice rests on new evidence ${listed(decisive)}`;
  } else {
    explanation = `new evidence ${listed(d.new_evidence)} removed or reprioritised the earlier choice` +
      (d.old_minutes !== d.new_minutes ? `, and the budget changed from ${d.old_minutes} to ${d.new_minutes} minutes` : "");
  }
  return {
    learner: d.learner, name: d.name, old: oldId, new: newId,
    old_cutoff: d.old_cutoff, new_cutoff: d.new_cutoff, old_minutes: d.old_minutes, new_minutes: d.new_minutes,
    before: before && { exercise: before.exercise, tier: before.tier, reason: before.reason },
    after: after && { exercise: after.exercise, tier: after.tier, reason: after.reason, evidence: after.evidence.map((e) => e.attempt) },
    changed, backwards, new_evidence: d.new_evidence, decisive: decisive.map((e) => e.attempt), moves, explanation,
  };
}
