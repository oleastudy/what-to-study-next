// why: read a stored decision back from the graph. Nothing is re-ranked; the
// candidate rows, their decisive attempts and cited passages, and the reason
// each other menu exercise was excluded, are the ones recorded when the
// decision was made.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:FOR_GOAL]->(g:Goal)
RETURN r.id AS decision, l.id AS learner, l.name AS name, g.id AS goal, g.title AS goal_title,
       r.rule_version AS rule_version, r.minutes AS minutes, r.cutoff AS cutoff, r.at AS at,
       r.excluded AS excluded, r.off_goal AS off_goal,
       COLLECT {
         MATCH (r)-[:HAS_CANDIDATE]->(c:Candidate)-[:OF]->(x:ExerciseVersion)
         RETURN {
           rank: c.rank, tier: c.tier, reason: c.reason, displayed: c.displayed,
           exercise: x.id, task: x.task, minutes: c.minutes, ord: c.ord, case: x.case, scope: x.scope,
           skills: COLLECT { MATCH (c)-[:ABOUT]->(s:Skill) RETURN {id: s.id, title: s.title} },
           evidence: COLLECT {
             MATCH (c)-[u:USED]->(a:Attempt)-[:ANSWERED]->(item:ExerciseVersion),
                   (a)-[:SELECTED]->(o:Option)
             RETURN {attempt: a.id, seq: a.seq, correct: a.correct, item: item.id,
                     prompt: item.prompt, option: o.key, option_text: o.text,
                     rationale: o.rationale,
                     skill: u.skill,
                     option_cites: COLLECT {
                       MATCH (o)-[k:CITES]->(p:Passage)-[:BELONGS_TO]->(les:Lesson)
                       RETURN {passage: p.id, lesson: les.title, doc_type: p.doc_type, pdf_page: p.pdf_page,
                               locator: p.locator, quote: p.quote, supports: p.supports}
                       ORDER BY k.ord }}
             ORDER BY a.seq
           },
           cites: COLLECT {
             MATCH (c)-[:CITES]->(p:Passage)-[:BELONGS_TO]->(les:Lesson)
             RETURN {passage: p.id, lesson: les.title, doc_type: p.doc_type, pdf_page: p.pdf_page,
                     locator: p.locator, quote: p.quote, supports: p.supports}
           }
         }
       } AS candidates,
       COLLECT {
         MATCH (r)-[:HAS_NEED]->(n:Need)-[:ABOUT]->(s:Skill), (n)-[:USED]->(a:Attempt)
         RETURN {skill: s.id, title: s.title, attempt: a.id, seq: a.seq, fresh: n.fresh, revisit: n.revisit,
                 over_budget: n.over_budget}
       } AS needs,
       // menu exercises in the goal that were not candidates, with the stored reason
       // and attempts; menu exercises outside the goal are listed in off_goal
       COLLECT {
         MATCH (r)-[:EXCLUDED]->(e:Exclusion)-[:OF]->(x:ExerciseVersion)
         RETURN {exercise: x.id, reason: e.reason, minutes: e.minutes, budget: e.budget,
                 used: COLLECT { MATCH (e)-[u:USED]->(a:Attempt)
                                 RETURN {attempt: a.id, seq: a.seq, correct: a.correct, skill: u.skill}
                                 ORDER BY a.seq, a.id },
                 not_ready: COLLECT { MATCH (e)-[:ABOUT]->(s:Skill) RETURN s.id ORDER BY s.id }}
         ORDER BY x.ord, x.id
       } AS exclusions
