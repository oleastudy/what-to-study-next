// why-not: for an exercise that was not a candidate in a stored decision,
// report the eligibility facts as they stood under that decision's budget
// and cutoff.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:FOR_GOAL]->(g:Goal),
      (x:ExerciseVersion {id: $exercise})
RETURN x.id AS exercise, x.minutes AS minutes, r.minutes AS budget, x.ord IS NULL AS history_item,
       EXISTS { (g)-[:REQUIRES]->(:Skill)<-[:TARGETS|DRAWS_ON]-(x) } AS serves_goal,
       COLLECT { MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x) WHERE a.seq <= r.cutoff RETURN a.id } AS attempted,
       COLLECT { MATCH (x)-[:DRAWS_ON]->(s:Skill) RETURN s.id } AS draws_on
