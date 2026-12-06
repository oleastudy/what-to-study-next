// inspect-sources: every cited passage with its lesson and locator, and how
// many exercises, options and facts rely on it.
MATCH (p:Passage)-[:BELONGS_TO]->(l:Lesson)
RETURN p.id AS passage, l.title AS lesson, p.doc_type AS doc_type, p.pdf_page AS pdf_page,
       p.slide AS slide, p.locator AS locator,
       COUNT { (:ExerciseVersion)-[:SUPPORTED_BY]->(p) } AS exercises,
       COUNT { (:Option)-[:CITES]->(p) } AS options,
       COUNT { (:Fact)-[:STATED_IN]->(p) } AS facts
ORDER BY passage
