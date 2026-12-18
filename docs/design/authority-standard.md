# Design: the authority standard

- **Status:** Draft (build step 1 of the approved [design plan v1](authority-standard-design-plan-v1.md))
- **Date:** 2026-12-18
- **Implements:** [ADR 001](../adr/001-authority-standard.md), with decisions D1 to D11 of the design plan as approved on 2026-12-18.

## 1. Overview

Yukl enforces authority at two points:

1. **On the device:** a hook (`yukl hook`) runs before each tool call that an agent makes and allows or denies it.
2. **On the Git host:** the existing merge gate (`yukl verify --base`) runs in CI, and the host's branch protection requires that gate and an approving review from a human who did not author the pull request.

The hook catches ordinary mistakes and named actions early. It is not a complete boundary: a shell command can change files without naming them. The merge gate and the host are the binding boundary, so every rule the hook enforces on file content is checked again at the pull request.

Every hook call comes from an agent, because the CLIs fire hooks only for the agent's own tool calls; a person typing in their own terminal is not checked. "Agent" in this design therefore means "the caller of the hook".

## 2. Rules

Each rule has an ID that appears in every denial, a term from the Yukl vocabulary, and the checks that enforce it. A term with no check is not part of the standard.

| Rule ID | Term | What it denies | Device check | Host check |
|---|---|---|---|---|
| `YUKL-PROTECTED` | Legitimate power: only the human changes the rules | A write to a protected path (section 4) | `yukl hook` | Intents and `yukl.config.json` are read from the base branch, so they take effect only after a human-approved merge |
| `YUKL-SCOPE` | Information power: the task's boundary | A write outside the task intent's `allowed_paths`, or inside its `forbidden_paths` | `yukl hook` | `yukl verify --base`, intent path check (`checkIntentPaths`) |
| `YUKL-NO-TASK` | Legitimate power: no mandate, no code change | In a Yukl repository with no task, a write outside the no-task paths (section 5) | `yukl hook` | `yukl verify --base`: a code change without a contract fails |
| `YUKL-NO-AGENT-APPROVAL` | Legitimate power to merge belongs to the human | A shell command that approves or merges (section 6) | `yukl hook` | Branch protection: one approving review required, and the author cannot approve their own pull request |
| `YUKL-HOOK-ERROR` | Fail closed | Any tool call in a Yukl repository when the hook itself fails | `yukl hook` and each CLI adapter (section 8) | None needed: the host checks above still run |
| `YUKL-CONTRACT` | Rational persuasion: proof before merge | Not a hook rule | None | `yukl verify --base`: contract present, valid, its commands allowlisted and exiting 0 |

`YUKL-CONTRACT` names the existing gate checks so that the vocabulary maps to them; the gate's output lines keep their current wording.

Not in this version: roles between agents (who may command whom). They enter when a session can be told its role and a check exists for each pair (design plan D2).

## 3. The definition: `authority` in `yukl.config.json`

```json
"authority": {
  "version": 1,
  "protectedPaths": []
}
```

- `version` must be `1`. A repository without an `authority` section is a Yukl repository with an empty `protectedPaths` (the built-in list in section 4 always applies).
- `protectedPaths` adds repository-specific patterns to the built-in list, using the gate's existing pattern matcher (`matchesGlob`: literal, `*`, `**`). It cannot remove built-in entries.
- `scripts/validate-config.js` and `yuklConfigViolations` reject unknown keys, a wrong `version`, and patterns that are not strings.
- The hook reads `yukl.config.json` from the base branch (section 5), never from the working tree, for the same reason the gate does: a change to the rules counts only after a human merges it.
- `yukl.policy.json` is not read. It stays for the shelved engine only.

## 4. Protected paths

Built in, always protected:

- `.orchestration/intents/**`
- `yukl.config.json`
- The Yukl hook files of every supported CLI, at repository level: `.claude/settings.json`, `.claude/settings.local.json`, `.codex/hooks.json`, `.codex/config.toml`, `.agents/hooks.json`, `.pi/extensions/**`, `.pi/settings.json`

Plus any pattern in `authority.protectedPaths`.

One exception: on a branch named `intent/<task_id>`, the agent may write `.orchestration/intents/<task_id>.yml` for that task only. The intent takes effect only once a human approves and merges it, so this cannot widen live scope.

The device-wide hook registrations (section 9) sit outside the repository. Writes to them are not covered by a repository rule; that gap is recorded under section 12.

## 5. Finding the task and its scope

