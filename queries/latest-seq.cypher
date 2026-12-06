// latest-seq: the learner's most recent event sequence number (0 with no history),
// and existing decision ids with this learner's prefix (to pick the next free one).
MATCH (l:Learner {id: $learner})
OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)
RETURN coalesce(max(a.seq), 0) AS seq,
       COLLECT { MATCH (r:Recommendation) WHERE r.id STARTS WITH $prefix RETURN r.id } AS decision_ids
