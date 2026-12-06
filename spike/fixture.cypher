// Gate 1 fixture: three skills, three earlier items, five menu exercises and
// three learners. Learners A and B both scored 2/3 on the same items.
// Earlier items (i1-i3) are history only: they have no ord, so they are never
// menu candidates.
CREATE
  (g:Goal  {id: 'g.briefing', title: 'Brief a colleague on ACS estimates in 15 minutes'}),
  (read:Skill     {id: 's.read',     title: 'Read an estimate with its margin of error'}),
  (withhold:Skill {id: 's.withhold', title: 'Withhold a claim when uncertainty is too large'}),
  (defend:Skill   {id: 's.defend',   title: 'Recognise a comparison that can be defended'}),
  (g)-[:REQUIRES]->(read), (g)-[:REQUIRES]->(withhold), (g)-[:REQUIRES]->(defend),

  (i1:ExerciseVersion {id: 'i1', minutes: 5}), (i1)-[:TARGETS]->(read),
  (i2:ExerciseVersion {id: 'i2', minutes: 5}), (i2)-[:TARGETS]->(withhold),
  (i3:ExerciseVersion {id: 'i3', minutes: 5}), (i3)-[:TARGETS]->(defend),

  (xlong:ExerciseVersion     {id: 'x.long',     ord: 1, minutes: 25}), (xlong)-[:TARGETS]->(withhold),
  (xwithhold:ExerciseVersion {id: 'x.withhold', ord: 2, minutes: 10}), (xwithhold)-[:TARGETS]->(withhold),
  (xdefend:ExerciseVersion   {id: 'x.defend',   ord: 3, minutes: 10}), (xdefend)-[:TARGETS]->(defend),
  (xread:ExerciseVersion     {id: 'x.read',     ord: 4, minutes: 8}),  (xread)-[:TARGETS]->(read),
  (xboth:ExerciseVersion     {id: 'x.both',     ord: 5, minutes: 15}),
  (xboth)-[:DRAWS_ON]->(withhold), (xboth)-[:DRAWS_ON]->(defend),

  // Decoy: a skill outside the goal, with an exercise that would sort first.
  (other:Skill {id: 's.other', title: 'Not part of this goal'}),
  (xother:ExerciseVersion {id: 'x.other', ord: 0, minutes: 5}), (xother)-[:TARGETS]->(other),

  (A:Learner {id: 'learner.a', name: 'A'}), (A)-[:PURSUES]->(g),
  (B:Learner {id: 'learner.b', name: 'B'}), (B)-[:PURSUES]->(g),
  (C:Learner {id: 'learner.c', name: 'C'}), (C)-[:PURSUES]->(g),

  (A)-[:MADE]->(:Attempt {id: 'a1', seq: 1, correct: true})-[:ANSWERED]->(i1),
  (A)-[:MADE]->(:Attempt {id: 'a2', seq: 2, correct: false})-[:ANSWERED]->(i2),
  (A)-[:MADE]->(:Attempt {id: 'a3', seq: 3, correct: true})-[:ANSWERED]->(i3),

  (B)-[:MADE]->(:Attempt {id: 'b1', seq: 1, correct: true})-[:ANSWERED]->(i1),
  (B)-[:MADE]->(:Attempt {id: 'b2', seq: 2, correct: true})-[:ANSWERED]->(i2),
  (B)-[:MADE]->(:Attempt {id: 'b3', seq: 3, correct: false})-[:ANSWERED]->(i3)
