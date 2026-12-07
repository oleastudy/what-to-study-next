// latest-seq: the learner's most recent event sequence number (0 with no history),
// and existing decision ids with this learner's prefix (to pick the next free one).
MATCH (l:Learner {id: $learner})
OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)
RETURN coalesce(max(a.seq), 0) AS seq,
       COLLECT { MATCH (r:Recommendation) WHERE r.id STARTS WITH $prefix RETURN split(r.id, '/')[0] AS id
                 UNION MATCH (c:Candidate) WHERE c.id STARTS WITH $prefix RETURN split(c.id, '/')[0] AS id
                 UNION MATCH (n:Need) WHERE n.id STARTS WITH $prefix RETURN split(n.id, '/')[0] AS id } AS decision_ids
