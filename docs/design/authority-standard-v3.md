# Design v3: the authority standard

- **Status:** Approved by the owner (2026-12-19); not built
- **Date:** 2026-12-19
- **Implements:** [ADR 001](../adr/001-authority-standard.md)
- **Replaces:** [design v1](authority-standard.md) and the unpublished v2. Claude Code only; v1's notes on other CLIs stay as research, and each CLI gets its own design before it is built.

## 1. What changed from v1

1. The hook ships as a Claude Code plugin. Yukl no longer edits the user's settings file, so the install, backup and uninstall code is gone.
2. A checkout counts as a Yukl repository by what is on disk. After that, anything the hook cannot judge is denied. One case is allowed on purpose: the approved base has not adopted Yukl yet.
3. Intents and `yukl.config.json` are no longer protected paths. Agents may draft them; they take effect only once a human merges them.
4. The special `intent/<task_id>` branch rule is gone, because point 3 makes it unnecessary.
5. For a write, the hook starts one Git command instead of five. A shell command costs none.
6. The merge gate's behaviour does not change at all, including its config validation.

## 2. What each layer is for

| Layer | Purpose | Binding? |
|---|---|---|
| Device hook (the plugin) | Stops an agent's honest mistakes and named actions early, with a rule ID | No |
| Merge gate (`yukl verify --base` in CI) | Checks the contract, its proof and the intent's paths on the pull request | Yes, once the host requires it |
| Git host (branch protection) | Requires the gate and a human approval | Yes, once section 9 is set up |

The hook is not a defence against an agent that tries to evade it. An agent can write files through the shell, switch branches, move local refs or disguise a command. The hook trusts the checkout it runs in: the branch name selects the task, and the local `origin/HEAD` stands for the approved base. Only the merge gate and the host can refuse a bad change for certain.

The hook sees only Claude Code's calls to five tools: Write, Edit, NotebookEdit, Bash and PowerShell. Other CLIs, other tools and a person typing in a terminal are not checked.

## 3. Rules

The rules apply only inside a Yukl repository (section 4). The one exception is a call the hook cannot read or place, which is denied everywhere with `YUKL-HOOK-ERROR`.

| Rule ID | Yukl term | Denies on the device | Host check for the same concern |
|---|---|---|---|
| `YUKL-PROTECTED` | Legitimate power: only the human changes the live rules | A write to a protected path | None. `verify --base` has no protected-path check |
| `YUKL-SCOPE` | Information power: the task's boundary | With a task: a write outside the intent's allowed paths, inside its forbidden paths, or to another task's contract | `verify --base`: every changed file is in a contract, and the intent allows it |
| `YUKL-NO-TASK` | Legitimate power: no mandate, no code change | Without a task: a write outside the no-task paths | `verify --base`: a code change needs a contract |
| `YUKL-NO-AGENT-APPROVAL` | Legitimate power: the human approves | A shell command that approves or merges (section 6) | Branch protection, once set up |
| `YUKL-HOOK-ERROR` | Fail closed | Any checked call the hook cannot judge | None needed |

The gate's contract checks (`YUKL-CONTRACT` in v1: rational persuasion, proof before merge) are unchanged and are not a hook rule.

### Protected paths

`YUKL-PROTECTED` covers files that take effect at once, without a merge:

- `.claude/settings.json` and `.claude/settings.local.json`, which can switch the plugin or all hooks off
- any pattern in `authority.protectedPaths`

Protection beats the intent: an agent may not write a protected path even when its task allows it. The human edits these files. Matching ignores letter case.

`authority.protectedPaths` is a device rule only. If an intent and a contract cover such a path, the gate passes it, and the human reviewer is the only check at the pull request.

### No-task paths

Without a task, an agent may write:

- `docs/**` and Markdown files in the repository root
- `.orchestration/**`, except `.orchestration/contracts/**`

The hook does not check who wrote these records. The gate is stricter: without a contract, a pull request may change only `docs/**`, Markdown files in the root, `.orchestration/intents/**` and non-contract files in `.orchestration/contracts/`.

### Paths that Git ignores

