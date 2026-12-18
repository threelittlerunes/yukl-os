# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- `yukl run <task_id> --unattended` keeps driving one task until it is terminal,
  needs a human, escalates or breaches a run limit, waiting for a running stage
  instead of stopping at the 64-step cap; an attended run keeps the step-capped
  loop it has always had. The two run limits in `yukl.policy.json` are now
  enforced: an elapsed `maxWallMinutesPerRun` stops the run before the next
  step, an exhausted `maxAgentStartsPerRun` refuses the agent start that would
  exceed it (so a run at its limit still waits for the agent it dispatched),
  and either breach appends an `enforcement` event carrying `R-RUN-LIMIT` and
  the breached limit to the task's log before the run exits 1 (v3-unattended).
- `yukl schedule <task_id>... [--base <ref>]` drives several tasks unattended:
  each runs `yukl run --unattended` in its own Git worktree under
  `.orchestration/worktrees/<task_id>`, tasks whose intents' `allowed_paths`
  cannot overlap share a wave and run in parallel, overlapping tasks are
  serialised into later waves, and a task whose intent cannot be read is
  treated as an unknown scope that overlaps everything (v3-unattended).
- `yukl lock <hold|status|release> <name> [--task <id>] [-- <command>]` and the
  advisory lock broker behind it (`scripts/lifecycle/locks.js`): a lock is one
  file at `.orchestration/locks/<name>.lock`, created exclusively so the create
  is the mutual exclusion, recording `{ name, pid, host, task, at }`; `hold`
  releases it however the command ends, and a lock whose recorded process is
  gone is reclaimed by the next acquirer while an unparseable lock is refused
  rather than reclaimed (v3-unattended).
- `yukl vcs-sync [--cwd <dir>] [--bookmark <name>] [--json]` publishes a
  colocated Jujutsu working copy (`@`) as the Git branch `yukl-wc`, so
  `orca orchestration worker-start --base-branch yukl-wc` hands a worker the
  state the human has on disk instead of the branch tip: work that exists only
  in `@` is invisible to a worker branched from a Git ref. `yukl run` runs the
  same sync before every agent start it makes, and the worker branches from the
  published working-copy ref even when `--base` is given, which governs the
  config, policy, enforcement and merge target the run reads instead. The sync
  moves a bookmark and exports it and never edits `@` or its description, and
  it fails closed - exit 1, the dispatch refused - on a `.jj` at or above the
  working directory that jj cannot read, a conflicting, unreadable or
  remote-tracking bookmark, a custom bookmark that does not already point at
  `@`, or a Git ref that does not resolve to the exported commit; a plain Git
  repository exits 0 and publishes nothing (v3-w2-vcs-sync).
- Records standard adopted: `docs/adr/README.md` indexes decision records and the architecture document links to it (ha-32-records-adoption).

### Changed
- Removed `orca.yaml`; the build now checks runtime agent names from `yukl.config.json` (ha-23-retire-orca-yaml)
- `.gitignore` ignores `.internal/`, so local notes are never committed
  (cloud-yukl-verify-and-safe-fixes).
- `yukl.policy.json` keeps `merge-implementation-pr` for a human and allows
  two attempts per stage (`limits.maxAttemptsPerStage: 2`)
  (cloud-yukl-verify-and-safe-fixes).
- The engine records every start before it makes it, and never repeats a start
  whose outcome is unknown: a `stage_starting` event is appended before
  `runtime.start`, and a later step that finds it unclosed - no `stage_started`,
  `stage_failed`, `stage_done` or matching `human_decision` after it - blocks
  with `R-NEEDS-HUMAN` and starts nothing, until a human names the stage with
  `yukl decide override --to <stage>`. A `start` that throws is recorded as a
  `stage_failed` carrying `observation.startError`, diagnosed like any other
  failure with its `decision` appended, and then rethrown, so the refusal is in
  the log and `yukl run` still exits 1 with the runtime's error message. One
  throw is the exception: a value carrying `startOutcomeUnknown` - the Orca
  adapter's failed start whose residual worker could not be proven stopped - is
  recorded as a `stage_start_unknown` carrying `observation.startError`, with no
  diagnosis and no `decision`, and rethrown; nothing closes the
  `stage_starting`, so the next step blocks with `R-NEEDS-HUMAN` exactly as for
  a crash and never retries beside a worker that may still be live. The run's
  agent-start limit still counts `stage_started` events only, so an
  unknown or refused start consumes nothing (ha-08). The exception and the new
  event are guarded by `a start whose residual worker could not be stopped
  blocks the next step instead of retrying` and `a human_decision whose
  data.stage names the stage clears the unknown start`.
