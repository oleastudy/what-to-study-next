// needs: goal skills whose latest answer (within the cutoff) was wrong, with
// the fresh menu exercises still available for each within the budget, and
// any menu exercise already used for it (a labelled revisit), and fresh
// exercises that exist but do not fit the budget. A need with no
// fresh exercise stays visible here even though it has no candidate row.
MATCH (l:Learner {id: $learner})-[:PURSUES]->(g:Goal {id: $goal})-[:REQUIRES]->(s:Skill)
MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion)-[:TARGETS]->(s)
WHERE a.seq <= $cutoff
  AND a.correct = false
  AND NOT EXISTS { (l)-[:MADE]->(b:Attempt)-[:ANSWERED]->(:ExerciseVersion)-[:TARGETS]->(s)
                   WHERE b.seq <= $cutoff AND (b.seq > a.seq OR (b.seq = a.seq AND b.id > a.id)) }
RETURN s.id AS skill, s.title AS title, a.id AS attempt, a.seq AS seq, item.id AS item,
       COLLECT { MATCH (s)<-[:TARGETS]-(x:ExerciseVersion)
                 WHERE x.ord IS NOT NULL AND x.minutes <= $minutes
                   AND NOT EXISTS { (l)-[:MADE]->(d:Attempt)-[:ANSWERED]->(x) WHERE d.seq <= $cutoff }
                 RETURN x.id ORDER BY x.ord } AS fresh,
       COLLECT { MATCH (s)<-[:TARGETS]-(x:ExerciseVersion)
                 WHERE x.ord IS NOT NULL
                   AND EXISTS { (l)-[:MADE]->(d:Attempt)-[:ANSWERED]->(x) WHERE d.seq <= $cutoff }
                 RETURN x.id ORDER BY x.ord } AS revisit,
       COLLECT { MATCH (s)<-[:TARGETS]-(x:ExerciseVersion)
                 WHERE x.ord IS NOT NULL AND x.minutes > $minutes
                   AND NOT EXISTS { (l)-[:MADE]->(d:Attempt)-[:ANSWERED]->(x) WHERE d.seq <= $cutoff }
                 RETURN x.id + ' (' + toString(x.minutes) + ' min)' ORDER BY x.ord } AS over_budget
ORDER BY skill
