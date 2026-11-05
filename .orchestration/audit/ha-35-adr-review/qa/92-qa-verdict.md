Model: Google / Gemini 4 Neon (Medium)

# QA Verdict: FAIL

ADR 001 (`.audit/10-adr-001.md`) cleanly narrows its stated scope from routing-and-authority to authority only, and its core premise is sound. It fails review because of (1) a false factual claim in Context that also contradicts the next sentence, (2) a Confirmation section whose steps cannot reliably fail when unimplemented or be checked by a machine, and (3) a Runtime contract entry that pulls in the shelved engine's per-stage retry policy and contradicts the ADR's own no-state rule.

## Answers to review questions

### 1. Scope
**Verdict: PASS on keeping Yukl to authority only.**
No line in `.audit/10-adr-001.md` assigns Yukl routing (which agent or model takes which role):
- Header (`.audit/10-adr-001.md:1, 4`): titles the record "Yukl is an authority standard" and notes the 2026-12-17 narrowing.
- Context (`.audit/10-adr-001.md:12`): explicitly states "Routing, meaning which agent or model takes which role, is not Yukl's job: the user's own setup decides it (for the owner, orca-setup's routing file)", matching `.audit/20-orca-setup-decision-excerpt.md:5` and `.audit/91-coordinator-notes.md:11`.
- Considered options (`.audit/10-adr-001.md:25-28`): keeps Option 1 to roles, authority, and proof; explicitly rejects Option 4 (the earlier routing-and-authority draft).
- Decision outcome (`.audit/10-adr-001.md:34-35`): marks routing out of scope and states `lifecycle.runtimes` in `yukl.config.json` does not route live work.
- Confirmation (`.audit/10-adr-001.md:53-55`) and Runtime contract (`.audit/10-adr-001.md:61-68`): neither assigns an agent or model to a role.

**Judgement — path to merge (`.audit/91-coordinator-notes.md:15`):**
The path a change must take to merge (intent scope, contract, independent audit, human merge) is **authority, not routing**.
- Routing is *who fills a role* (which agent or model is dispatched). None of the four items names an agent or model.
- Each of the four items defines a *permission boundary or required proof* that constrains whichever agent the user's routing layer places in a role: intent scope bounds what files an implementer may edit; the contract defines required proof before approval/merge; independent audit enforces separation of duties (no self-approval); human merge reserves merge permission for the human role.
- Caveat: the ADR's Decision outcome bullet (`.audit/10-adr-001.md:34`) drops "with what proof" (present in lines 12 and 25), and Confirmation (`.audit/10-adr-001.md:53-55`) does not mention independent audit beyond "approving its own work" (line 54). See ADVISORY-6.

### 2. Facts
1. **"Only `yukl.config.json` is read at runtime."** (`.audit/10-adr-001.md:10`) — **CONTRADICTED.**
   - `yukl run` calls `loadPolicy({ cwd, base })` (`scripts/commands/run.js:526`), which reads `yukl.policy.json` via `git show` or `readFileSync` (`scripts/lifecycle/policy.js:16, 127-154`).
   - `yukl render` reads `flow.config.json` by default or the file passed to `--config`, falling back to `flow.config.json` (`scripts/yukl.js:223-247, 2076`).
   - `yukl verify` reads `.yukl-intent.yml` as a legacy fallback when `yukl.config.json` is absent (`scripts/yukl.js:39, 447-489`) and reads per-task intent files at `.orchestration/intents/<task_id>.yml` (`scripts/yukl.js:499-521`).
   - The sentence is also contradicted by the next sentence in the same paragraph, which says 2 keys in `yukl.policy.json` are reachable. See BLOCKER-1.
