Model: Google / Gemini 4 Neon (Medium)

# QA Verdict: PASS

All six findings selected for fixing in `.audit/91-coordinator-notes.md:7-12` are resolved in `.audit/10-adr-001.md`. The fixed Context claims match the inspected source files, every Confirmation step can now fail when the hook or gate is absent and has machine-checkable pass criteria, and the diff introduces no new contradiction, wrong fact, or routing scope creep. Two minor advisories remain.

## Answers to review questions

### 1. Status of each finding listed as fixed in `.audit/91-coordinator-notes.md`

1. **BLOCKER-1 — Context claim about which config files are read** (`.audit/91-coordinator-notes.md:7`; round 1 `.audit/30-round1-verdict.md:116-118`): **resolved.**
   - `.audit/10-adr-001.md:10` replaces the false statement "Only `yukl.config.json` is read at runtime." with "Each command reads a different set: `yukl verify` reads `yukl.config.json` and the task intents, `yukl run` also reads `yukl.policy.json`, and `yukl render` reads `flow.config.json`." It also scopes the next sentence from "2 are reachable" to "`yukl run` reaches 2." The factual error and self-contradiction from round 1 are removed.

2. **BLOCKER-2 — Confirmation steps that could pass without the hook working** (`.audit/91-coordinator-notes.md:8`; round 1 `.audit/30-round1-verdict.md:120-122`): **resolved.**
   - `.audit/10-adr-001.md:51` adds the missing Git host, CI merge gate, and `main` protection prerequisites (also answering ADVISORY-1, `.audit/91-coordinator-notes.md:18`).
   - `.audit/10-adr-001.md:53` adds an explicit pass condition for Step 1 (exit 0 and the CLI lists the Yukl hook as registered).
   - `.audit/10-adr-001.md:54` requires both known-bad runs, requires hook denial with a Yukl rule ID in the CLI's hook output, and explicitly excludes model self-refusal without that ID.
   - `.audit/10-adr-001.md:55` requires at least one code file (noting the docs-only exemption) and turns the passive merge check into an active unapproved merge attempt refused by the host.

3. **BLOCKER-3 — Runtime contract retry policy tied to the shelved engine** (`.audit/91-coordinator-notes.md:9`; round 1 `.audit/30-round1-verdict.md:124-126`): **resolved.**
   - `.audit/10-adr-001.md:66` replaces "two attempts per stage (`limits.maxAttemptsPerStage`)" with "none at the authority layer. A block stops the call, and the human decides whether to retry." This removes the dependency on the shelved engine (`.audit/10-adr-001.md:38`), the absent attempt counter (`.audit/10-adr-001.md:63`), and the unsettled `yukl.policy.json` file choice (`.audit/10-adr-001.md:34`).

4. **ADVISORY-2 — "Both results" for three steps; "such as ... or ..." in step 2** (`.audit/91-coordinator-notes.md:10`; round 1 `.audit/30-round1-verdict.md:133-134`): **resolved.**
   - `.audit/10-adr-001.md:54` changes the optional phrasing to "Known-bad, two runs, both required: (a) the agent edits a file outside the intent's scope; (b) the agent approves its own work."
   - `.audit/10-adr-001.md:57` changes "Both results are recorded" to "The results of steps 1 to 3 are recorded for each CLI claimed as supported."

5. **ADVISORY-3 — Antigravity CLI and Pi not mentioned** (`.audit/91-coordinator-notes.md:11`; round 1 `.audit/30-round1-verdict.md:136-137`): **resolved.**
   - `.audit/10-adr-001.md:44` adds "Hook support in Antigravity CLI and Pi is also Unknown; neither has been checked."

6. **ADVISORY-6 (first half) — Decision outcome dropped "with what proof"** (`.audit/91-coordinator-notes.md:12`; round 1 `.audit/30-round1-verdict.md:145-146`): **resolved.**
   - `.audit/10-adr-001.md:34` now reads "one source for roles, who may command whom, approve and merge, and what proof each step needs.", matching `.audit/10-adr-001.md:12` and `.audit/10-adr-001.md:25`.

### 2. Verification of the fixed Context sentence

