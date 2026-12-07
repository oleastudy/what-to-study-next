// plan: rank the next exercise for one learner, goal and time budget.
//
// Parameters
//   $learner  learner id
//   $goal     goal id
//   $minutes  time budget; an exercise is eligible when minutes <= $minutes
//   $cutoff   only attempts with seq <= $cutoff count, both as evidence and
//             to rule an exercise out as already attempted
//   $limit    maximum rows returned (2 = winner and alternative)
//
// Priority (lower tier wins), then authored order (ord), then id:
//   1 recent_miss       the latest attempt on the exercise's skill was wrong
//   2 untested          no attempt on the skill yet
//   3 integration_ready every skill an integration exercise draws on has a
//                       correct latest attempt (and at least one attempt)
//   4 further_practice  the latest attempt on the skill was correct
//
// "Latest" is the attempt on the skill with the highest seq, then id, within
// the cutoff, chosen by comparing every such attempt (reduce), not by result
// order. Each row carries its own evidence: for every skill behind the reason,
// the decisive attempt, the item it answered, and the skill and goal it reached.
MATCH (l:Learner {id: $learner})-[:PURSUES]->(g:Goal {id: $goal})
CALL (l, g) {
  // Single-skill exercises
  MATCH (g)-[:REQUIRES]->(s:Skill)<-[:TARGETS]-(x:ExerciseVersion)
  WHERE x.ord IS NOT NULL
    AND x.minutes <= $minutes
    AND NOT EXISTS { (l)-[:MADE]->(done:Attempt)-[:ANSWERED]->(x) WHERE done.seq <= $cutoff }
  OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion)-[:TARGETS]->(s)
  WHERE a.seq <= $cutoff
  WITH g, x, s, collect({attempt: a.id, seq: a.seq, correct: a.correct, item: item.id}) AS tried
  // latest = the attempt on this skill with the highest seq (then id) within the cutoff
  WITH g, x, s, reduce(best = null, t IN tried |
         CASE WHEN t.attempt IS NULL THEN best
              WHEN best IS NULL OR t.seq > best.seq OR (t.seq = best.seq AND t.attempt > best.attempt) THEN t
              ELSE best END) AS latest
  WITH g, x, s,
       CASE WHEN latest.attempt IS NULL THEN null ELSE latest END AS latest
  RETURN x,
         CASE
           WHEN latest IS NULL THEN 2
           WHEN latest.correct THEN 4
           ELSE 1
         END AS tier,
         CASE
           WHEN latest IS NULL THEN 'untested'
           WHEN latest.correct THEN 'further_practice'
           ELSE 'recent_miss'
         END AS reason,
         [{skill: s.id, goal: g.id, attempt: latest.attempt, item: latest.item,
           correct: latest.correct, seq: latest.seq}] AS evidence

  UNION ALL

  // Integration exercises: eligible only when every component skill has a
  // correct latest attempt. Requires at least one attempt per skill, because
  // all() over an empty list is true.
  MATCH (g)-[:REQUIRES]->(:Skill)<-[:DRAWS_ON]-(x:ExerciseVersion)
  WHERE x.ord IS NOT NULL
    AND x.minutes <= $minutes
    AND NOT EXISTS { (l)-[:MADE]->(done:Attempt)-[:ANSWERED]->(x) WHERE done.seq <= $cutoff }
  WITH DISTINCT g, x
  MATCH (x)-[:DRAWS_ON]->(s:Skill)
  OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion)-[:TARGETS]->(s)
  WHERE a.seq <= $cutoff
  WITH g, x, s, collect({attempt: a.id, seq: a.seq, correct: a.correct, item: item.id}) AS tried
  // latest = the attempt on this skill with the highest seq (then id) within the cutoff
  WITH g, x, s, reduce(best = null, t IN tried |
         CASE WHEN t.attempt IS NULL THEN best
              WHEN best IS NULL OR t.seq > best.seq OR (t.seq = best.seq AND t.attempt > best.attempt) THEN t
              ELSE best END) AS latest
  WITH g, x, collect({skill: s.id, goal: g.id, attempt: latest.attempt, item: latest.item,
                      correct: latest.correct, seq: latest.seq}) AS evidence
  WHERE size(evidence) > 0
    AND all(e IN evidence WHERE e.attempt IS NOT NULL AND e.correct = true)
  RETURN x, 3 AS tier, 'integration_ready' AS reason, evidence
}
RETURN x.id AS exercise, x.ord AS ord, x.minutes AS minutes, tier, reason, evidence
ORDER BY tier ASC, ord ASC, exercise ASC
LIMIT $limit