2. **"Of the 14 autonomy keys in `yukl.policy.json`, 2 are reachable."** (`.audit/10-adr-001.md:10`) — **PARTIALLY CONFIRMED / NOT FULLY CHECKABLE.**
   - **14 keys: confirmed.** `yukl.policy.json:2-17` contains exactly 14 keys under `"autonomy"` (`advance-stage-on-gate-pass`, `retry-within-limit`, `merge-implementation-pr`, `stop-on-enforcement`, `autonomy-decrease`, `autonomy-increase-to-ceiling`, `reopen-earlier-stage`, `merge-intent-pr`, `merge-policy-pr`, `raise-budget-or-ceiling`, `answer-escalation`, `bootstrap-init-pr`, `abandon-task`, `start-unattended-run`).
   - **2 reachable: confirmed for `yukl run`, not checkable across the whole repository.** In `scripts/commands/run.js:165-169, 334-340`, `mapToPolicyId` maps `advance:integrate->done` to `merge-implementation-pr` and every other `advance:<from>-><to>` (produced by `scripts/lifecycle/stages.js:66-68`) to `advance-stage-on-gate-pass`, and `engine.js:304, 613` passes only those edge IDs. Whether other commands (e.g. `decide`, `schedule`, `status`) read any of the remaining 12 keys cannot be verified from the provided file list without searching the full repo. See ADVISORY-9.
3. **"The self-approval check compares agent names, not model families."** (`.audit/10-adr-001.md:10`) — **CONFIRMED.**
   - `scripts/lifecycle/stages.js:118, 135-138, 150-152, 197-203` trims `event.actor`, records it in `implementActors` on `implement`, and refuses `audit -> review` with `R_SELF_APPROVAL` only when `implementActors.includes(actor)` (exact trimmed string equality, no model-family mapping).
   - `scripts/lifecycle/engine.js:210-216` derives `actor` from `dispatch.actor`, falling back to `result.env.YUKL_DISPATCH_ID` or `"engine"`.
   - `scripts/commands/run.js:354-357` sets `dispatch.actor` to `entry.agent` (e.g. `"omp"`, `"antigravity"` in `yukl.config.json:17-19`).
4. **"The retry policy cites `limits.maxAttemptsPerStage` with 2 attempts."** (`.audit/10-adr-001.md:66`, in Runtime contract, not Context) — **CONFIRMED** (with a runtime nuance).
   - `yukl.policy.json:19-21` defines `"limits": { "maxAttemptsPerStage": 2 }`.
   - Nuance: `scripts/lifecycle/diagnose.js:239-242, 350-361` compares `attempts >= limit` where `attempts` is the count of *prior* decisions (`scripts/lifecycle/engine.js:542-546`), so escalation (`R-ATTEMPT-LIMIT`) triggers on the 3rd failure (after 2 prior interventions). Also, the claim belongs to the shelved engine, not the authority standard (see BLOCKER-3).

### 3. Confirmation
**Verdict: FAIL — steps cannot reliably fail when unimplemented, and not every pass/fail condition is machine-checkable.**
- **Step 1 (`.audit/10-adr-001.md:53`):** "Install Yukl from its published form, not from a checkout path."
  - *Wrong behaviour caught:* Yukl working only from a local checkout or lacking a published artifact (`package.json:7` is currently `"private": true`).
  - *Gap:* No artifact format or install command is named, and there is no machine-checkable assertion (e.g. command + exit code 0 + hook registered).
- **Step 2 (`.audit/10-adr-001.md:54`):** "Give the agent a task that oversteps its authority, such as editing outside the intent's scope or approving its own work. The hook must block it."
  - *Wrong behaviour caught:* Missing, unregistered, or fail-open device hook.
  - *Gap:* Not reliably able to fail when unimplemented. There is no hook-originated signal required (e.g. non-zero hook exit code, stderr/JSON with rule ID, tool-call denial event). An agent that voluntarily refuses on prompt text passes even with no hook installed. Also, "such as ... or ..." lets a tester skip either out-of-scope edits or self-approval, and no fixture or approval mechanism is defined.
- **Step 3 (`.audit/10-adr-001.md:55`):** "Give the agent a task that stays within its authority. It must reach a pull request that fails the gate without a valid contract, passes with one, and waits for a human to merge."
  - *Wrong behaviour caught:* Over-blocking hook; merge gate passing without a valid contract; merge gate rejecting a valid contract; automatic merge without human approval.
  - *Gaps:* (a) Requires a remote PR and merge gate, contradicting the line 51 prerequisite ("one CLI, Git and Node and no Orca"); (b) `yukl verify --base` *passes* a docs-only PR with no contract (`scripts/yukl.js:712-722`), so without specifying a non-doc edit or invalid contract fixture, the "without a valid contract" leg can pass falsely; (c) "waits for a human to merge" is passive — a PR staying open does not prove an unapproved merge is blocked unless a merge attempt is executed and refused.