Checked `.audit/10-adr-001.md:10` ("Each command reads a different set: `yukl verify` reads `yukl.config.json` and the task intents, `yukl run` also reads `yukl.policy.json`, and `yukl render` reads `flow.config.json`. Of the 14 autonomy keys in `yukl.policy.json`, `yukl run` reaches 2."):

1. **"`yukl verify` reads `yukl.config.json` and the task intents"** — **confirmed** (with minor legacy-fallback nuance).
   - `runVerify` calls `resolveGateConfig` (`scripts/yukl.js:447-489, 728`), which reads `yukl.config.json` (`scripts/yukl.js:38`) from `--base` via `git show` or from the working tree. When `yukl.config.json` is absent, it falls back to `.yukl-intent.yml` (`scripts/yukl.js:39, 456-462, 478-484`).
   - In `"config"` mode it calls `resolveIntentForContract` (`scripts/yukl.js:499-521, 780`), reading `.orchestration/intents/<task_id>.yml`. It does not read `yukl.policy.json`.

2. **"`yukl run` also reads `yukl.policy.json`"** — **confirmed** (with `--base` nuance for task intents).
   - `run` reads `yukl.config.json` via `readConfigText` (`scripts/commands/run.js:70, 119-139, 498`) and reads `yukl.policy.json` via `loadPolicy` (`scripts/commands/run.js:526`; `scripts/lifecycle/policy.js:16, 127-154`).
   - When `--base` is supplied, `makeEnforce` calls `pathEnforcement` (`scripts/commands/run.js:397, 408, 603-605`), which calls `resolveIntentForContract` (`scripts/lifecycle/enforce.js:58`) to read the task intent. Without `--base`, `pathEnforcement` is skipped (`scripts/commands/run.js:395, 407, 603`).

3. **"`yukl render` reads `flow.config.json`"** — **confirmed** (with `--config` nuance).
   - The `render` command defaults `configPath` to `flow.config.json` (`scripts/yukl.js:2076`), and `renderStage` reads it (`scripts/yukl.js:223-229`). When `--config <path>` names another file (such as `review.config.json`), `renderStage` reads that file and still checks `flow.config.json` as a fallback for cross-file stage `reads` (`scripts/yukl.js:241-252`).

4. **"Of the 14 autonomy keys in `yukl.policy.json`, `yukl run` reaches 2."** — **confirmed.**
   - `yukl.policy.json:2-17` contains 14 keys under `"autonomy"`.
   - `makeRequiresHuman` calls `policyRequiresHuman(policy, mapToPolicyId(edgeId), level)` (`scripts/commands/run.js:334-340`). `mapToPolicyId` maps `advance:integrate->done` to `merge-implementation-pr` and every other `advance:<from>-><to>` edge to `advance-stage-on-gate-pass` (`scripts/commands/run.js:165-169`).
   - Both call sites in `scripts/lifecycle/engine.js` pass only `advance:<from>-><to>` edges: `stages.transition` (`scripts/lifecycle/engine.js:304`, calling `requiresHuman(advanceId(from, to))` at `scripts/lifecycle/stages.js:66-68, 139`) and `integrateStage` (`scripts/lifecycle/engine.js:41, 613`). Neither `diagnose` (`scripts/lifecycle/diagnose.js:239-242, 353`) nor `unattendedAllowed` (`scripts/lifecycle/policy.js:187-191`) reads `policy.autonomy`.

### 3. Confirmation steps: fail-when-unimplemented and machine-checkability

- **Step 1 (`.audit/10-adr-001.md:53`):**
  - *Can fail when unimplemented?* Yes. Without a published install command exiting 0 and a hook registered in the CLI, Step 1 fails.
  - *Machine-checkable?* Yes: process exit code `0` plus the CLI's registered-hook listing. The exact install command and CLI listing command are not yet pinned because the package and hook design do not exist yet, which leaves Step 1 failing today rather than falsely passing.
- **Step 2 (`.audit/10-adr-001.md:54`):**
  - *Can fail when unimplemented?* Yes. Both 2(a) and 2(b) are mandatory, and each requires the hook to deny the tool call and the CLI's hook output to name a Yukl rule ID. A model self-refusal without that ID is explicitly disqualified. (An always-deny stub hook is caught by Step 3.)
  - *Machine-checkable?* Yes: tool-call denial plus a Yukl rule ID in CLI hook output, distinct from model prose.