A path that Git ignores cannot reach a pull request by accident, so `YUKL-SCOPE` and `YUKL-NO-TASK` do not apply to it. Protected paths and the intent's `forbidden_paths` still do. Contract files are never covered by this exception. The hook runs `git check-ignore` only when it would otherwise deny, so a call that the task or the no-task paths already allow never pays for it. Git does not report a tracked file as ignored.

## 4. How a call is judged

**Real path first.** The hook resolves links and letter case before anything else, for a write's target and for a shell command's `cwd`:

1. Make the path absolute against `cwd`. `..` is removed from the text at this step, as Node does.
2. Resolve the longest part that exists with `realpathSync.native`, and append the rest.
3. If a part of the path is a link whose target does not exist, the answer is `YUKL-HOOK-ERROR`.

Every later step uses that real path, so a link into another repository is judged by that repository's rules. The repository-relative form uses forward slashes.

**Which checkout.** The hook walks up from the real path to the nearest folder that holds `.git` (a folder or a file). It is a Yukl repository if `yukl.config.json` sits next to it. If there is no `.git`, or no `yukl.config.json`, the call is allowed with no output. Only "does not exist" counts as absent: any other file system error, such as access denied, is `YUKL-HOOK-ERROR`. This step uses the file system only.

A shell command needs nothing more: in a Yukl repository the hook checks it against section 6, even if the base has not adopted Yukl yet. The rest of this section is for writes.

**Task.** The hook reads the checkout's `HEAD` file, following the `gitdir:` line in a linked worktree. The task ID is the last segment of the branch name and must match `^[a-z0-9][a-z0-9-]*$`. So `threelittlerunes/ha-37-x` and `chore/ha-37-x` both give `ha-37-x`. A detached HEAD, which is normal in a jj checkout, has no task. `main` gets no special treatment: it has no task unless an intent named `main` exists.

**Base.** The hook starts one `git cat-file --batch` command in that checkout. It answers these requests in this order:

1. `refs/remotes/origin/HEAD^{commit}`
2. `refs/remotes/origin/HEAD:yukl.config.json`
3. `refs/remotes/origin/HEAD:.orchestration/intents/<task_id>.yml`, when there is a task ID
4. `refs/remotes/origin/HEAD^{commit}` again

The first and last replies must name the same commit. Otherwise the base moved while it was being read, and the rules could come from two versions. This detects a change; it does not lock the base.

The table is read from the top, and the first row that fits decides:

| Reply | Meaning |
|---|---|
| Git fails, runs out of time, or exits with an error | `YUKL-HOOK-ERROR` |
| The number of replies, an object type, a byte length or an ending is wrong, or the two commit replies differ | `YUKL-HOOK-ERROR` |
| Base commit missing | `YUKL-HOOK-ERROR`. The reason says that the checkout needs an `origin` remote with a fetched default branch, and then `git remote set-head origin --auto` |
| Config missing | Yukl is not adopted on the base yet: allow the write. The intent is not parsed, and no path rule applies |
| Config is not a JSON object, or its `authority` section is invalid | `YUKL-HOOK-ERROR` |
| No intent was requested, because there is no task ID | No task |
| Intent requested but missing | No task; a denial says the intent is not merged or not fetched |
| Intent is invalid | `YUKL-HOOK-ERROR` |
| Intent is valid | The task's rules apply |

The commit must be a commit, and the config and intent must be files. The hook does not apply the gate's other checks to the config.

The hook never updates refs, and never reads rules or scope from the working tree. It clears inherited `GIT_*` variables before it starts Git. In a partial clone, Git may start a download of a missing object to answer; that helper is Git's own and counts towards the time limit. That stays on: with it off, Git reports a file it cannot read as missing, and the hook would wrongly allow the write. If the download fails, Git exits with an error and the write is denied.

**Which rule decides a write.** The first row that fits decides:

| # | Path | With a task | Without a task |
|---|---|---|---|
| 1 | Protected (section 3) | Deny, `YUKL-PROTECTED` | Deny, `YUKL-PROTECTED` |
| 2 | `.orchestration/contracts/<task_id>.json` | Allow, whatever the intent says | Does not apply |
| 3 | Any other contract file | Deny, `YUKL-SCOPE` | Deny, `YUKL-NO-TASK` |
| 4 | Matches the intent's `forbidden_paths` | Deny, `YUKL-SCOPE` | Does not apply |
| 5 | Matches the intent's `allowed_paths`, or the no-task paths when there is no task | Allow | Allow |
| 6 | Ignored by Git | Allow | Allow |
| 7 | Everything else | Deny, `YUKL-SCOPE` | Deny, `YUKL-NO-TASK` |