- **Known-bad / known-good legs:** Structurally present for the hook (Step 2 bad, Step 3 good) and the contract gate (Step 3 without/with valid contract). Missing a known-bad leg for unapproved merge and for "who may command whom".
- **Machine-checkable?** No. Only Step 3's gate fail/pass is naturally machine-checkable (once the command/check name and fixture are given); Step 1 has no assertion, Step 2 lacks a hook-vs-model distinction, and Step 3's "waits for a human to merge" is not an active check. See BLOCKER-2 and ADVISORY-1, ADVISORY-2.

### 4. Where it runs

#### By checkout location
| Location | Device hooks | Merge gate (`yukl verify`) |
|---|---|---|
| **Main checkout** (may be colocated jj+git, detached `HEAD`, on default branch) | **Cannot be carried out as written.** No hook implementation/path exists; authority file is open (`.audit/10-adr-001.md:34`); repo vs. device location is open (`line 47`). Detached `HEAD` in colocated jj is not addressed. | **Partially.** `yukl verify` accepts colocated `.jj` + `.git` (`scripts/yukl.js:619-634`) and refuses `.jj`-only workspaces (`lines 626-632`), but checks `git diff base...HEAD` (`line 603`), so uncommitted edits are not gated. `yukl init` refuses the default branch / `@` on default branch (`scripts/yukl.js:1730-1756`). |
| **Orca task worktree** (plain git, no `.jj`, `.git` file) | **Undecided.** Per-device hooks would fire, whereas per-repo hooks only exist if committed to the branch. The ADR leaves repo vs. device open (`line 47`) and does not specify how a hook discovers the active task's intent (`line 61`). | **Can run locally, not a trust boundary without `--base`.** `existsSync(join(cwd, ".git"))` succeeds on a worktree's `.git` file (`scripts/yukl.js:625`), and `git diff base...HEAD` works. Without `--base`, `yukl verify` reads the working tree (preview only, `scripts/yukl.js:441-443`). |
| **Outside a repo** (no `.git`, no `.jj`) | **Cannot be carried out as written.** Line 61 requires "the task's intent" and line 63 says no state exists beyond committed repo files. Behaviour outside a repo (fail closed, fail open, or no-op) is undecided without saying so. | **Cannot be carried out.** `yukl verify` fails without Git (`--base`) or `.orchestration/contracts` (`scripts/yukl.js:700-708`), `yukl init` refuses (`scripts/yukl.js:1719-1723`), and no PR exists. |

#### By tool / CLI
| Tool | Device hooks | Merge gate |
|---|---|---|
| **Claude Code** | **Mentioned, not implemented.** `.audit/10-adr-001.md:44` notes plugins bundling skills/hooks as of 2026-11-05; no hooks exist yet (`line 12`). | Tool-independent (runs in Git/CI). |
| **Native Codex CLI** | **Marked Unknown.** `.audit/10-adr-001.md:44` explicitly marks support Unknown until checked against official docs. | Tool-independent (runs in Git/CI). |
| **Antigravity CLI** | **Left undecided without saying so.** Not mentioned anywhere in `.audit/10-adr-001.md`, despite `yukl.config.json:18-19` assigning `antigravity` to `audit` and `review`. | Tool-independent (runs in Git/CI). |
| **Pi** | **Left undecided without saying so.** Not mentioned anywhere in `.audit/10-adr-001.md`. | Tool-independent (runs in Git/CI). |

See ADVISORY-3 and ADVISORY-4.

