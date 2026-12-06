// resolve-learner: accept a learner id ("learner.a"), its suffix ("a"/"A") or its name.
MATCH (l:Learner)-[:PURSUES]->(g:Goal)
WHERE l.id = $ref OR l.name = $ref OR toLower(l.id) = 'learner.' + toLower($ref)
RETURN l.id AS learner, l.name AS name, g.id AS goal, g.rule_version AS rule_version
ORDER BY learner
