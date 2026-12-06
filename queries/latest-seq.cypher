// latest-seq: the learner's most recent event sequence number (0 with no history),
// and existing decision ids with this learner's prefix (to pick the next free one).
MATCH (l:Learner {id: $learner})
OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)
RETURN coalesce(max(a.seq), 0) AS seq,
       COLLECT { MATCH (n) WHERE (n:Recommendation OR n:Candidate OR n:Need) AND n.id STARTS WITH $prefix
                 RETURN DISTINCT split(n.id, '/')[0] } AS decision_ids
