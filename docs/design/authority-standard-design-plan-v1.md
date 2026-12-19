# Design plan v1: the authority standard (ADR 001, step 6)

- **Status:** Draft for the owner's approval. No build work starts until it is approved.
- **Date:** 2026-12-18
- **Implements:** [ADR 001](../adr/001-authority-standard.md)

## Goal

Turn ADR 001 into something that can be built: one definition of roles and authority, one hook check on the device, a merge gate on the Git host, and an install command, all small enough to pass ADR 001's clean-device test for one CLI first.

## What exists today (checked 2026-12-18)

- **Merge gate:** `yukl verify --base` (`scripts/yukl.js:653`). It reads `yukl.config.json` (the command allowlist) and each task's intent (`.orchestration/intents/<task_id>.yml`, allowed and forbidden paths) from the base branch with `git show`, so a pull request cannot widen its own scope. It requires a contract for any change outside the doc-exempt paths (`isAllowedDocPath`, `scripts/yukl.js:49`). The CI job "Verify contracts (Rational Persuasion gate)" runs it on every pull request.
- **Host settings on `main`:** the 4 CI checks are required. No approving review is required, and admins are not bound by the rules (`enforce_admins: false`). PR #70 was opened and merged by the same account, `threelittlerunes`, with no review.
- **Authority data:** `yukl.policy.json` holds 14 autonomy keys (all `merge-*` keys say `human`). Only the shelved engine reads it. The engine's self-approval rule `R-SELF-APPROVAL` (`scripts/lifecycle/stages.js:28`) compares agent names.
- **Install:** `package.json` is `"private": true` and is not on npm. The CI template runs Yukl from a pinned GitHub tarball (`templates/yukl-ci.yml`). `yukl init` writes config, an AGENTS.md block, a CI workflow and folders, but no hook.
- **Versions installed here:** Claude Code 2.1.353, Codex CLI 0.179.0, Antigravity CLI 1.6.0, Pi 1.10.0, Node 26.15.1.

## Hooks per CLI (official documentation, read 2026-12-18)

| | Claude Code | Codex CLI | Antigravity CLI | Pi |
|---|---|---|---|---|
| Pre-tool event | `PreToolUse` | `PreToolUse` | `PreToolUse` | `tool_call` (extension, TypeScript or JavaScript) |
| Tools covered | All tools, including MCP and subagents | Bash, file edits through `apply_patch`, MCP and local function tools; not hosted tools | Any tool name (file tools, `run_command`, MCP) | Not stated in the part read; Unknown |
| How to deny | Exit 2 (stderr is the reason), or JSON `permissionDecision: "deny"` | Exit 2, or JSON `permissionDecision: "deny"` | Exit 0 with JSON `{"decision": "deny", "reason": ...}`; a non-zero exit does **not** deny | Return `{ block: true, reason }` |
| On hook error or timeout | Fails open, unless the hook sets `"onFailure": "block"` | Unknown for local hooks ("can let the tool run" is stated for managed cloud hooks) | Fails open for user and workspace hooks; only organisation-required hooks fail closed | Fails closed: "`tool_call` errors block the tool" |
| Where hooks live | User, project and local settings, managed settings, plugins (`hooks/hooks.json`) | `$CODEX_HOME/hooks.json`, trusted project `.codex/hooks.json`, system file, plugins | `~/.gemini/config/hooks.json`, `.agents/hooks.json`, plugins | `~/.pi/agent/extensions/`, project `.pi/extensions/` (after the project is trusted), packages |
| Trust step | None for user settings | Each non-managed hook is reviewed and trusted by hash; a change needs trust again | Workspace hooks blocked until the folder is trusted (stated for app and IDE) | Project extensions load only after the project is trusted |
| Headless | Runs in `claude -p` | Unknown for `codex exec` | Unknown | Runs in print, JSON and RPC modes |

