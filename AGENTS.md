<!-- yukl:doc-status -->
# Legitimate Power: Repository Constitution

This repository is governed by the Yukl Power Harness. It maps French & Raven's bases of power and Yukl's influence tactics onto the Orca Agentic SDLC. Your cognitive instruction budget is limited; follow this progressive-disclosure routing.

## 1. Architectural Boundaries (Non-Negotiable)
<!-- status: planned -->
- **Tandem Concurrency:** You operate in an isolated Git worktree. Before mutating shared dependencies (e.g., `npm install`), acquire an advisory lock in `.orchestration/locks/`.
- **Zero-Trust Execution:** You do not hold the Legitimate Power to merge your own code. Hand all implementations to the Auditor through a Rational Persuasion contract.
The contract handoff is enforced by `yukl verify`; the isolated worktree and the advisory lock are working conventions, not covered by a test.

## 2. Progressive Disclosure (Information Power)
<!-- status: implemented tests=tests/rules.test.js#CLAUDE.md section 2 routes every rule file (V-1) -->
Do NOT guess conventions. Rely on path-scoped rules injected into your context:
- If modifying `src/api/**` -> adhere to `.claude/rules/drafter-api.md`.
- If modifying `src/ui/**` -> adhere to `.claude/rules/drafter-ui.md`.
- If auditing an implementation -> adhere to `.claude/rules/auditor.md`.
- If modifying `docs/SDLC_PLAN.md` -> adhere to `.claude/rules/plan-drafter.md`.
- If auditing a plan -> adhere to `.claude/rules/independent-auditor.md`.

## 3. Rational Persuasion (The Contract)
<!-- status: implemented tests=tests/yukl.test.js#verify passes a known-good contract with allowlisted commands -->
Before concluding a task, you MUST write your empirical proof to `.orchestration/contracts/<task_id>.json`.
Provide:
1. The terminal command used to verify the code (e.g., test runner, AST check).
2. The expected exit code (must be `0`).
3. The scope of files touched.

## 4. Commands
<!-- status: background -->
- Build: `npm run build`
- Test: `npm run test`
- Format: `npx @biomejs/biome format --write .`
- jj details: on conflict markers in the main checkout run `jj undo` or `jj abandon`, never resolve by hand; check `jj status` before any destructive operation; jj picks up git's commits on its next command (tri-45 spike 2026-10-06, tri-e09 spike 2026-11-15).

Failure to adhere would trigger process termination and `git worktree remove`; this enforcement loop is planned, not yet implemented.

## 5. Architecture
<!-- status: background -->
The architecture is described in `docs/YUKL_ARCHITECTURE.md` and decision records are indexed in `docs/adr/README.md`.

## 6. Start words
<!-- status: background -->
For `continue`, `continue coordinator`, `continue <subject>` or a new Kris brief, read [`.orchestration/START.md`](.orchestration/START.md) only in `C:/Users/kjeld/orca/projects/yukls-power-harness`. In a task worktree, continue that worktree's own task and never follow `START.md`.
