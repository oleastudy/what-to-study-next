// why: read a stored decision back from the graph. Nothing is re-ranked; the
// candidate rows, their decisive attempts and cited passages are the ones
// recorded when the decision was made.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:FOR_GOAL]->(g:Goal)
RETURN r.id AS decision, l.id AS learner, l.name AS name, g.id AS goal, g.title AS goal_title,
       r.rule_version AS rule_version, r.minutes AS minutes, r.cutoff AS cutoff, r.at AS at,
       COLLECT {
         MATCH (r)-[:HAS_CANDIDATE]->(c:Candidate)-[:OF]->(x:ExerciseVersion)
         RETURN {
           rank: c.rank, tier: c.tier, reason: c.reason, displayed: c.displayed,
           exercise: x.id, task: x.task, minutes: x.minutes, ord: x.ord, case: x.case,
           skills: COLLECT { MATCH (c)-[:ABOUT]->(s:Skill) RETURN {id: s.id, title: s.title} },
           evidence: COLLECT {
             MATCH (c)-[:USED]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion),
                   (a)-[:SELECTED]->(o:Option)
             RETURN {attempt: a.id, seq: a.seq, correct: a.correct, item: item.id,
                     prompt: item.prompt, option: o.key, option_text: o.text,
                     rationale: o.rationale,
                     skill: COLLECT { MATCH (item)-[:TARGETS]->(s:Skill) RETURN s.id }[0],
                     option_cites: COLLECT { MATCH (o)-[:CITES]->(p:Passage) RETURN p.id }}
           },
           cites: COLLECT {
             MATCH (c)-[:CITES]->(p:Passage)-[:BELONGS_TO]->(les:Lesson)
             RETURN {passage: p.id, lesson: les.title, doc_type: p.doc_type, pdf_page: p.pdf_page,
                     locator: p.locator, quote: p.quote}
           }
         }
       } AS candidates,
       COLLECT {
         MATCH (r)-[:HAS_NEED]->(n:Need)-[:ABOUT]->(s:Skill), (n)-[:USED]->(a:Attempt)
         RETURN {skill: s.id, title: s.title, attempt: a.id, seq: a.seq, fresh: n.fresh, revisit: n.revisit}
       } AS needs
