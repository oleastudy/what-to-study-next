// judge/attempts: every recorded answer, the option chosen, its key, and the skill it tested.
MATCH (l:Learner)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x:ExerciseVersion)-[:TARGETS]->(s:Skill),
      (a)-[:SELECTED]->(o:Option)
RETURN l.name AS learner, a.seq AS seq, a.id AS event, x.id AS exercise, o.key AS chose,
       a.correct AS correct, s.id AS skill
ORDER BY learner, seq
