// exclusions: for one decision, why each menu exercise that is not a candidate
// was left out. Run in the same transaction as the plan query, with the same
// learner, goal, budget and cutoff, and pass the exercises plan returned as
// $candidates. record-decision stores the result, so a later explanation does
// not depend on the course links as they are then.
//
// Parameters
//   $learner, $goal, $minutes, $cutoff  as for plan.cypher
//   $candidates                         exercise ids that plan returned
//
// Returns one row:
//   exclusions  one entry per menu exercise that reaches the goal's skills (or
//               that the learner has answered) and is not a candidate, with the
//               first reason that applies, in this order:
//     already_attempted       answered within the cutoff (used: those attempts)
//     not_in_goal             (only for an answered exercise outside the goal)
//     over_budget             takes longer than $minutes
//     components_not_ready    reaches the goal only through DRAWS_ON, and not every
//                             skill it draws on has a correct latest attempt
//                             (used: the latest attempt per component skill, none
//                             for an untried skill; not_ready: the skills not ready)
//     beyond_candidate_limit  eligible, but cut by plan's $limit
//   off_goal    sorted ids of the other menu exercises: they neither TARGETS nor
//               DRAWS_ON a skill the goal REQUIRES and were not answered
//
// "Latest" is the same rule as plan.cypher: highest seq, then id, within the
// cutoff, chosen by reduce over every such attempt. The learner's answers, the
// goal's exercises and the exercises that TARGETS a goal skill are each read
// once, anchored on the learner or the goal, and every exercise is checked
// against those lists.
MATCH (l:Learner {id: $learner})-[:PURSUES]->(g:Goal {id: $goal})
WITH l, g,
     COLLECT { MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(i:ExerciseVersion) WHERE a.seq <= $cutoff
               RETURN {attempt: a.id, seq: a.seq, item: i.id} ORDER BY a.seq, a.id } AS answers,
     COLLECT { MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(:ExerciseVersion)-[:TARGETS]->(s:Skill)
               WHERE a.seq <= $cutoff
               WITH s, collect({attempt: a.id, seq: a.seq, correct: a.correct}) AS tried
               RETURN {skill: s.id, latest: reduce(best = null, t IN tried |
                 CASE WHEN best IS NULL OR t.seq > best.seq OR (t.seq = best.seq AND t.attempt > best.attempt) THEN t
                      ELSE best END)} } AS latest,
     COLLECT { MATCH (g)-[:REQUIRES]->(:Skill)<-[:TARGETS|DRAWS_ON]-(x:ExerciseVersion)
               WHERE x.ord IS NOT NULL RETURN DISTINCT x } AS goal_x,
     COLLECT { MATCH (g)-[:REQUIRES]->(:Skill)<-[:TARGETS]-(x:ExerciseVersion)
               WHERE x.ord IS NOT NULL RETURN DISTINCT x.id } AS targets_goal_ids,
     COLLECT { MATCH (l)-[:MADE]->(a:Attempt)-[:ANSWERED]->(x:ExerciseVersion)
               WHERE a.seq <= $cutoff AND x.ord IS NOT NULL RETURN DISTINCT x } AS done_x
WITH g, answers, latest, goal_x, done_x, targets_goal_ids, [x IN goal_x | x.id] AS in_goal, [a IN answers | a.item] AS done
RETURN
  COLLECT {
    UNWIND goal_x + [d IN done_x WHERE NOT d.id IN in_goal] AS x
    WITH x WHERE NOT x.id IN $candidates
    WITH x, [a IN answers WHERE a.item = x.id | a.attempt] AS attempted,
         x.id IN in_goal AS serves_goal,
         x.id IN targets_goal_ids AS targets_goal
    WITH x, attempted,
         CASE WHEN size(attempted) > 0 THEN 'already_attempted'
              WHEN NOT serves_goal THEN 'not_in_goal'
              WHEN x.minutes > $minutes THEN 'over_budget'
              ELSE null END AS early,
         targets_goal
    // Component readiness matters only for an exercise that is otherwise
    // eligible and reaches the goal through DRAWS_ON alone (plan's integration branch).
    WITH x, attempted, early,
         CASE WHEN early IS NULL AND NOT targets_goal
              THEN [s IN COLLECT { MATCH (x)-[:DRAWS_ON]->(s:Skill) RETURN s.id } |
                    {skill: s, latest: head([k IN latest WHERE k.skill = s | k.latest])}]
              ELSE [] END AS components
    WITH x, attempted, components,
         coalesce(early,
                  CASE WHEN size(components) > 0 AND any(c IN components WHERE c.latest IS NULL OR c.latest.correct <> true)
                       THEN 'components_not_ready' ELSE 'beyond_candidate_limit' END) AS reason
    RETURN {exercise: x.id, minutes: x.minutes, reason: reason,
            used: CASE reason
                    WHEN 'already_attempted' THEN [a IN attempted | {attempt: a, skill: null}]
                    WHEN 'components_not_ready' THEN [c IN components WHERE c.latest IS NOT NULL | {attempt: c.latest.attempt, skill: c.skill}]
                    ELSE [] END,
            not_ready: CASE reason
                         WHEN 'components_not_ready' THEN [c IN components WHERE c.latest IS NULL OR c.latest.correct <> true | c.skill]
                         ELSE [] END}
    ORDER BY x.ord, x.id
  } AS exclusions,
  COLLECT {
    MATCH (x:ExerciseVersion) WHERE x.ord IS NOT NULL AND NOT x.id IN in_goal AND NOT x.id IN done
    RETURN x.id ORDER BY x.id
  } AS off_goal
