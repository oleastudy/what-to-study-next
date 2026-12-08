// record-decision: persist one decision, every candidate row that produced it,
// an Exclusion for every other menu exercise in the goal, and the ids of the
// menu exercises outside the goal (off_goal). Run inside the same
// transaction as the plan and exclusions queries whose rows it stores.
// Statements are separated by a line holding only ";".
MATCH (l:Learner {id: $learner})-[:PURSUES]->(g:Goal {id: $goal})
CREATE (r:Recommendation {id: $id, rule_version: g.rule_version, minutes: $minutes,
                          cutoff: $cutoff, at: $at, candidates: size($rows),
                          excluded: size($exclusions), off_goal: $off_goal}),
       (r)-[:FOR_LEARNER]->(l),
       (r)-[:FOR_GOAL]->(g)
// Every other menu exercise in the goal, with the reason from exclusions.cypher
// and the attempts behind it, so a later explanation reads this record and not
// the course links as they are then. Exercises outside the goal are the
// off_goal list above. Written here, with the Recommendation, to save a statement.
WITH r
CALL (r) {
  UNWIND $exclusions AS e
  MATCH (x:ExerciseVersion {id: e.exercise})
  CREATE (r)-[:EXCLUDED]->(n:Exclusion {id: $id + '/x/' + e.exercise, reason: e.reason,
                                        minutes: e.minutes, budget: $minutes})-[:OF]->(x)
  WITH n, e
  CALL (n, e) {
    UNWIND e.used AS u
    MATCH (a:Attempt {id: u.attempt})
    CREATE (n)-[:USED {skill: u.skill}]->(a)
  }
  CALL (n, e) {
    UNWIND e.not_ready AS sid
    MATCH (s:Skill {id: sid})
    CREATE (n)-[:ABOUT]->(s)
  }
}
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

