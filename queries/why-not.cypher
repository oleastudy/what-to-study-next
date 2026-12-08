// why-not: for an exercise that was not a candidate in a stored decision,
// report its eligibility facts. A fallback only: decisions store an Exclusion
// for each menu exercise that was not a candidate (exclusions.cypher), and
// that record is read first. This query serves decisions recorded without
// exclusions, and earlier assessment items, which are never on the menu. Attempts are read as they stood at that
// decision's cutoff, and the budget is the decision's own. Course links
// (goal, TARGETS, DRAWS_ON) are read as they are now, so `serves_goal` and
// `components` describe the current course map.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:FOR_GOAL]->(g:Goal),
      (x:ExerciseVersion {id: $exercise})
RETURN x.id AS exercise, x.minutes AS minutes, r.minutes AS budget, x.ord IS NULL AS history_item,
       EXISTS { (g)-[:REQUIRES]->(:Skill)<-[:TARGETS|DRAWS_ON]-(x) } AS serves_goal,
       COLLECT { MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x) WHERE a.seq <= r.cutoff RETURN a.id } AS attempted,
       COLLECT { MATCH (x)-[:DRAWS_ON]->(s:Skill) RETURN s.id } AS draws_on,
       // for each component skill, the latest attempt within the cutoff (same rule as plan.cypher)
       COLLECT {
         MATCH (x)-[:DRAWS_ON]->(s:Skill)
         WITH s, COLLECT {
           MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(:ExerciseVersion)-[:TARGETS]->(s)
           WHERE a.seq <= r.cutoff
           RETURN {attempt: a.id, seq: a.seq, correct: a.correct}
         } AS tried
         RETURN {skill: s.id, latest: reduce(best = null, t IN tried |
           CASE WHEN best IS NULL OR t.seq > best.seq OR (t.seq = best.seq AND t.attempt > best.attempt) THEN t
                ELSE best END)}
       } AS components