- The Orca adapter stops the worker a failed `worker-start` names. A failed or
  `outcome_unknown` call exits 1 and may already have created the worker,
  naming it as `result.dispatchId` or among the `residualResources` it reports:
  `start` now calls `worker-stop` for that id before throwing, and the error
  names the id and the `residualResources`; a reply that names no worker stops
  nothing. That stop is checked and not assumed: only a `worker-stop` that exits
  0 with a reply that parses as a JSON object which does not say `ok: false` is
  reported as "stopped residual worker <id>", while a spawn error, a non-zero
  exit, `ok: false` or an unparseable reply throws an error that says the
  residual worker "may still be running", names the `residualResources` and the
  start detail, and sets `startOutcomeUnknown = true` - which the engine turns
  into the `stage_start_unknown` block above instead of a retry, so a failed
  start is never reported as stopped and never retried beside a worker that may
  still be live. A start with no spec, no configured agent or no derivable
  worker name is refused before any Orca command runs, so an empty `--spec`,
  `--name` or `--agent` value is never passed; the checked stop is guarded by
  `a failed worker-stop leaves the start outcome unknown and never claims the
  worker stopped` and, over the real composition root, `a failed worker-stop
  over the real adapter blocks the next run instead of starting a second
  worker` (ha-08).
- The Orca runtime adapter now speaks the shapes the lifecycle engine
  enforces, so `yukl run` can drive an Orca worker end to end: `start` returns
  the Orca dispatch id as a non-empty string handle (the engine records it in
  `stage_started.data.handle` and hands it back on every poll), `status`,
  `result` and `stop` accept that string and treat any other value as a foreign
  handle (unverifiable status, null result, no Orca call), and `result` returns
  `{ exitCode: 0 }` for a `succeeded` projection and `{ exitCode: 1 }` for
  `failed` instead of the outcome word, since the engine reads
  `result.exitCode`. The shipped `{ dispatchId }` handle was refused by the
  engine's `handleId` ("runtime.start must return a non-empty string handle
  id") after Orca had already started one worker, and the outcome word was read
  as an exit code of null; both are regression-guarded by
  `tests/engine-orca.test.js`, which drives `yukl run --once` through the real
  adapter and the fake Orca from a start to an advanced stage, and whose second
  test - `an exited worker with no settled outcome is refused, not advanced` -
  drives an exited worker whose outcome is neither `succeeded` nor `failed` and
  asserts the engine refuses that poll instead of advancing it (ha-06).
- The Orca adapter omits `--base-branch` from `worker-start` entirely when no
  base is known (`baseBranch` null, undefined or `""`) instead of passing an
  empty string, so it relies on Orca's documented "omit `--base-branch` to use
  the repo default base" rather than on undocumented behaviour. Experiment E6
  (Orca 1.4.210, 2026-09-25): `orca orchestration worker-start --base-branch ""`
  is accepted and also falls back to the repository's default base - the
  worktree was created from `refs/remotes/origin/main` - but that empty-string
  path is untested by Orca's help, so the adapter omits the pair
  (`docs/YUKL_ARCHITECTURE.md` section 4.17) (ha-06).
- Every drafting runtime routes to `omp`: `orca.yaml` `agents.drafter.agent`, the
  `expert-power-drafter` stage in `flow.config.json` and
  `yukl.config.json` `lifecycle.runtimes.implement.agent` (audit and review stay
  on `antigravity`); `omp` joins `ALLOWED_AGENTS`, which keeps `opencode` so
  other users of the harness can still choose it, and the test fixtures and
  documentation examples follow the new routing (routing-omp).