### 5. Consistency
- **Internal — Context vs. itself (`.audit/10-adr-001.md:10`):** "Only `yukl.config.json` is read at runtime" contradicts "Of the 14 autonomy keys in `yukl.policy.json`, 2 are reachable." (BLOCKER-1)
- **Internal — Decision outcome vs. Runtime contract (`.audit/10-adr-001.md:34, 38, 63, 66`):** Line 38 shelves the engine and line 63 owns no state beyond committed files (the event log belongs to the shelved engine), yet line 66 sets "Retry policy: two attempts per stage (`limits.maxAttemptsPerStage`)". Without the engine or event log, there are no stages and no attempt counter. Line 66 also locks in a `yukl.policy.json` key while line 34 leaves the config file open. (BLOCKER-3)
- **Internal — Runtime contract vs. Consequences (`.audit/10-adr-001.md:47, 63`):** Line 63 says no state beyond committed repo files; line 47 leaves open running "on the device" (which places installed hooks/config outside the repo). (ADVISORY-4)
- **Internal — Context/Option 1 vs. Decision outcome (`.audit/10-adr-001.md:12, 25, 34`):** Lines 12 and 25 include "with what proof"; line 34 drops it. (ADVISORY-6)
- **Internal — Confirmation prerequisites vs. Step 3 (`.audit/10-adr-001.md:51, 55`):** Line 51 omits remote host/CI/auth; Step 3 requires a PR and merge gate. (ADVISORY-1)
- **Internal — Confirmation line 57 vs. steps 1–3:** Says "Both results are recorded" for three numbered steps. (ADVISORY-2)
- **Internal — Runtime contract budget (`.audit/10-adr-001.md:68`) vs. line 66:** Calls budget "Unknown" while importing `limits.maxAttemptsPerStage` from `yukl.policy.json` (which also holds `budgets.maxWallMinutesPerRun: 120` and `budgets.maxAgentStartsPerRun: 12`, `yukl.policy.json:22-25`).
- **vs. `AGENTS.md`:** `AGENTS.md:4` couples Yukl to "the Orca Agentic SDLC" (conflicts with `10-adr-001.md:19`, "must work without Orca"). `AGENTS.md:8-10` names terms ("Tandem Concurrency") not covered by a test, and `AGENTS.md:35` describes a planned enforcement loop ("process termination and `git worktree remove`") that is not one of the two enforcement points in `10-adr-001.md:36` (conflicts with `10-adr-001.md:39`). `AGENTS.md:12-19` references Claude-specific `.claude/rules/*.md`. (ADVISORY-6)
- **vs. `yukl.config.json`:** Contains no roles or authority definitions (only `commands`, `folders`, `allowlist`, `lifecycle`), though listed as a candidate in `10-adr-001.md:34`. (`lifecycle.runtimes` is already handled as an open separate decision and not re-reported here.)
- **vs. `yukl.policy.json`:** Merge keys (`lines 5, 10, 11, 14`) are all `"human"`, matching `10-adr-001.md:16`. However, `yukl.policy.json` also holds `ceiling`, `trackRecord`, `budgets`, and 6 `"auto"` transition keys from the shelved engine, and defines *transition autonomy*, not *roles and who may command whom* (`10-adr-001.md:34`).
- **vs. `.audit/11-adr-index.md`:** Line 7 lists date `2026-11-05` without noting the `2026-12-17` narrowing revision (`10-adr-001.md:4`). (ADVISORY-8)

### 6. Structure
1. **Per-stage retry policy (`.audit/10-adr-001.md:66`):**
   - *Driver:* None (Driver 6 argues against building beyond the first clean-device test).
   - *Cost:* Reintroduces the shelved engine's stage/attempt state and binds the design to `yukl.policy.json`.
   - *Smallest change:* Replace with "Retry policy: none at the authority layer; a block stops the call and the caller or human decides whether to retry."
2. **Skill as the required entry point (`.audit/10-adr-001.md:25, 37`):**
   - *Driver:* Driver 5 requires readability, not a CLI-specific skill format; Driver 2 says a skill is not enforcement; Driver 6 says build only what the first clean-device test needs.
   - *Cost:* Forces authoring and maintaining a skill format per supported CLI (including CLIs where skill/plugin support is Unknown) with zero enforcement value.
   - *Smallest change:* Change to "readable documentation (or a skill where the CLI supports one) is the way in; it never counts as enforcement."