1. **Which repository.** For each path a tool call writes, the hook resolves the absolute path, then the Git top-level of the directory that holds it (`git rev-parse --show-toplevel`). A path outside every Git repository is allowed. A repository whose base branch has no `yukl.config.json` is not a Yukl repository, and the call is allowed silently (design plan D5).
2. **Base branch.** `detectDefaultBranch` (existing, `scripts/yukl.js:1125`), read as `origin/<default>`. The hook does not fetch; the intent must already be merged and fetched before work starts.
3. **Task.** From the checkout's branch name: `git symbolic-ref --short HEAD`, last segment after `/` (so `chore/ha-23-retire-orca-yaml` gives `ha-23-retire-orca-yaml`). The segment must match `^[a-z0-9][a-z0-9-]*$`. A detached HEAD (for example a jj main checkout) has no task (design plan D4).
4. **Scope.** `.orchestration/intents/<task_id>.yml` at `origin/<default>`, parsed and validated with the existing `parseTaskIntent`. A branch whose intent is not at the base counts as no task, and the denial says the intent is not merged.

**Cost.** A simulated hook with one Git call per step above took a median of 588 ms per call on Windows (step 2 probes, 2026-12-18), and every write or shell call waits for it. The hook therefore reads `yukl.config.json` and the intent from the base in one `git cat-file --batch` call, and the build measures the median again with the same method. A median above 300 ms is reported to the owner before the next CLI is added.

**With a task:** a write is allowed when `checkIntentPaths([path], intent)` returns no violation. The task's own contract, `.orchestration/contracts/<task_id>.json`, is allowed, as in the gate.

**With no task:** a write is allowed only to the no-task paths: the gate's doc-exempt paths (`isAllowedDocPath`: `docs/**`, root `*.md`, the contracts folder) and `.orchestration/**` for coordinator records, always minus protected paths. Note that the gate still asks for a contract when `.orchestration/` files other than intents and contracts reach a pull request.

Order of evaluation for each written path: `YUKL-PROTECTED`, then `YUKL-NO-TASK` or `YUKL-SCOPE`. The first rule that denies is reported. If one path of a multi-file edit is denied, the whole call is denied.

## 6. Approval commands

For shell tool calls, the hook matches the command text against these patterns and denies with `YUKL-NO-AGENT-APPROVAL`, in any repository (approval is about the host, not the checkout):

- `gh pr merge`
- `gh pr review` with `--approve` or `-a`
- `gh api` calls to a pull request's `/merge` endpoint, or to `/reviews` with `event` set to `APPROVE`
- `git push` whose refspec names the default branch (`main`, `master`, or `<anything>:main`)
- `jj git push` with `--bookmark main` or `-b main` (or `master`)

Matching is by regular expression on the full command string, including chained commands. It is deliberately simple: a determined agent can hide a command from it. Branch protection (D8) is what makes approval binding; the hook makes the honest case fail fast with a named rule.

Shell commands are not parsed for file writes. An out-of-scope file written through the shell is caught by `yukl verify --base` at the pull request.

## 7. The hook interface

`yukl hook --cli <claude|codex|agy|pi>` reads one JSON object from standard input and writes the CLI's own allow or deny format to standard output.

Internally every adapter maps its input to one normalised call:

```json
{ "kind": "write" | "shell" | "other", "paths": ["<absolute path>"], "command": "<shell text>", "cwd": "<absolute path>" }
```

| CLI | Write tools and path field | Shell tool and command field |
|---|---|---|
| Claude Code | `Write`, `Edit`, `MultiEdit`, `NotebookEdit`: `tool_input.file_path` (or `notebook_path`) | `Bash`, `PowerShell`: `tool_input.command` |
| Codex CLI | `apply_patch`: every path in the patch's `*** Add File:`, `*** Update File:`, `*** Delete File:` and `*** Move to:` lines | `Bash`: `tool_input.command` |
| Antigravity CLI | `write_file`, `edit_file`: field name Unknown, confirmed by probe | `run_command`: field name Unknown, confirmed by probe |
| Pi | `write`, `edit`: `input.path` (to confirm by probe) | `bash`: `input.command` |

Any other tool is `other` and allowed. Relative paths resolve against the call's `cwd`. Paths are normalised before matching: Claude Code passes absolute Windows paths with backslashes (step 2 probes), so each path becomes repository-relative with forward slashes.

The rule engine is a pure function over the normalised call plus the facts from section 5, so each rule is tested without a CLI.

## 8. Per-CLI output and failing closed

| CLI | Deny output | Allow output | Failing closed |
|---|---|---|---|
| Claude Code | Exit 0, `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<rule>: <detail>"}}` | Exit 0, no output | Registration sets `"onFailure": "block"` (Claude Code 2.1.295 or later). Confirmed on 2.1.353: a failing hook lets the write through without it and blocks it with it; a deny holds under `bypassPermissions` and over an allow rule (step 2 probes) |
| Codex CLI | Same JSON shape as Claude Code | Exit 0, no output | Unknown until the probe; if local errors fail open, recorded as a gap |
| Antigravity CLI | Exit 0, `{"decision":"deny","reason":"<rule>: <detail>"}` | Exit 0, `{"decision":"allow"}` | The CLI ignores a crashed hook, so `yukl hook` never exits non-zero for this CLI: it catches every error and prints a deny. A crash of Node itself stays a recorded gap |
| Pi | Extension returns `{ block: true, reason: "<rule>: <detail>" }` | Returns nothing | The extension (`yukl.js` in `~/.pi/agent/extensions/`) runs `yukl hook --cli pi` and throws if it fails; Pi blocks a tool when a `tool_call` handler throws |