- Removed `maxTokensPerRun` everywhere (policy, validator, `run.js`, tests,
  docs): no adapter can measure tokens, so it must not exist as a setting and
  the policy schema now refuses any `budgets` key that is not a run limit. The
  committed `yukl.policy.json` ships the two run limits switched on:
  `maxWallMinutesPerRun: 120` and `maxAgentStartsPerRun: 12`. A `null` limit is
  still unset, and `--unattended` is still refused before any adapter starts
  while either limit is unset (v3-unattended).
- The unattended refusal message names run limits, not budgets, and
  `docs/YUKL_ARCHITECTURE.md` sections 4.2, 4.5 and 4.7 describe the enforced
  limits while new sections 4.14 and 4.15 document the scheduler and the lock
  broker (v3-unattended).
- `yukl init`: installs the harness into a target repository on a feature
  branch without overwriting anything it already has. It refuses (exit 1, no
  writes) outside a Git repo, on the default branch, on a detached HEAD, on a
  dirty working tree, and when no proof command is detectable and none is
  supplied with `--command <key>=<cmd>` (an empty allowlist would fail the
  config schema); in a colocated Jujutsu repo, where git HEAD is always
  detached, it refuses only while the working-copy commit is still the default
  branch's tip. It writes `yukl.config.json` (detected commands from
  `package.json` scripts and a line-based `pyproject.toml` scan for `ruff
  check` and `pytest`; undetected commands are `null`, never guessed), appends
  a `<!-- yukl:begin -->`/`<!-- yukl:end -->` section to existing `CLAUDE.md`,
  `AGENTS.md` and `GEMINI.md` files (missing files are skipped with a warning),
  creates `.orchestration/contracts/.gitkeep` and
  `.orchestration/intents/.gitkeep`, and installs a CI workflow at
  `.github/workflows/yukl.yml` that runs the repo's detected checks and gates
  the PR on `yukl verify --base origin/<base_ref>` (task H).
- `yukl init` detects subdirectory projects: `--project-dir <rel>` names
  them, and when the root has neither `package.json` nor `pyproject.toml`,
  directories one level below the root holding one of those files are
  auto-detected with a warning. Commands for a subdirectory project carry a
  `cd <dir> && ` prefix (e.g. `cd app && python -m ruff check`) because
  verify executes allowlisted commands from the repo root; the generated CI
  runs each check in its own subshell, so one command's `cd` cannot leak
  into the next line and break it (task H). The workflow is Linux-only, and
  the `cd`/`&&` form is equally valid in sh, cmd and PowerShell.
- The generated CI runs a **commit-pinned** yukl (`npm exec --package=github:threelittlerunes/yukl-os#<sha>`)
  taken from `--yukl-pin` or detected from the harness checkout, never a
  floating ref. Before writing, init verifies the pin is pushed to the
  yukl-os remote (local remote-tracking branches, then `git ls-remote`,
  failing closed offline; `YUKL_PIN_CHECK=off` opts out) and refuses with
  "pin `<sha>` is not pushed; push it or pass `--yukl-pin <pushed sha>`".
  On the bootstrap PR (no `yukl.config.json` at the base ref) the verify step
  prints "bootstrap: harness not installed at base; this PR is gated by human
  review" and exits 0, so the first PR is gated by human review alone and
  verify runs from the next PR on (task H).
- The generated verify step fails closed on a silent yukl: it captures the
  pinned yukl's output and exit status (`set +e`) and, when no line starts
  with `PASS` or `FAIL`, exits 1 with "yukl produced no output; the pinned
  version `<sha>` cannot run via the npm bin shim, so pin a release that
  includes task h". A yukl-os commit from before the task h bin-shim fix
  exits 0 with no output through npm's `.bin` shim, so pins must be at or
  after the task h merge; a failing verify still surfaces its output (task H).
- The generated CI installs Python dependencies: `pip install -e "<dir>[dev]"`
  when `pyproject.toml` declares a dev or test extra under
  `[project.optional-dependencies]`, otherwise `pip install <detected tools>`
  with a warning, so ruff and pytest actually exist in CI when the proof
  commands run (task H).
