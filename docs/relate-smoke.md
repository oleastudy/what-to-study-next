# Relate disk-store smoke test

`npm run smoke` runs four separate Node processes against `work/smoke.rl`:

1. **write**: one autocommit `CREATE` with bound parameters (2 nodes, 1 relationship), one explicit `begin`/`commit`, and one explicit transaction whose second statement fails (`1 / 0`) and is rolled back.
2. **checkpoint**: reopens the store and calls `checkpoint()`.
3. **read**: reopens read-only and checks that exactly the committed nodes, relationship and properties are present, that nothing from the rolled-back group was kept, and that writes are refused.
4. **features**: in memory, records which Cypher features the ranking query can rely on (`work/cypher-features.json`).

## Tested environment

| | |
| --- | --- |
| Node | 22.23.3 (`.nvmrc`, `engines`) |
| `@relate/relate` | 1.5.0, pinned exactly in `package-lock.json` |
| Platform | linux-arm64 (native package `@relate/relate-linux-arm64`) |

```sh
npm ci
npm run smoke   # prints SMOKE PASS and exits 0
```

## Cypher features used later

| Feature | Supported in 1.5.0 |
| --- | --- |
| OPTIONAL MATCH | yes |
| WITH + ORDER BY + LIMIT | yes |
| collect() + head() | yes |
| collect() of maps | yes |
| CASE | yes |
| EXISTS {} subquery | yes |
| COUNT {} subquery | yes |
| COLLECT {} subquery | yes |
| CALL {} subquery | yes |
| list comprehension | yes |
| all() predicate | yes |
| all() over empty list | yes |
| coalesce | yes |
| UNWIND | yes |
| MERGE | yes |
| UNION ALL | yes |
| path return | yes |
| uniqueness constraint | yes |
| node key constraint | yes |
| type constraint | yes |

Uniqueness constraints are enforced: a duplicate `id` is rejected.

`all(x IN [] WHERE ...)` returns `true`, as in standard Cypher. An "all prerequisites satisfied" check therefore has to require at least one piece of evidence explicitly. Otherwise a learner with no history would pass it.

## Notes

- The binding has no `close()`. A store stays open until the process exits, so every reopen in these tests happens in a new process.
- A `.rl` store allows one writer at a time. Opening the same file a second time in the same process, even read-only beside the writer, fails with an unhelpful `internal error`. Run a reopen in a separate process instead.
- On the test machine, the standalone `relate` CLI binary needed a newer glibc (2.39) than the host provides, so it was not used here. Reading the store directly with the CLI is covered by a later task.