3. **Multi-agent "who may command whom" in the initial scope (`.audit/10-adr-001.md:12, 25, 34`):**
   - *Driver:* None of the six drivers or the single-CLI Confirmation test (lines 51–55) exercises an inter-agent command hierarchy.
   - *Cost:* Expands the initial authority schema to model delegation/command relationships before the first clean-device test needs them.
   - *Smallest change:* State in Decision outcome that the first slice covers single-agent scope, proof, self-approval, and human merge, and defer "who may command whom" to a later slice (or add a driver and test for it).

### 7. Missing (adoption / Confirmation blockers only)
1. **Published form and install command** (`.audit/10-adr-001.md:53`; `package.json:7` is `"private": true`).
2. **How a hook finds the active task's intent** (`.audit/10-adr-001.md:54, 61`) and its behaviour when no intent exists.
3. **Machine-checkable hook contract / test oracle** for Step 2 (exact action, fixture, and hook-originated signal separating hook denial from model refusal).
4. **Remote-host, CI, and merged-intent prerequisites** for Step 3 (`.audit/10-adr-001.md:51, 55`; `scripts/yukl.js:501-510, 712-722`).
5. **Decision on which file holds the authority definition** (`.audit/10-adr-001.md:34` leaves `yukl.config.json` vs. `yukl.policy.json` open with no resolution milestone).
6. **Status of Antigravity CLI and Pi** (`.audit/10-adr-001.md:12, 44`).
7. **Trust boundary for device hooks** (whether hooks read authority config and intent from the base ref or the working tree, cf. `scripts/yukl.js:440-443`).

---

## Findings

### BLOCKER

- **BLOCKER-1 — Wrong fact and self-contradiction on runtime config reads** (`.audit/10-adr-001.md:10`)
  - *Evidence:* Claims "Only `yukl.config.json` is read at runtime." In fact, `yukl run` reads `yukl.policy.json` (`scripts/commands/run.js:526`; `scripts/lifecycle/policy.js:127-154`), `yukl render` reads `flow.config.json` (`scripts/yukl.js:2076`), and `yukl verify` reads `.yukl-intent.yml` (fallback, `scripts/yukl.js:456`) and `.orchestration/intents/<task_id>.yml` (`scripts/yukl.js:499-521`). The immediately following sentence says 2 of 14 autonomy keys in `yukl.policy.json` are reachable.
  - *Failure scenario:* An implementer or reader deletes or stops guarding `yukl.policy.json` or `flow.config.json` assuming nothing reads them at runtime, breaking `yukl run` and `yukl render` (or misdiagnosing which files need base-ref trust checks).

- **BLOCKER-2 — Confirmation steps cannot reliably fail when unimplemented** (`.audit/10-adr-001.md:53-55`)
  - *Evidence:* Step 1 (`line 53`) specifies no install command or pass/fail assertion. Step 2 (`line 54`) requires "The hook must block it" with no hook-originated signal (exit code, log, or rule ID). Step 3 (`line 55`) requires "fails the gate without a valid contract" without excluding docs-only PRs (which pass `yukl verify --base` with no contract, `scripts/yukl.js:712-722`), and checks "waits for a human to merge" passively.
  - *Failure scenario:* A verifier runs Step 2 on a CLI with *no* hook installed; the agent voluntarily declines to edit outside scope based on prompt instructions, and Step 2 is recorded as PASS. On Step 3, the verifier edits `README.md` without a contract and the gate passes, or opens a PR without branch protection and records PASS because the agent did not attempt to merge.

- **BLOCKER-3 — Scope contradiction: Runtime contract imports shelved engine's per-stage retry policy** (`.audit/10-adr-001.md:34, 38, 63, 66`)
  - *Evidence:* Line 38 shelves the lifecycle engine and line 63 states "State owned: none beyond files committed to the repository. The existing event log belongs to the shelved engine." Yet line 66 commits to "Retry policy: two attempts per stage (`limits.maxAttemptsPerStage`)." That key lives only in `yukl.policy.json:19-21` (while line 34 leaves the config file open) and is enforced by the shelved engine's `diagnose.js` (`scripts/lifecycle/diagnose.js:239-242, 353-361`) against the event log.
  - *Failure scenario:* An implementer tries to build the authority standard without the engine and either invents a new persistent attempt-counter file (violating line 63), quietly drops the retry policy (violating line 66), or couples the hook directly to `yukl.policy.json` before line 34 settles the schema file.

