# Reading the store with the Relate CLI

Recorded 2026-12-06. The standalone CLI, release v1.5.0 (the same release as the `@relate/relate` 1.5.0 Node binding), was run on linux-arm64. It read `fixtures/census.rl` read-only with the query in `queries/judge/attempts.cypher`, and the fixture's sha256 was the same before and after.

```text
$ relate --version
Relate v1.5.0
License: Apache 2.0 (binary)

$ relate --read-only --database fixtures/census.rl "$(cat queries/judge/attempts.cypher)"
rows[6]{learner,seq,event,exercise,chose,correct,skill}:
  Learner A,1,evt.a.1,item.read-income.v1,a,true,skill.read-estimate
  Learner A,2,evt.a.2,item.income-claim.v1,a,false,skill.withhold-claim
  Learner A,3,evt.a.3,item.age-claim.v1,a,true,skill.defend-comparison
  Learner B,1,evt.b.1,item.read-income.v1,a,true,skill.read-estimate
  Learner B,2,evt.b.2,item.income-claim.v1,b,true,skill.withhold-claim
  Learner B,3,evt.b.3,item.age-claim.v1,b,false,skill.defend-comparison
```

Exit status 0. The CLI's `--json` output gives the same 6 rows, field for field, as `./demo query --store fixtures/census.rl --json queries/judge/attempts.cypher` through the Node binding.

## Install channel and platform

- Binary: `relate-linux-arm64` from the v1.5.0 GitHub release of `relatedb/relate`, sha256 `37a104fa1a8e0b2fe5cb92c6e9e3a44631c44afe2edf94f1765888d53493e9d9`. This matches both the release's `SHA256SUMS` and GitHub's asset digest.
- The Linux build needs glibc 2.39 or newer. Ubuntu 24.04 and Debian 13 meet that, and so does any newer distribution.
- This run used a Debian 12 host (glibc 2.36). The system was not upgraded. Instead, the Debian 13 `libc6` package (2.41) was unpacked into a separate directory without installing it. Its checksum was checked against Debian's signed `InRelease`. The CLI was started through that directory's loader:

  ```sh
  L=/path/to/unpacked/usr/lib/aarch64-linux-gnu
  "$L/ld-linux-aarch64.so.1" --library-path "$L:/lib/aarch64-linux-gnu" ./relate-linux-arm64 --version
  ```

- The CLI's anonymous usage metrics were switched off first (`relate telemetry off`).
- `--read-only` was used throughout. Opening a store with a different engine version without it may migrate the store in place.