Sources: [Claude Code hooks](https://code.claude.com/docs/en/hooks), [Codex hooks](https://learn.chatgpt.com/docs/hooks) (redirected from developers.openai.com), [Antigravity hooks](https://antigravity.google/docs/hooks), [Pi extensions 1.10.0](https://unpkg.com/@earendil-works/pi-coding-agent/docs/extensions.md). Codex states: "Treat tool hooks as a useful guardrail, not a complete enforcement boundary."

**What this means for the design:** every CLI can deny a tool call, but each speaks a different format, and two of the four fail open by default. A shell tool can also change any file without naming it. The device hook therefore catches ordinary mistakes and named actions; the merge gate and the host's protection rules are the binding boundary.

## Decisions for the owner

Each decision gives the options, what each adds, and a recommendation. Costs are Unknown until the build is measured, except where stated.

### D1. Which file holds the definition of roles and authority

1. **New `authority` section in `yukl.config.json`.** Adds: one file the gate already reads from the base branch, so a pull request cannot change the rules that judge it. `yukl.policy.json` is shelved with the engine.
2. **`yukl.policy.json`.** Adds: reuses an existing file, but its 14 keys describe the engine's stages, and the gate does not read it today.
3. **A new file (for example `yukl.authority.json`).** Adds: a clean break, but a third config file where ADR 001 complains about too many.

**Recommendation: Option 1.** The gate already trusts this file from the base branch (`resolveGateConfig`, `scripts/yukl.js:447`).

### D2. What the first version enforces

ADR 001 requires each term to name the check that enforces it, and the clean-device test needs two denials: an edit outside scope, and self-approval.

1. **Three rules only.** `YUKL-SCOPE` (a file write outside the task intent's allowed paths, or inside its forbidden paths), `YUKL-PROTECTED` (a write to intents, the authority definition or any Yukl hook file), and `YUKL-NO-AGENT-APPROVAL` (an agent runs a command that approves or merges: `gh pr merge`, `gh pr review --approve`, a push to the default branch, `jj git push` of the default bookmark). Only the human approves, on the host. "Who may command whom" between agents stays out until a check exists for it.
2. **Option 1 plus roles between agents** (drafter, auditor, coordinator) declared per session, with rules such as "an auditor may not edit code". Adds: the full Yukl vocabulary, but needs a way to tell each session its role (see D4) and a check per role pair.

**Recommendation: Option 1.** It is what the clean-device test needs; role pairs can follow once a session-role signal exists.

### D3. Where the hook reads the task's scope (ha-35 advisory 7)

1. **From the base branch** (`git show origin/<default>:.orchestration/intents/<task_id>.yml`), as the gate already does. Adds: an agent cannot widen its scope by editing the intent in its own worktree.
2. **From the working tree.** Adds: works offline and before the intent is merged, but the agent can edit its own scope.

**Recommendation: Option 1.** Same trust model as the merge gate; `YUKL-PROTECTED` also denies edits to intents.

### D4. How the hook knows which task is running

1. **Branch name** (`<type>/<task_id>`, as Orca task worktrees already use, for example `chore/ha-23-retire-orca-yaml`). Adds: nothing new to set up. A checkout with no branch (a jj main checkout) has no task.
2. **Environment variable** (`YUKL_TASK`) set when the agent is launched. Adds: works in any checkout and on every CLI, but someone must set it each time.
3. **An ignored marker file** in the worktree. Adds: survives restarts, but is one more file the hook must protect.

**Recommendation: Option 1.** It needs no new step and matches the existing convention.

### D5. What the hook does when there is no task, or outside a Yukl repository (ha-35 advisory 4)

1. **Outside a Git repository, or in one without `yukl.config.json`: allow, silently.** **In a Yukl repository with no task: allow doc-exempt paths, deny other writes with `YUKL-NO-TASK`.** Adds: a device-wide install does not break other work, and the hook mirrors the gate's doc exemption.
2. **Same, but allow all writes when there is no task**, leaving it to the merge gate. Adds: fewer interruptions for coordinator sessions in the main checkout; weaker on the device.

**Recommendation: Option 1.** Coordinator records under `.orchestration/` would need adding to the hook's doc exemption; that is a detail for the design.

### D6. Repo-local, device-wide, or both (ADR 001 open question)

1. **Device-wide hook, repo-local rules.** The install registers the hook once per CLI in user settings or a plugin; each repository carries its own `yukl.config.json` and intents. Adds: one install covers every repository, no per-repo trust prompts, and D5 keeps other repositories unaffected.
2. **Repo-local hook files**, written by `yukl init` into `.claude/`, `.codex/`, `.agents/` and `.pi/`. Adds: the hook travels with the repository, but Codex, Antigravity and Pi each ask for trust per project, and the device still needs the Yukl CLI.
3. **Both.**

**Recommendation: Option 1.** It is the smallest thing the clean-device test needs ("the CLI lists the Yukl hook as registered").

### D7. Failing closed

1. **One shared check, `yukl hook` (Node), plus a thin adapter per CLI** that translates the CLI's input and output, and turns any internal error into a deny inside a Yukl repository. On Claude Code the hook also sets `"onFailure": "block"`. Adds: one rule engine, four small adapters; errors deny instead of passing.
2. **Accept each CLI's default.** Adds: nothing to build, but Claude Code and Antigravity let a crashed hook through.

**Recommendation: Option 1.** A crash or timeout the CLI itself ignores (Antigravity) stays a known gap, recorded per CLI.

### D8. The merge gate and human approval

Today one account opens, and merges, every pull request, and `main` requires no approving review. GitHub does not let an account approve its own pull request, so "a human approves" cannot be enforced while agents and the owner share one account.

1. **Agents act through their own GitHub identity** (a machine user or a GitHub App), and `main` requires one approving review plus the existing checks. Adds: the host enforces human approval, and an agent cannot approve its own pull request. Cost: setting up the identity and its token on each device; Unknown in time.
2. **Keep one account; the gate checks for an approval file** committed by the human. Adds: no new identity, but an agent with the same account can write that file, so it proves nothing.
3. **Keep today's settings** and record human approval as an unenforced rule. Adds: nothing; fails ADR 001's step 3.

**Recommendation: Option 1.** It is the only option where the host refuses a merge without a human. Closing the owner's bypass (`enforce_admins`) remains a separate decision, as ADR 001 says.

### D9. Published install path (needed for the clean-device test)

1. **Install from a tagged GitHub release tarball:** `npm install -g https://codeload.github.com/threelittlerunes/yukl-os/tar.gz/<tag>`, then `yukl hooks install --cli <name>`. Adds: works now with no registry account; the CI template already uses this source.
2. **Publish to npm** (drop `"private": true`). Adds: a shorter command, but needs an npm account and a name check, and is an outward-facing release.
3. **A Claude Code plugin marketplace** in the repository. Adds: native install for Claude Code only.

**Recommendation: Option 1** for the first test; npm can follow.

### D10. `flow.config.json`, `review.config.json` and the shelved engine (ADR 001 open question)

1. **Retire `flow.config.json`, `review.config.json` and `yukl render`** in one later task; leave the engine code (`scripts/lifecycle/`, `scripts/adapters/`, the `run`, `schedule`, `decide` and `status` commands) shelved and untouched, and keep `yukl.policy.json` only for it. Adds: removes two config files that describe a pipeline nothing runs and that disagree with `yukl.config.json`.
2. **Keep everything as it is** until the engine is either revived or deleted. Adds: no work now; the disagreement stays.
3. **Delete the engine too.** Adds: the smallest codebase, but ADR 001 says shelved, not deleted.

**Recommendation: Option 1.**

### D11. Skill (issue 007)

1. **Ship a short `yukl` skill** with `yukl hooks install` that explains the roles, the rules and each rule ID, so an agent that is blocked understands why. Close issue 007 as superseded: the generic coordinator loop is routing and workflow, which ADR 001 leaves to the user's own setup.
2. **Ship the generic coordinator skill from issue 007** as well. Adds: more help for other users, but carries workflow ADR 001 put out of scope.
3. **No skill** in the first version.

**Recommendation: Option 1**, built after the hook passes its first clean-device test.

## Unknowns and how each is checked

1. Codex: whether a local hook error fails open, and whether hooks run in `codex exec`. Check: a deliberate-fault probe (a hook that exits 1, then one that sleeps past its timeout) on Codex 0.179.0.
2. Antigravity CLI: whether hooks run headless and with `--dangerously-skip-permissions`, and whether CLI workspace hooks need folder trust. Check: the same probe on agy 1.6.0, and the docs' headless and workspace-trust pages.
3. Pi: which built-in tools fire `tool_call`. Check: a probe extension that logs every event.
4. Claude Code: whether a `PreToolUse` deny holds under `bypassPermissions` and allow rules. Check: a probe with a known-bad call and an allowed control.
5. Cost of the hook per tool call (Node start plus `git show`). Check: time 100 calls; record the median.
6. Shell writes: which shell commands the hook can recognise as writes. Accepted gap: the merge gate catches any out-of-scope file at the pull request.

Each probe first fails on known-bad input and passes a known-good control before its result counts.

## Build steps after approval

1. Write the design itself (`docs/design/authority-standard.md`) from the chosen options, with each rule ID and the check that enforces it.
2. Run the probes under "Unknowns" for Claude Code first and record the results.
3. Build `yukl hook` and the Claude Code adapter, with tests for each rule (known-bad and known-good), in a task with its own intent and contract. This first code pull request also carries the held `.orchestration/decisions.md` and `.orchestration/audit/ha-23-retire-orca-yaml/` files, named in its intent.
4. Build `yukl hooks install --cli claude` and the release-tarball install.
5. Set up the host side chosen in D8 (agent identity, required review) on a test repository.
6. Run ADR 001's clean-device test for Claude Code and record steps 1 to 3.
7. Repeat steps 2, 3 and 6 per further CLI, one at a time (Codex, then Antigravity CLI, then Pi), each with its own proof.
8. Retire `flow.config.json`, `review.config.json` and `yukl render` (D10), and ship the skill (D11).

## Success criteria

- The design names, for each rule, its ID, the check that enforces it, and a test that fails when the check is removed.
- ADR 001's clean-device test passes for Claude Code, with the results recorded.
- `npm run build`, `npm test` and `yukl verify --base origin/main` exit 0 on each pull request.

## Out of scope

- Routing (which agent or model takes which role).
- Reviving or extending the engine.
- Closing the owner's bypass on `main` (a separate decision per ADR 001).
- Publishing to npm (D9 Option 2) until it is chosen.
- The deferred ha-35 advisories (R2-2, ADVISORY-6 second half, ADVISORY-8).