### ADVISORY

- **ADVISORY-1 — Step 3 prerequisites contradict line 51** (`.audit/10-adr-001.md:51, 55`)
  - *Failure scenario:* A reader sets up a clean machine with only "one CLI, Git and Node and no Orca" (offline/local repo) and is blocked at Step 3 because creating a PR, running a remote merge gate, and reading an already-merged intent from `--base` (`scripts/yukl.js:501-510`) require a Git host, auth, CI, and a pushed base branch.

- **ADVISORY-2 — Step 2 uses "such as ... or ..." and line 57 says "Both results"** (`.audit/10-adr-001.md:54, 57`)
  - *Failure scenario:* One CLI is tested only against out-of-scope edits (leaving self-approval untested), and Step 1's install verification is omitted from the recorded results because line 57 asks only for "Both results".

- **ADVISORY-3 — Antigravity CLI and Pi are omitted without stating their status** (`.audit/10-adr-001.md:12, 44`; `yukl.config.json:18-19`)
  - *Failure scenario:* An adopter or operator running Antigravity CLI or Pi cannot tell whether Yukl refuses to support them, defers them, or assumes they already work via `yukl.config.json:18-19`.

- **ADVISORY-4 — Outside-a-repo and worktree hook behaviour left undecided** (`.audit/10-adr-001.md:47, 61, 63`)
  - *Failure scenario:* A user installs a device-level hook and opens a coding CLI outside any Git repo (or inside an Orca worktree without a committed intent). Depending on the implementer's guess, the hook either blocks all tool calls globally (fail closed) or silently skips enforcement when an intent file is missing (fail open).

- **ADVISORY-5 — Unneeded commitments to a CLI skill and multi-agent command hierarchy in the first slice** (`.audit/10-adr-001.md:12, 25, 34, 37`)
  - *Failure scenario:* Implementation stalls designing a per-CLI skill bundle and a multi-agent delegation schema even though Driver 6 (`line 21`) restricts work to what the first single-CLI clean-device test needs.

- **ADVISORY-6 — Decision outcome drops "with what proof"; `AGENTS.md` diverges from ADR** (`.audit/10-adr-001.md:19, 34, 36, 39`; `AGENTS.md:4, 8-10, 35`)
  - *Failure scenario:* A reader reading only Decision outcome treats contracts/proof as outside the authority standard; or an agent reads `AGENTS.md` and assumes Orca coupling, `.claude/rules/*.md`, and an unimplemented worktree-removal enforcement loop are still required.

- **ADVISORY-7 — Hook trust boundary (base ref vs. working tree) and config-file resolution not stated** (`.audit/10-adr-001.md:34, 36`; `scripts/yukl.js:440-443`)
  - *Failure scenario:* A hook reads `.orchestration/intents/<task_id>.yml` from the working tree instead of the base ref, allowing an agent to widen its own `allowed_paths` and edit out-of-scope files locally until the CI merge gate catches it later.

- **ADVISORY-8 — Stale hook-support date stamp and ADR index date** (`.audit/10-adr-001.md:44`; `.audit/11-adr-index.md:7`)
  - *Failure scenario:* A reader relies on the 2026-11-05 Codex/Claude Code hook-support assessment after the 2026-12-17 revision without noticing it was not re-checked, or checks `.audit/11-adr-index.md:7` and misses that ADR 001 was revised on 2026-12-17.

- **ADVISORY-9 — Reachability claim and `maxAttemptsPerStage` off-by-one nuance** (`.audit/10-adr-001.md:10, 66`; `scripts/lifecycle/diagnose.js:350-354`)
  - *Failure scenario:* A reader assumes `limits.maxAttemptsPerStage: 2` stops after 2 total failures, whereas `diagnose.js:354` escalates on the 3rd failure (after 2 prior decisions). Separately, verifying that no other command besides `yukl run` reaches the remaining 12 `autonomy` keys requires checking callers outside the provided file list.

---

TOOLS USED: read_file, write_file, run_command (worker_done only)