- `scripts/yukl.js` now decides whether it is the entry point by comparing
  the realpaths of `import.meta.url` and `process.argv[1]`, so `main()` runs
  through npm's `.bin` shim on Linux (symlink) and Windows (`.cmd` wrapper)
  alike; proven by a test that installs `npm pack` output into a temp folder
  and runs its `.bin/yukl` (task H).
- Agent-agnostic runtime: `yukl render` and `yukl verify` (`scripts/yukl.js`)
  plus a `verify-contract` CI job for committed Rational Persuasion contracts,
  designed to be the merge gate and blocking merges once it is configured as a
  required status check on the default branch (task B).
- Committed contract evidence: `.orchestration/contracts/*.json` is now
  tracked in version control (tasks A, B and C).
- Phase 5 scoping note in `docs/SDLC_PLAN.md` (task C).
- `AGENTS.md` mirroring `CLAUDE.md` with a byte-identity sync test (task A).
- Repo-wide gate config `yukl.config.json` (commands, folders, the
  proof-command allowlist) and per-task intents at
  `.orchestration/intents/<task_id>.yml` (goal, allowed and forbidden paths,
  assumptions, consultation), validated by `npm run build` (task G).
- `yukl verify` path enforcement: each file a contract covers must match the
  task intent's `allowed_paths` and no `forbidden_paths` (forbidden wins),
  matched by a small in-house glob (literal paths, `*` for one segment, `**`
  for any depth); a contract's `files_touched` must be a subset of the diff
  (task G).
- `yukl verify --base` refuses a contract that already exists at the base
  ref with "contract `<task_id>` is already merged at `<base>`; an intent
  authorises one PR, so use a new task_id", so a PR cannot rewrite a merged
  contract to inherit that task's merged intent (task G).
- `.orchestration/intents/**` is doc-exempt, so a PR that only adds an intent
  file passes `verify --base` without a contract and the intent-first
  workflow ("merge the intent first") can go through the gate; a PR carrying
  contracts must still cover a changed intent file in `files_touched`
  (task G).
- Documentation status: `README.md`, `docs/YUKL_ARCHITECTURE.md`,
  `docs/SDLC_PLAN.md`, `CLAUDE.md` and `AGENTS.md` opt in to the doc-status
  validator (the `<!-- yukl:doc-status -->` marker on the first line) and
  annotate every `##`/`###` section as `planned`, `background` or
  `implemented`, the last naming the test that proves it (v2-w4-docs).
- `docs/YUKL_ARCHITECTURE.md` section 4 documents the lifecycle runtime:
  `yukl run`, `yukl status` and `yukl decide`, the stage machine, the autonomy
  policy in `yukl.policy.json`, the earned-autonomy track record, the
  hash-chained per-task event log under `.orchestration/state/` and the run
  head committed as a `Yukl-Run-Head` trailer (v2-w4-docs).
- The architecture document and the README state the three known limits of the
  harness plainly: the shared GitHub identity, the Orca dispatch-guard gap and
  the uncommitted tail that no committed head covers (v2-w4-docs).

### Changed
- French & Raven (1959) describe sources of power and Yukl & Falbe (1990)
  describe influence tactics; the README no longer calls the two a unified
  model (task i).
- Architecture section 3.2 now points coalition tactics at the dual-pipeline
  review mode and consensus gate in sections 3.3 and 3.4, which remain review
  policy rather than a tool-enforced gate (task i).
- The kill, worktree-removal and retry loop is marked as planned behaviour in
  the README, architecture section 2.8, CLAUDE.md and AGENTS.md: `onFailGoto`
  and `maxRetries` are only checked for well-formedness and no code acts on
  them (task i).
- `onFailGoto` retry and process kill reclassified from a French & Raven base
  to structural design / enforcement in both mapping tables (task i).
- `yukl verify --base` now reads both the command allowlist and the task
  intent from the base ref via `git show`, never from the working tree or
  HEAD, so a PR cannot widen its own allowlist or path scope; an intent that
  exists only in the PR fails with "intent for `<task_id>` not found at
  `<base>`; merge the intent first" (task G).
- The root `.yukl-intent.yml` is kept as a legacy fallback for one release,
  used only when `yukl.config.json` is absent; without `--base`, verify reads
  the working tree and is a developer preview rather than a trust boundary,
  and a contract whose intent file is absent gets a warning instead of a
  failure, so repositories with pre-intent contracts keep `npm run verify`
  green (task G).
