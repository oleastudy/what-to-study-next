// dump: every node and relationship by logical id, for comparing two stores.
MATCH (n)
RETURN 'node' AS kind, n.id AS id, labels(n) AS labels, properties(n) AS props,
       null AS from, null AS type, null AS to
UNION ALL
MATCH (a)-[r]->(b)
RETURN 'rel' AS kind, null AS id, null AS labels, properties(r) AS props,
       a.id AS from, type(r) AS type, b.id AS to
