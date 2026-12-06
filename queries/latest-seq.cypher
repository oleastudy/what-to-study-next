// latest-seq: the learner's most recent event sequence number (0 with no history).
MATCH (l:Learner {id: $learner})
OPTIONAL MATCH (l)-[:MADE]->(a:Attempt)
RETURN coalesce(max(a.seq), 0) AS seq,
       COUNT { (:Recommendation)-[:FOR_LEARNER]->(l) } AS decisions
