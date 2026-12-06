// score: a learner's raw total on the items they have attempted.
// Used only to show that two learners start level; it plays no part in ranking.
MATCH (l:Learner {id: $learner})-[:MADE]->(a:Attempt)
WHERE a.seq <= $cutoff
RETURN count(a) AS attempted,
       count(CASE WHEN a.correct THEN 1 END) AS correct