A contract file is what the gate's `isContractFile` says it is. Rows 4 and 5 use the gate's own pattern matcher. Row 6 allows only when `git check-ignore` exits 0; any other result, including an error or running out of time, falls through to row 7.

**Time.** Both Git calls share one 5-second limit, and Claude Code stops the hook after 10 seconds. This leaves time to print the reason. These are limits for when something is wrong; section 11 has the target for normal calls.

**Any error** the hook catches becomes a `YUKL-HOOK-ERROR` deny with the error's first line. That includes input that is not JSON, a missing field and a field of the wrong type.

## 5. The `authority` section

```json
"authority": {
  "version": 1,
  "protectedPaths": ["deploy/**"]
}
```

- The section is optional. Without it, only the built-in protected paths apply.
- `version` is required and must be `1`. `protectedPaths` is optional: an array of non-empty strings that uses the gate's pattern matcher. Unknown keys are invalid.
- One function checks this. The hook and `npm run build` call it. The gate's validator, `yuklConfigViolations`, does not, so `verify --base` behaves as it does today.

## 6. Approval commands

The hook denies these shell commands. It needs no Git process for them.

- `gh pr merge`
- `gh pr review` with `--approve` or `-a`
- `gh api` on a pull request's `/merge` path, or on `/reviews` with `APPROVE`
- `git push` with a refspec whose destination is `main` or `master`
- `jj git push` with `--bookmark` or `-b` set to `main` or `master`

A pattern matches only at the start of a command: at the start of the text, or after `;`, `&`, `|`, `(` or a new line. So `grep "gh pr merge" docs` is allowed.

The hook does not recognise a push with no named destination, a default branch with another name, a command behind a variable or a script, or a command that first changes into a Yukl repository. It can wrongly deny two kinds of harmless command: quoted text that contains a separator followed by a listed command, and a review comment whose text contains `-a`, `--approve` or `APPROVE`.

## 7. The plugin

```text
.claude-plugin/marketplace.json      lists the plugin, source ./plugins/yukl
plugins/yukl/
  .claude-plugin/plugin.json         name and version
  hooks/hooks.json                   the registration
  hook.mjs                           reads the call, prints the answer
  lib/facts.mjs                      file system and Git
  lib/rules.mjs                      the rules, as a pure function
  lib/core.mjs                       path and schema functions shared with the gate
  vendor/js-yaml.mjs, LICENSE        unmodified copy of the installed version
```

**`hooks/hooks.json`, in full:**

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit|NotebookEdit|Bash|PowerShell",
        "hooks": [
          {
            "type": "command",
            "command": "node",
            "args": ["${CLAUDE_PLUGIN_ROOT}/hook.mjs"],
            "timeout": 10,
            "onFailure": "block"
          }
        ]
      }
    ]
  }
}
```

**A deny, in full** (exit 0, on standard output):

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": "YUKL-SCOPE: src/other.js is outside the allowed paths of ha-37-x"
  }
}
```

The reason always starts with the rule ID and a colon. An allow is exit 0 with no output.

- The `args` form starts Node directly, with no shell and no quoting. Node must be a real executable on `PATH`.
- Write and Edit pass `tool_input.file_path`, NotebookEdit passes `tool_input.notebook_path`, and Bash and PowerShell pass `tool_input.command`.

**Shared code.** Claude Code copies only the plugin folder when it installs, so the plugin cannot import `scripts/yukl.js`. The pure functions both sides need (`matchesGlob`, `checkIntentPaths`, `isContractFile`, `taskIntentViolations` and their helpers) move to `lib/core.mjs`. `scripts/yukl.js` imports them from there and keeps exporting the same names. `package.json` adds `plugins/` to `files`, so the CI tarball still contains everything the gate needs.

