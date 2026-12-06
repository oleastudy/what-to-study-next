// record-attempt: append one answer to the presented exercise version. The
// option must be offered by that exercise; its key, read from the graph,
// decides the result. Returns no row (and writes nothing) if either check fails.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:CHOSE]->(x:ExerciseVersion {id: $exercise}),
      (x)-[:OFFERS]->(o:Option {key: $option})
CALL (l) {
  OPTIONAL MATCH (l)-[:MADE]->(prev:Attempt)
  RETURN coalesce(max(prev.seq), 0) + 1 AS seq
}
CREATE (l)-[:MADE]->(t:Attempt {id: $event, seq: seq, correct: o.correct, source: 'practise'}),
       (t)-[:ANSWERED]->(x),
       (t)-[:SELECTED]->(o),
       (t)-[:PROMPTED_BY]->(r)
RETURN t.id AS event, t.seq AS seq, t.correct AS correct, l.id AS learner, x.id AS exercise,
       o.key AS option, r.id AS decision, o.rationale AS rationale