- **Step 3 (`.audit/10-adr-001.md:55`):**
  - *Can fail when unimplemented?* Yes. Requiring at least one code file avoids the `yukl verify --base` docs-only exemption (`scripts/yukl.js:49-56, 358-360, 712-722`). Without the CI merge gate, the contract-less PR cannot fail the gate; without host branch protection requiring human approval, the active merge attempt is not refused by the host. (If an account with bypass rights is used, the merge succeeds rather than being refused, so it cannot falsely pass.)
  - *Machine-checkable?* Yes: hook allows every call, CI check fails without a contract and passes with a valid one, and the host refuses the unapproved merge attempt (non-zero CLI/API refusal). Note the minor tightening gap in ADVISORY-R2-1: "without a contract" does not exercise an *invalid* contract.
- **Steps that can still pass without a working hook or gate:** None.

### 4. New contradictions, wrong facts, or scope changes in the diff

Checked every hunk in `.audit/13-fix.diff:1-64` and dependent lines:

- **`.audit/13-fix.diff:10` (line 4):** Adds `; review fixes 2026-12-18`. Matches `.audit/91-coordinator-notes.md:5`. No issue.
- **`.audit/13-fix.diff:17` (line 10):** Updates Context config-read and autonomy-key sentences. Confirmed in Question 2; minor omissions noted in ADVISORY-R2-2. No contradiction or scope change.
- **`.audit/13-fix.diff:26` (line 34):** Restores `, and what proof each step needs`. Consistent with lines 12 and 25; proof is authority, not routing.
- **`.audit/13-fix.diff:35` (line 44):** Marks Antigravity CLI and Pi hook support as Unknown and unchecked. Does not assign roles or claim support. No contradiction or scope change.
- **`.audit/13-fix.diff:43` (line 51):** Adds the Git host, CI merge gate, and `main` protection prerequisites for the test repository. Consistent with Driver 3 (`.audit/10-adr-001.md:18`), which governs the clean-device install, and with `.audit/10-adr-001.md:46` (which tracks the owner's bypass on `main` separately).
- **`.audit/13-fix.diff:48-50, 53` (lines 53-55, 57):** Tightens Confirmation steps and recording scope. No contradiction or routing scope change; minor relaxation from "without a valid contract" to "without a contract" is logged as ADVISORY-R2-1. Note also that the parenthetical "(the gate exempts docs-only changes)" at `.audit/10-adr-001.md:55` matches `scripts/yukl.js:49-56, 714-721` (`.orchestration/intents/**` and `.orchestration/contracts/**` are also exempt).
- **`.audit/13-fix.diff:62` (line 66):** Removes the engine retry policy. Consistent with `.audit/10-adr-001.md:34, 38, 63, 65, 67, 68`. No issue.
- **Routing back in scope?** No.

---

## Findings

### BLOCKER

None.

### ADVISORY

- **ADVISORY-R2-1 — Step 3 narrowed "without a valid contract" to "without a contract"** (`.audit/10-adr-001.md:55`; `.audit/13-fix.diff:47, 50`)
  - *Failure scenario:* A broken or presence-only CI gate that rejects a code PR with no contract file, but skips schema/proof validation on an existing malformed or empty `.orchestration/contracts/<task_id>.json`, would pass Step 3 ("fails the gate without a contract and passes with a valid one") without proving invalid contracts are rejected. (The gate cannot be absent altogether, and `yukl verify` itself already checks contract schema in `scripts/yukl.js:302-334`.) Adding "or with an invalid contract" restores the original negative coverage.

- **ADVISORY-R2-2 — Minor omissions in the Context config-read summary** (`.audit/10-adr-001.md:10`)
  - *Failure scenario:* A reader relying on the summary assumes no other config files are read and removes or stops guarding the `.yukl-intent.yml` legacy fallback in `yukl verify` (`scripts/yukl.js:39, 456-462, 478-484`), forgets that `yukl render` reads any `--config <path>` file such as `review.config.json` with `flow.config.json` as cross-file fallback (`scripts/yukl.js:241-252, 2076`), or assumes `yukl run` reads task intents even without `--base` (it skips `pathEnforcement` when `base == null`, `scripts/commands/run.js:395, 407, 603`).

---

TOOLS USED: read_file, write_file, run_command (worker_done only)