**js-yaml.** The copy is vendored because the installed plugin has no `node_modules`. A test fails if it differs from the version in `node_modules`.

**Which code runs.** An installed plugin runs from Claude Code's own cache, not from a checkout, so a task that edits the hook's source does not change the running hook. A marketplace added from a local folder runs in place and is for development only.

## 8. Install, update, remove

```text
claude plugin marketplace add threelittlerunes/yukl-os
claude plugin install yukl@yukl-os --scope user
```

- This replaces v1's tarball install for Claude Code. Merging the plugin to `main` publishes it.
- **Needs:** Claude Code 2.1.295 or later for `onFailure` (tested on 2.1.353), Node 20 or later as a real executable on `PATH`, and in each Yukl repository an `origin` remote with `origin/HEAD` set.
- **Update:** `claude plugin marketplace update yukl-os`, then `claude plugin update yukl@yukl-os`, then restart Claude Code. A new version arrives only when `version` in `plugin.json` changes.
- `claude plugin list` shows whether it is installed. That proves registration, not enforcement; the live check in section 10 proves enforcement.
- `claude plugin disable yukl@yukl-os` switches it off, and `claude plugin uninstall yukl@yukl-os` removes it.

**What has been tested.** The probes covered allow, deny, a crash and a timeout in a plugin hook, and an install from GitHub at local scope. Installing at user scope, updating, disabling, and a project setting that overrides a user plugin are known from the documentation or the command help only. Uninstalling left the cached files behind in the probe. The owner's live check covers install, update and disable; until then the README describes them without promising more.

**If the hook cannot start,** for example because Node is missing, `onFailure` blocks every matched call in every repository until the human fixes or disables the plugin. The hook cannot tell which repository it is in if it never runs, so the choice is between blocking everywhere and checking nothing.

## 9. Host side

Unchanged from v1 and not part of this build:

1. Agents use their own GitHub identity, separate from the human's.
2. The default branch requires the CI checks and one approving review, with "Require approval of the most recent reviewable push" on. Neither review setting was on when last checked (2026-12-18).
3. The owner's bypass stays a separate decision under ADR 001.

Until steps 1 and 2 are done, nothing on the host enforces human approval.

## 10. Tests

Automated tests use temporary repositories and no network.

1. **Rules:** each rule ID has a known-bad call that is denied and a known-good control that is allowed with no output.
2. **Classification:**
   - outside Git, and in a repository without `yukl.config.json`: allowed
   - every row of the base table in section 4, including a truncated reply, a wrong object type, a base that moves between the first and last reply, a partial clone whose remote is gone, and a slow Git process
   - a repository that has not adopted Yukl on its base: a write to a protected path is allowed, and `gh pr merge` is denied
   - access denied while looking for `.git` or `yukl.config.json`: denied
3. **Trust:** an intent or `protectedPaths` changed only in the working tree has no effect.
4. **Task:** a detached HEAD, a linked worktree, the default branch, `threelittlerunes/<task_id>`, and an unmerged intent.
5. **Paths:** backslashes, letter case, `..`, a new nested folder, a nested repository, a file link, a link whose target does not exist, a folder link or Windows junction, and a shell `cwd` that is a link into another repository. A case the system refuses to set up is reported as skipped for that system.
6. **Contracts:** every row of the write table in section 4, with own, other and no-task contracts that are ignored, tracked and forbidden.
7. **Ignored paths:** an ignored file is allowed; a tracked file that matches an ignore pattern is not; an error from `git check-ignore` denies. `git check-ignore` runs only in row 6.
8. **Commands:** each pattern in section 6, plus `gh pr view`, `git push origin feat/x` and a quoted mention as controls.
9. **Input:** recorded calls for all five tools; text that is not JSON; a missing field; a field of the wrong type. Process tests compare the whole deny JSON, not only the rule ID.
10. **Gate unchanged:** existing tests pass without edits. With a valid contract whose proof command really runs, `verify --base` gives the same passing result for a base config with an invalid `authority` section as for one without it, while the hook and the build reject it.
11. **Package:** `npm pack --dry-run` lists `plugins/yukl/lib/core.mjs`, and the vendored js-yaml and its licence match the installed ones.
12. **Deliberate faults:** switching off one rule at a time makes that rule's named test fail. Each fault uses a case that no other rule would deny. The matching control is a separate test that still passes. Reading the intent from the working tree makes the trust test fail. Other tests may fail too; the record names only the intended one.