- `yukl render` and `yukl verify` now resolve the target repository from
  `process.cwd()` or an explicit `--cwd` flag instead of the package directory,
  so the core runs inside any repository; the `render` reads-fallback looks for
  `flow.config.json` next to the given config (task F).
- Repo-only governance checks (community files, rule routing, CLAUDE.md/AGENTS.md
  parity, instruction budgets) moved out of the installable core into
  `scripts/repo-checks.js`, which only this repo's `npm run build` and
  `npm run test` call (task F).
- `{out}`, `{reads}` and `<task_id>` are substituted by `yukl render`; no agent
  runtime is assumed (task B).
- `docs/YUKL_ARCHITECTURE.md` section 3.4 no longer claims an Orca flow engine
  will enforce the consensus gate; the rule is documented as review policy on
  top of the `verify-contract` and `validate` CI merge gate (task D).
- `js-yaml` moved to `dependencies`: the verify runtime parses
  `.yukl-intent.yml` (task B).
- `package.json` marked private at version 2.1.0 (task A).
- Dropped the AF-6 "no Jujutsu" invariant: Jujutsu is supported when colocated
  with Git, and `yukl verify` refuses a Jujutsu-only repo (`.jj` without
  `.git`, file or directory) with a message naming `jj git colocation enable`,
  while the dirty-tree warning reminds colocated users to run `jj new` so the
  change becomes HEAD (task E).

### Fixed
- The `audit` stage passes on its committed verdict, not on the auditor's exit
  code (finding Y2). The engine reads `.orchestration/verdicts/<task_id>.json`
  at the audit anchor's commit, which `yukl run` now resolves at the last commit
  that touched the verdict: `pass` advances, `fail` fails the stage through the
  existing failure path even when the auditor exited 0, and a missing, malformed
  or already judged verdict blocks with the new rule `R-NO-VERDICT`. Each verdict
  read appends one `audit_verdict` event, so the track record can count real
  audits (cloud-y2-audit-verdict).
- The engine asks the human-authority policy before an `integrate` merge: when
  the post-merge edge needs a human it blocks with `R-NEEDS-HUMAN` and never
  calls the VCS. Before, it merged first and only then refused the stage, so a
  `"human"` merge policy still merged (cloud-yukl-verify-and-safe-fixes).
- `npm run build` and `npm run test` pass again with `CLAUDE.md` as the single
  import line `@AGENTS.md`: the V-1 routing check, the AGENTS.md parity check,
  the consistency scan and the instruction budget read `CLAUDE.md` with its
  `@<path>` imports expanded (`readImported` in `scripts/lib/harness.js`), so
  the constitution the agent loads is budgeted again
  (cloud-yukl-verify-and-safe-fixes).
- Path enforcement and the stage anchor now follow the worker's commit. An
  Orca worker commits in its own Git worktree, but `yukl run` anchored a
  finished agent stage at the orchestrator checkout's `HEAD` and ran path
  enforcement against the orchestrator's current branch, so an out-of-scope
  worker change passed silently. A runtime adapter may now implement the
  optional `workspace(handle) -> { path } | null`; the Orca adapter reads the
  worker's worktree from `worker-show` (`result.terminal.worktreePath`, or the
  part after `::` of `result.worker.worktreeId` /
  `result.terminal.worktreeId`). When the stage's runtime implements it,
  `yukl run` reads the stage's handle from the log, resolves
  `git -C <path> rev-parse HEAD`, and anchors the stage at the last commit
  touching the task's contract in that checkout - falling back to that `HEAD`
  when no commit there touches the contract - while path enforcement diffs
  that `HEAD` against `--base`. A workspace or
  `HEAD` that cannot be resolved refuses the stage with `R-NEEDS-HUMAN` and a
  `worker workspace unresolvable: <reason>` violation, and the anchor refuses
  too, so neither ever falls back to the orchestrator's `HEAD`; a runtime
  without `workspace` (the fake adapter) keeps the previous behaviour, which
  `a runtime without workspace is not path-enforced without --base` guards.
  Guarded by `an out-of-scope commit in the worker's worktree is stopped by path
  enforcement`, `an in-scope worker commit advances implement and anchors at
  the worker's HEAD`, `the anchor is the worker's contract commit, not the
  orchestrator's`, `an unresolvable worker workspace blocks instead of
  anchoring the orchestrator HEAD`, `a runtime without workspace stops an
  out-of-scope commit on the task branch`, `a runtime without workspace anchors
  at the task branch's contract commit` and `workspace of a foreign handle is
  null and calls no Orca command` (ha-11).
