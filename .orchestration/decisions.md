# Decisions: yukls-power-harness

## Decisions

- 2026-12-17: rebase the main checkout's uncommitted changes onto local `main` (`f224631`) and initialise `run-state.md` (Kris: "1"). Lifetime: done once.
- 2026-12-18: clear PR #67's contract gate the normal route: intent PR for ha-35 (Kris merges), then a contract commit on #67 (Kris: "1"). Lifetime: until #67 merges.
- 2026-12-18: push local `main` (`f224631`, `454451a`) as branch `chore/ha-35-adr-review` and open a PR into `main` (Kris: "y"). Merge not covered. Lifetime: done once.
- 2026-12-18: ADR 001 accepted with advisory R2-1 ("or with an invalid one") added; commit ADR, index row, AGENTS.md jj line, decisions.md and the ha-35 review evidence to local `main` (Kris: "1"). Push not approved. Lifetime: standing (ADR 001 Accepted).
- 2026-12-18: fix ADR 001's 3 review blockers plus advisories 2, 3 and 6, then a fix-only re-check on the same model (Kris: "1"). Not taken into the ADR: dropping "who may command whom" or the skill; hook behaviour outside a repo and base-ref trust go to the design. Lifetime: until the re-check is read.
- 2026-12-17: ADR 001 (authority only) gets an Antigravity review before Kris accepts it (Kris: "have agy review"). Lifetime: until that review is read.
- 2026-12-17: Yukl defines authority only, not routing; agent and model routing stays in orca-setup `routing.md`; ADR 001 is revised in place to match (Kris: "1" to Step 0 Option 1). Lifetime: until ADR 001 is accepted or superseded. Replaces the "roles, routes" scope of the 2026-11-05 entry below.
- 2026-11-05 (carried from `.internal/harness-alignment-plan.md` section 13): Yukl is a routing and authority standard; engine shelved, not deleted; first step is a written decision record with a clean-device test. Lifetime: until ADR 001 is accepted or superseded.
