// practise-prompt: the exercise a decision chose, with its options in key order.
// Answer keys are not returned here.
MATCH (r:Recommendation {id: $decision})-[:FOR_LEARNER]->(l:Learner),
      (r)-[:CHOSE]->(x:ExerciseVersion)
RETURN r.id AS decision, r.minutes AS budget, l.id AS learner, l.name AS name, x.id AS exercise, x.task AS task,
       x.minutes AS minutes, x.prompt AS prompt,
       COLLECT { MATCH (x)-[:OFFERS]->(o:Option) RETURN {key: o.key, text: o.text} ORDER BY o.key } AS options
