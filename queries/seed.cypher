// seed: build the Census example graph from fixtures/seed/census.json and
// sources/manifest.json. Statements are separated by a line holding only ";".
// Attempt results are read from the selected option's key in the graph.

CREATE (:Goal {id: $goal.id, title: $goal.title, rule_version: $rule_version})
;
UNWIND $skills AS s
MATCH (g:Goal {id: $goal.id})
CREATE (g)-[:REQUIRES]->(:Skill {id: s.id, title: s.title})
;
UNWIND $lessons AS l
CREATE (:Lesson {id: l.id, title: l.title, publisher: l.publisher, date: l.date, url: l.landing_url})
;
UNWIND $passages AS p
MATCH (l:Lesson {id: p.lesson})
CREATE (:Passage {id: p.id, document: p.document, doc_type: p.doc_type, url: p.url,
                  pdf_page: p.pdf_page, slide: p.slide, locator: p.locator,
                  quote: p.quote, supports: p.supports})-[:BELONGS_TO]->(l)
;
UNWIND $exercises AS x
CREATE (:ExerciseVersion {id: x.id, role: x.role, ord: x.ord, minutes: x.minutes,
                          case: x.case, scope: x.scope, task: x.task, prompt: x.prompt})
;
UNWIND $exercises AS x
UNWIND x.targets AS sid
MATCH (e:ExerciseVersion {id: x.id}), (s:Skill {id: sid})
CREATE (e)-[:TARGETS]->(s)
;
UNWIND $exercises AS x
UNWIND x.draws_on AS sid
MATCH (e:ExerciseVersion {id: x.id}), (s:Skill {id: sid})
CREATE (e)-[:DRAWS_ON]->(s)
;
UNWIND $exercises AS x
UNWIND x.cites AS pid
MATCH (e:ExerciseVersion {id: x.id}), (p:Passage {id: pid})
CREATE (e)-[:SUPPORTED_BY]->(p)
;
UNWIND $options AS o
MATCH (e:ExerciseVersion {id: o.exercise})
CREATE (e)-[:OFFERS]->(:Option {id: o.id, key: o.key, text: o.text,
                                correct: o.correct, rationale: o.rationale})
;
UNWIND $options AS o
UNWIND range(0, size(o.cites) - 1) AS i
MATCH (opt:Option {id: o.id}), (p:Passage {id: o.cites[i]})
CREATE (opt)-[:CITES {ord: i}]->(p)
;
UNWIND $learners AS l
MATCH (g:Goal {id: l.goal})
CREATE (:Learner {id: l.id, name: l.name})-[:PURSUES]->(g)
;
UNWIND $attempts AS a
MATCH (l:Learner {id: a.learner}),
      (e:ExerciseVersion {id: a.exercise})-[:OFFERS]->(o:Option {key: a.option})
CREATE (l)-[:MADE]->(t:Attempt {id: a.event, seq: a.seq, correct: o.correct, source: 'seed'}),
       (t)-[:ANSWERED]->(e),
       (t)-[:SELECTED]->(o)
;
UNWIND $facts AS f
CREATE (fa:Fact {id: f.id, measure: f.measure, geography: f.geography,
                 hypothetical: f.hypothetical, estimate: f.estimate, moe: f.moe, unit: f.unit})
WITH fa, f
UNWIND f.passages AS pid
MATCH (p:Passage {id: pid})
CREATE (fa)-[:STATED_IN]->(p)
;
UNWIND $conclusions AS c
CREATE (cn:Conclusion {id: c.id, significant: c.significant, bureau_finding: c.bureau_finding,
                       briefing: c.briefing, briefing_is_authored: c.briefing_is_authored})
WITH cn, c
UNWIND c.passages AS pid
MATCH (p:Passage {id: pid})
CREATE (cn)-[:STATED_IN]->(p)