- `.gitignore` now ignores the lock broker's reclaim guard
  (`.orchestration/locks/*.lock.reclaim`), so a reclaimer that crashed
  mid-reclaim no longer leaves an untracked file in the working tree (v3-docs).
- `yukl render` resolves `reads` ids against `flow.config.json` when the given
  `--config` does not define the stage, so cross-config renders such as
  `review-pass-a --config review.config.json` no longer exit 2 (task D).
- `yukl verify` rejects any `expected_exit_code` other than 0, closing a gate
  bypass where a failing test could be claimed as passing proof (task B2).
- Docs-only pull requests pass `yukl verify --base` without a contract file;
  the contract requirement applies to code changes (task B2).
- Unsafe `npx` invocation guidance replaced with `npm run verify -- --base
  origin/main`; the gate is not a sandbox and the docs now say so (task B2).
- `yukl verify` times out hung proof commands after 600000 ms by default
  (overridable via `--timeout-ms`), so a hanging command can no longer hang the
  gate (task B3).
- `yukl verify --base` now warns on stderr when the working tree carries
  uncommitted or untracked changes, since the preview checks committed state
  only (base...HEAD) (task B3).
- The engine now stops a run as escalated when the diagnosis escalates it:
  `isEscalation` reads the diagnosis's own `intervention: "escalate"` - the
  shape every deterministic escalation rule carries (`R-ATTEMPT-LIMIT`,
  `R-UNCLASSIFIED`, `R-TABLE-EXHAUSTED`) - instead of only the older `kind:`,
  `action:` and `escalate:` spellings. A stage that exhausts its attempts, or
  fails in a way nothing can classify, now hands the task to a human at once
  instead of being retried until a run limit happens to stop the run
  (v3-unattended).
- The lock broker's stale reclaim is atomic against a rival acquirer: reclaim
  now runs under an exclusive `<name>.lock.reclaim` guard and re-reads the lock
  before removing it, so two acquirers that both see a dead owner can no longer
  both remove and both end up holding the lock; a stale guard is reclaimed like
  any stale lock (v3-unattended). Reclaiming that guard is itself not
  serialised, so two acquirers colliding on a crashed reclaimer's guard can in
  principle both take it; the same-owner re-check narrows that window but does
  not close it. The module header of `scripts/lifecycle/locks.js` and section
  4.18 of `docs/YUKL_ARCHITECTURE.md` record the residual limitation
  (v3-unattended).
- The unattended-loop tests fail fast instead of hanging when a run limit stops
  firing: their fake sleep and fake runtime are bounded, so a loop with no exit
  throws after a generous number of polls or agent starts. An immediately
  resolving sleep starves the event loop, which is why the test runner's own
  timeout could never end the hang (v3-unattended).
- `yukl schedule` reads each task's intent from `--base` through `git show`, as
  `yukl run --base` reads its config and policy, so a task branch can no longer
  widen the `allowed_paths` its own scheduling is planned from; without `--base`
  the working tree stays a documented local preview (v3-unattended).
- The generated CI fetches the pinned yukl by GitHub tarball URL
  (`npm exec --package=https://codeload.github.com/threelittlerunes/yukl-os/tar.gz/<sha>`)
  instead of a `github:` package spec, because npm 10.9.9 on the Node 22 runner
  fails `npm exec` on a `github:` spec with "GitFetcher requires an Arborist
  constructor to pack a tarball", so the gate never ran; the pin, the bootstrap
  rule and the no-output guard are unchanged (ha-33-ci-pin-tarball).
