// judge/decision-path: the stored path behind each decision's chosen exercise:
// the decision, its rank-1 candidate and exercise, the answer that candidate used,
// the item and skill that answer tested, and the learner who gave it.
// $decisions is a list of decision ids, e.g. ["dec.a.1", "dec.a.2"].
UNWIND $decisions AS id
MATCH (r:Recommendation {id: id})-[:HAS_CANDIDATE]->(c:Candidate {rank: 1})
OPTIONAL MATCH p1 = (r)-[:HAS_CANDIDATE]->(c)-[:OF]->(x:ExerciseVersion)
OPTIONAL MATCH p2 = (r)-[:CHOSE]->(x)
OPTIONAL MATCH p3 = (c)-[:USED]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion)-[:TARGETS]->(s:Skill)
OPTIONAL MATCH p4 = (x)-[:TARGETS|DRAWS_ON]->(s)
OPTIONAL MATCH p5 = (r)-[:FOR_LEARNER]->(l:Learner)-[:MADE]->(a)
RETURN p1, p2, p3, p4, p5
