// find-event: an already recorded attempt with this event id, and its payload.
MATCH (l:Learner)-[:MADE]->(t:Attempt {id: $event})-[:ANSWERED]->(x:ExerciseVersion),
      (t)-[:SELECTED]->(o:Option)
OPTIONAL MATCH (t)-[:PROMPTED_BY]->(r:Recommendation)
RETURN t.id AS event, t.seq AS seq, t.correct AS correct, l.id AS learner, x.id AS exercise,
       o.key AS option, r.id AS decision, o.rationale AS rationale