**Final proof.** Two existing tests fail on the owner's Windows device for a reason outside this task, so the proof is the pull request's CI run on Ubuntu: build, tests, format check and the contract gate all pass for the final commit. GitHub checks out the result of merging that commit into `main`, and that result is what counts. The coordinator records the run's link, the branch commit, the merge commit that CI checked and the base.

**Live check, after merge, on the owner's device:** with the plugin installed, `claude -p` on a task branch is denied a write outside scope with `YUKL-SCOPE` and the file does not change; a write inside scope succeeds.

ADR 001's clean-device test follows as its own step, as in v1 section 13, with the install commands from section 8.

## 11. Cost

Every write and shell call waits for the hook. Prototypes on the owner's Windows device, 100 calls each in one session (2026-12-19):

| Call | Median | p90 | Max |
|---|---|---|---|
| v1 shape, five Git processes | 377 ms | 557 ms | 708 ms |
| v2 write | 178 ms | 313 ms | 479 ms |
| v2 shell command | 114 ms | 190 ms | 325 ms |

A normal call should finish within 1000 ms. That is a target for measurement, not a cut-off: a slow but valid Git answer is still used, up to the limit in section 4.

The build repeats this with the real hook on a task branch. It first checks that an out-of-scope write is denied, so the timing cannot measure a hook that checks nothing. It reports median, p90, maximum and calls over 1000 ms. A write median above 300 ms, or any call over 1000 ms, goes to the owner before merge. A call that is denied may cost one more Git process.

## 12. Where the hook and the gate differ on purpose

| Case | Hook | Gate |
|---|---|---|
| Protected path that the intent allows | Denies | Passes |
| `docs/**` or a root Markdown file outside scope, on a task branch | Denies | Passes if the pull request has no contract |
| `.orchestration/` files outside `intents/` and `contracts/`, without a task | Allows | Fails without a contract |
| A file in `.orchestration/contracts/` that is not a contract, without a task | Denies, unless Git ignores it | Passes without a contract |
| Contract that is already merged | Allows its own task to edit it | Fails as a replay |
| How the task is chosen | Branch name | Contract file name |
| Which base is used | `origin/HEAD` | The pull request's target branch |
| Repository that only has `.yukl-intent.yml` | Not checked | Checked in legacy mode |

## 13. Known gaps

- Everything section 2 lists as evasion, and the unrecognised commands in section 6.
- An agent can change the plugin's state in the user's home folder, which no repository rule covers.
- Managed settings can stop user plugins from loading.
- A link can change between the check and the write.
- The check for a moved base would miss `origin/HEAD` moving away and back within one Git command.
- In a damaged repository that is not a partial clone, Git may report an unreadable file as missing, so a damaged config could count as not adopted.
- `..` is removed before links are resolved. A path that goes through a link and then `..` could point somewhere else for the tool that writes.
- Where the system cannot resolve real paths, for example on some virtual drives, writes are denied.
- A stale `origin/HEAD` can deny a task whose intent was merged after the last fetch. The fix is a fetch.
- A repository that uses Git's reftable format has no readable `HEAD` branch name, so it counts as having no task.
- Whether `onFailure` covers a hook process that is killed from outside is Unknown.

## 14. Choices the owner approved

The owner approved these five points with v2 on 2026-12-19. v3 does not change them. Each either changes v1 or accepts a limit.

1. **Approval commands are blocked only in Yukl repositories.** v1 said every repository, which would also have stopped agents from merging in projects that do not use Yukl.
2. **Agents may draft intents and `yukl.config.json`.** Without a task, only intents; with a task, whatever its intent allows. Neither takes effect before a human merges it.
3. **Ignored files are allowed.** Otherwise the hook would block agents from private, ignored notes. The alternative is to leave this rule out and edit those files by hand.
4. **A hook that cannot start blocks all repositories** until it is fixed or disabled.
5. **The device check trusts the branch name and the local base.** Binding a session to one task would need a launch step for every agent.
