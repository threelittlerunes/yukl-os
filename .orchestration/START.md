# Start: yukls-power-harness

## Start words

Main checkout only: `C:/Users/kjeld/orca/projects/yukls-power-harness` (jj). In a plain Git task worktree, resume its own task; do not follow this file. Session subjects are 2-4 lowercase hyphen-joined words; `coordinator` is reserved.

- `continue coordinator`: follow **Coordinator start**.
- Bare `continue`: if `.orchestration/sessions/coordinator.md` exists, report the conflict and ask Kris. Otherwise read the index: zero open sessions means **Coordinator start**; one or more means list and ask.
- `continue <subject>`: for a valid subject with an open file, read only the standing rules, `.orchestration/decisions.md` and `.orchestration/sessions/<subject>.md`, then take its next action. If the file is missing, closed or malformed, or the subject is invalid, list and ask.
- List and ask: show the open index lines and offer `continue coordinator` or a listed subject. Do not read session bodies, act or write.
- New Kris brief: if the subject is missing, invalid or reserved, ask and write nothing. Otherwise read the standing rules and decisions, then create the named session file before any other write. Never overwrite: if the file is open, ask for another subject; if closed, offer `continue coordinator` or another subject.

## Session files and index

Only the coordinator writes `.orchestration/run-state.md`, `.orchestration/decisions.md` and their archives. Never commit run-state. Other main-checkout sessions write only their own session record, may edit task files and never commit. List all edited files under `Changed paths`, and list any open-session paths ready for commit under `Ready to commit`. Record Kris decisions on receipt under `For the coordinator`.

First line: `<subject> | <harness> | <where it works> | <open or closed> | <next action>`. Below it, record the next action, what you are waiting on and open questions. Set the status to `closed` when finished.

Read only first lines for the index; do not copy them into run-state. In PowerShell 7, run:

```powershell
$s = 'C:/Users/kjeld/orca/projects/yukls-power-harness/.orchestration/sessions'
Get-ChildItem -LiteralPath $s -Filter *.md -File -ErrorAction Stop | ForEach-Object {
    $line = Get-Content -LiteralPath $_.FullName -TotalCount 1 -ErrorAction Stop
    $fields = ([string]$line -split '\|').Trim()
    if ($fields.Count -ne 5 -or $fields -contains '' -or $fields[0] -cne $_.BaseName -or
        $fields[0] -cnotmatch '^[a-z]+(-[a-z]+){1,3}$' -or $fields[3] -cnotin @('open', 'closed')) {
        "$($_.Name): malformed first line (count as open): $line"
    } elseif ($fields[3] -ceq 'open') { $line }
}
```

Report malformed lines to Kris; do not treat them as resumable. If the index cannot be read, stop rather than treating it as empty.

## Coordinator start

1. Read decisions and `.orchestration/run-state.md`. If run-state is missing or blank, report and stop; do not choose a task from the queue.
2. From `C:/Users/kjeld/orca/board/state.md`, read only alerts and `yukls-power-harness` entries. Check its timestamp; after about 15 minutes, treat it as stale.
3. Read the standing rules. Bind the run listed in run-state with `orca orchestration run-use --id <run> --json`, then read mail with `orca orchestration check --peek --json`.
4. Reconcile run-state with `orca orchestration worker-list --json` (field `state`), `jj status` and `git worktree list` before acting.
5. Do session upkeep, then take the first authorised, unblocked action under `Active now`. If blocked, report what and who can clear it; do not switch tasks. Take `Priority queue` item 1 only when `Active now` says `None - deliberately drained`. If the active item is missing, blank or still in conflict, stop rather than guessing or repeating an interrupted action.

## Coordinator upkeep

- Read messages with `check --peek`, record them in run-state, then acknowledge them with plain `check`. Update run-state after dispatches, decisions and completed follow-ups. Before ending the turn, name the file holding each plan or question put to Kris. Move unfinished items rather than deleting them. Verify settled items live before repeating them.
- Record each decision on receipt as one dated line with a short quote and lifetime. Move superseded decisions verbatim to `.orchestration/decisions-archive/<YYYY-MM>.md` and note which date the new entry replaces. Archive closed-task decisions and run-state lines; ask Kris if a decision may still bind. Sweep before other work if decisions exceed 80 entries or 10 KB, or run-state exceeds 16 KB.
- Each turn, read the session index and each body's `For the coordinator` and `Changed paths`. Transfer decisions to decisions.md. Commit named pending paths only (`Changed paths` if closed, `Ready to commit` if open), respecting Kris's held paths. Once all listed paths are committed or Kris says to skip them, move the closed session verbatim to `.orchestration/audit/run-state-archive/`. On a name clash add a `YYYY-MM-DD` suffix; if it also exists, ask. Never overwrite.

## Standing rules

- Read `AGENTS.md` and its applicable path-scoped rules. Use these continuity records instead of `session-handoff`.
- Main checkout: the coordinator commits approved, named paths with `jj commit <paths>`, never Git commits. Plain Git task worktrees follow their task briefs and commit only when authorised there. Do not push, merge, rebase or reset.
- Test from the checkout being verified with `npm test`.
