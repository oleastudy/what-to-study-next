// record-decision: persist one decision and every candidate row that produced
// it. Run inside the same transaction as the plan query whose rows it stores.
// Statements are separated by a line holding only ";".
MATCH (l:Learner {id: $learner})-[:PURSUES]->(g:Goal {id: $goal})
CREATE (r:Recommendation {id: $id, rule_version: g.rule_version, minutes: $minutes,
                          cutoff: $cutoff, at: $at, candidates: size($rows)}),
       (r)-[:FOR_LEARNER]->(l),
       (r)-[:FOR_GOAL]->(g)
;
MATCH (r:Recommendation {id: $id})
UNWIND $rows AS row
MATCH (x:ExerciseVersion {id: row.exercise})
CREATE (r)-[:HAS_CANDIDATE]->(:Candidate {id: $id + '/' + toString(row.rank), rank: row.rank,
                                         tier: row.tier, reason: row.reason,
                                         ord: row.ord, minutes: row.minutes,
                                         displayed: row.rank <= 2})-[:OF]->(x)
;
MATCH (r:Recommendation {id: $id})
UNWIND $rows AS row
UNWIND row.evidence AS e
MATCH (r)-[:HAS_CANDIDATE]->(c:Candidate {rank: row.rank}), (s:Skill {id: e.skill})
CREATE (c)-[:ABOUT]->(s)
;
MATCH (r:Recommendation {id: $id})
UNWIND $rows AS row
UNWIND [e IN row.evidence WHERE e.attempt IS NOT NULL] AS e
MATCH (r)-[:HAS_CANDIDATE]->(c:Candidate {rank: row.rank}), (a:Attempt {id: e.attempt})
CREATE (c)-[:USED {skill: e.skill}]->(a)
;
MATCH (r:Recommendation {id: $id})-[:HAS_CANDIDATE]->(c:Candidate)-[:OF]->(x:ExerciseVersion)-[:SUPPORTED_BY]->(p:Passage)
CREATE (c)-[:CITES]->(p)
;
MATCH (r:Recommendation {id: $id})-[:HAS_CANDIDATE]->(c:Candidate {rank: 1})-[:OF]->(x)
CREATE (r)-[:CHOSE]->(x)
;
MATCH (r:Recommendation {id: $id})-[:HAS_CANDIDATE]->(c:Candidate {rank: 2})-[:OF]->(x)
CREATE (r)-[:CONSIDERED]->(x)
;
MATCH (r:Recommendation {id: $id})-[:HAS_CANDIDATE]->(c:Candidate {displayed: true})-[:USED]->(a:Attempt)
WITH DISTINCT r, a
CREATE (r)-[:USED]->(a)
;
MATCH (r:Recommendation {id: $id})-[:HAS_CANDIDATE]->(c:Candidate {displayed: true})-[:CITES]->(p:Passage)
WITH DISTINCT r, p
CREATE (r)-[:CITES]->(p)
;
MATCH (r:Recommendation {id: $id})
UNWIND $needs AS n
MATCH (s:Skill {id: n.skill}), (a:Attempt {id: n.attempt})
CREATE (r)-[:HAS_NEED]->(need:Need {id: $id + '/need/' + n.skill, fresh: n.fresh, revisit: n.revisit,
                                     over_budget: n.over_budget}),
       (need)-[:ABOUT]->(s),
       (need)-[:USED]->(a)