- `yukl decide approve` now persists the stage it re-affirms as `data.stage` on
  its `human_decision`, so an approval clears an unknown start (a
  `stage_starting` with no recorded outcome) for that stage exactly as
  `yukl decide override --to <stage>` does, while still moving no stage; the
  architecture document's start-safety section and the README now state that
  approve and override both clear it. `docs/SDLC_PLAN.md` cites the scheduler as
  architecture section 4.14, not 4.13. Guarded by `approve persists the stage it
  re-affirms` (decide) and `an approval naming the stage clears the unknown
  start` (engine) (ha-30-close-issues-009-010).

### Planned
- Scheduled artifact purge implementing the retention policy in
  `.orchestration/artifacts/README.md`.
- GitHub Action implementing the Phase 5 feedback loop (see `docs/SDLC_PLAN.md`).
- Phase 3 trigger layer: cron or overnight triggering and the PR-babysitting
  loops (the unattended loop and `yukl schedule` shipped in v3-unattended).

## [2.1.0] - 2026-09-22

Post-audit hardening: dual-pipeline review, structural cross-validation, and
deterministic-first governance principles.

### Added
- Dual-pipeline A/B review mode (`review.config.json`) with independent passes
  and consensus extraction gate (`b7e6d32`).
- Full structural cross-validation of `orca.yaml` against `flow.config.json`
  and the contract schema (`16609de`).
- Independent QA verdict prompt (`VERDICT_PROMPT.md`) (`19e5f18`).
- Deterministic-first validation principle in `CONTRIBUTING.md` (`67c1a0b`).
- Consensus-gating rule for P0/P1 findings in review docs (`6585c7f`).

### Changed
- Consistency test name narrowed to match its actual scan scope (`fc00b7d`).
- Biome config updated to ignore contract JSON; instruction count corrected in
  reaudit verdict (`7a368d0`).

### Fixed
- Full union remediation of A/B review findings V-1 through V-5 and C-1
  through C-13 (`13eaa52`, `48bea19`).

## [2.0.0] - 2026-09-22

Remediation of the independent architectural audit (`docs/AUDIT_REPORT.md`).

### Added
- Executable runtime: `package.json` with `build`, `test` and `format` scripts,
  Biome as a formatter/linter, and a `node --test` suite validating the harness
  configuration (`AF-1`).
- Instruction-budget enforcement: `scripts/count-instructions.js`, wired into
  `npm test`, fails the build when any rule file exceeds its budget (`AF-4`).
- Path-scoped UI rule `.claude/rules/drafter-ui.md` (`AF-2`, `IC-1`).
- `.orchestration/contracts/`, `.orchestration/locks/` and
  `.orchestration/artifacts/` directories with `.gitkeep`.
- Observability contract: `.orchestration/artifacts/README.md` defining the
  NDJSON log format, trace-ID convention and retention policy (`AF-9`).
- MIT `LICENSE` (`AF-3`).
- GitHub community-health files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, `CHANGELOG.md`, `.gitignore`, issue and pull-request templates,
  and a CI workflow.
- README status badges.

### Changed
- Standardised on **Git worktrees**; all Jujutsu/`jj` references removed
  (`AF-6`, `IC-2`, `IC-7`).
- Standardised the contract filename to
  `.orchestration/contracts/<task_id>.json` everywhere (`AF-7`, `IC-3`).
- Distinguish French & Raven's bases of power from Yukl's influence tactics;
  removed the invented "Ecological Power" term and corrected the Referent Power
  misattribution (`AF-5`).
- `auditor.md` path scope is now read-only: source code is no longer in scope
  (`AF-10`, `IC-4`).
- `orca.yaml` now declares pipeline, agent, worktree and task configuration
  (`AF-11`, `IC-9`).
- Replaced placeholder text in `.yukl-intent.yml` with a real, validated intent
  (`IC-10`).
- Auditor pipeline stage now declares `gate: true`, matching the README's
  Consultation guarantee (`IC-5`).
- Independent plan auditor and contract auditor roles explicitly delineated
  (`IC-8`).

### Fixed
- Phantom file references and missing directories that made contract writes fail.

## [1.0.0] - 2026-08-01

### Added
- Initial Yukl Power Harness: `flow.config.json`, `CLAUDE.md`, path-scoped
  rules, and the `docs/` architecture and SDLC plan.
