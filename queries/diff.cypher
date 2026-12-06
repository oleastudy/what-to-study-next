// diff: two stored decisions for the same learner, and the attempts recorded
// between their evidence cutoffs.
// Two MATCH clauses, so a decision can be compared with itself.
MATCH (old:Recommendation {id: $old})-[:FOR_LEARNER]->(l:Learner)
MATCH (new:Recommendation {id: $new})-[:FOR_LEARNER]->(l2:Learner)
RETURN l.id AS learner, l2.id AS learner_new, l.name AS name,
       old.cutoff AS old_cutoff, new.cutoff AS new_cutoff,
       old.minutes AS old_minutes, new.minutes AS new_minutes,
       COLLECT {
         MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x:ExerciseVersion), (a)-[:SELECTED]->(o:Option)
         WHERE (a.seq > old.cutoff AND a.seq <= new.cutoff) OR (a.seq > new.cutoff AND a.seq <= old.cutoff)
         RETURN {attempt: a.id, seq: a.seq, correct: a.correct, exercise: x.id, option: o.key,
                 skills: COLLECT { MATCH (x)-[:TARGETS]->(s:Skill) RETURN s.id },
                 used_by_new: COLLECT { MATCH (new)-[:HAS_CANDIDATE]->(c:Candidate)-[:USED]->(a)
                                        RETURN {rank: c.rank, exercise: COLLECT { MATCH (c)-[:OF]->(e) RETURN e.id }[0]} }}
         ORDER BY a.seq
       } AS new_evidence