Inside a Yukl repository any internal error becomes a deny with `YUKL-HOOK-ERROR` and the error's first line. Outside one, errors allow, so a broken install cannot stop work in other repositories.

Every denial reason starts with the rule ID, so ADR 001's confirmation step 2 can find it in the CLI's hook output.

## 9. Install

1. `npm install -g https://codeload.github.com/threelittlerunes/yukl-os/tar.gz/<tag>` (design plan D9). `"private": true` blocks publishing only, not installing from a tarball.
2. `yukl hooks install --cli <claude|codex|agy|pi>` registers the hook in the CLI's user-level location (design plan D6):
   - Claude Code: a `PreToolUse` entry in `~/.claude/settings.json` with matcher `Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell`, so other tools never wait for the hook
   - Codex CLI: `$CODEX_HOME/hooks.json`; the user then reviews and trusts it once with `/hooks`
   - Antigravity CLI: `~/.gemini/config/hooks.json`
   - Pi: `~/.pi/agent/extensions/yukl.js`
3. The registered command is the absolute path of the Node binary and of `scripts/yukl.js`, written at install time, so it does not depend on `PATH` or on the npm shim inside the CLI's hook shell.
4. Install merges into an existing file, never replaces it, keeps a timestamped backup next to it, and is idempotent. `yukl hooks uninstall --cli <name>` removes only the Yukl entry. `yukl hooks status` prints each CLI's registration.

## 10. Host side

1. Agents push and open pull requests as their own GitHub identity, separate from the human's (design plan D8). For the first clean-device test this is a machine-user account; a GitHub App is the alternative if a machine user proves awkward.
2. The default branch requires the CI checks, including the gate, and one approving review, with "Require approval of the most recent reviewable push" turned on. Today neither review setting is on (checked 2026-12-18).
3. The owner's bypass (`enforce_admins`) is unchanged: closing it is a separate decision under ADR 001.
4. The gate's code does not change for this version. Its existing checks already give ADR 001's confirmation step 3: no contract or an invalid one fails, a valid one passes.

## 11. Tests

Unit tests, through the existing runner (`npm test`):

1. Each rule: a known-bad call that it denies with its ID, and a known-good control that it allows.
2. Each adapter: recorded input fixtures from the probes, mapped to the normalised call, and the CLI's exact deny and allow output.
3. Outside a repository and in a non-Yukl repository: allowed, with no output.
4. An internal error inside a Yukl repository: denied with `YUKL-HOOK-ERROR`.
5. Base-branch reading: an intent widened in the working tree does not widen scope.
6. Deliberate faults: removing each rule's check makes its known-bad test fail.
7. Install: merges into an existing settings file, keeps the backup, is idempotent, and uninstall restores the rest of the file unchanged.

The device check is then proved on a real CLI by ADR 001's clean-device test (section 13).

## 12. Known gaps

- Shell commands can write files and run hidden approval commands; the host catches both.
- Antigravity CLI ignores a hook that crashes before it can print, and Codex's behaviour on a local hook error is Unknown.
- An agent can edit the device-wide hook registration in the user's home directory, which is outside any repository rule. The host checks still hold.
- Each write or shell call waits for the hook (section 5, Cost).
- The hook does not fetch, so a stale `origin/<default>` can deny a task whose intent was merged after the last fetch. The fix is a fetch, never a wider scope.

## 13. Clean-device test

Run per ADR 001's confirmation section, one CLI at a time, starting with Claude Code:

- **Device:** a fresh Windows Sandbox (built into Windows 11 Pro, wiped when closed) with Git, Node and one CLI. Whether Windows Sandbox is enabled on the owner's device is Unknown and checked first.
- **Repository:** a new test repository on GitHub, created by the owner, with this repository's CI template and the host settings of section 10.
- **Results:** recorded per CLI in `docs/design/clean-device-results.md`, with the CLI version, each step's command and its output.

## 14. Open items for the build

1. Done 2026-12-18 for Claude Code: deny under `bypassPermissions` and allow rules, `onFailure`, and hook cost. The probe record, `.orchestration/audit/step6-probes/claude-code.md`, arrives with the first code pull request.
2. Antigravity and Pi field names in section 7, from probe fixtures.
3. Codex local error behaviour and `codex exec` coverage.
