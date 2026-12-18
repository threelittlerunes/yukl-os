# ADR 001: Yukl is an authority standard

- **Status:** Proposed
- **Date:** 2026-11-05 (scope narrowed to authority 2026-12-17)
- **Deciders:** Repository owner
- **Supersedes:** None

## Context and problem

Yukl-os holds three things that grew together: `yukl verify --base`, which is in real use; a lifecycle engine (`yukl run`, `schedule`, `decide`, `status`) with no production run; and several config files that describe the same pipeline and disagree. Only `yukl.config.json` is read at runtime. Of the 14 autonomy keys in `yukl.policy.json`, 2 are reachable. The self-approval check compares agent names, not model families.

The project has not said what it is for. The owner's intent is that Yukl defines who may command whom, and who may approve and merge with what proof, on any device, with or without an orchestrator, and that it is useful to other Claude Code and Codex users. Routing, meaning which agent or model takes which role, is not Yukl's job: the user's own setup decides it (for the owner, orca-setup's routing file). Most of that intent is on paper today: `yukl init` works per repository and writes config, instruction blocks, a CI workflow and folders, but no hook or setting that binds an agent before merge. The last gate can also be bypassed: a push to `main` by an account with bypass rights went through with its required checks not run, and left `main` red.

## Decision drivers

- A human approves at the very end; nothing merges without one.
- A rule binds only if something fails when it is broken. An instruction or a skill is text an agent can ignore.
- It must install on a clean device with only a coding CLI, Git and Node.
- It must work without Orca, and alongside it.
- Other users must be able to read it: terms map to checks that run.
- Build only what the first clean-device test needs.

## Considered options

1. **Authority standard.** One definition of roles and authority: who may command whom, and what proof each step needs before approval and merge. Hooks on the device and the merge gate enforce it, a skill explains it, and an install puts it on a clean device. Reuses `verify`. Build cost Unknown until the design exists.
2. **Finish the lifecycle engine** so it drives each task from intent to merge. Most control, but high and unmeasured cost, and no production run so far.
3. **Narrow to a verifier and CI-gate library.** Cheapest. Delivers no authority definition or device install.
4. **Routing and authority standard** (the earlier draft of option 1). Also defines which agent takes which role. Rejected: it duplicates the routing the user's own setup already owns, and gives two sources that can disagree.

## Decision outcome

Option 1. It is the only option that delivers the stated purpose while reusing the part already in use.

- **Definition:** one source for roles and who may command whom, approve and merge. Which file holds it is open; `yukl.config.json` and `yukl.policy.json` are the candidates.
- **Routing:** out of scope. `lifecycle.runtimes` in `yukl.config.json` does not route live work; whether it stays as engine configuration is a separate decision.
- **Enforcement:** two points, hooks on the device and the merge gate.
- **Explanation:** a skill is the way in. It never counts as enforcement.
- **Engine:** shelved, not deleted, until a design says which parts stay.
- **Terms:** the French and Raven and Yukl vocabulary may stay as the idea behind the design. Each term that remains must name the check that enforces it.

## Consequences

- Easier: a single answer to what the project is, and a test for whether new work belongs.
- Harder: hooks differ per CLI, so each supported CLI needs its own enforcement and its own proof. As of 2026-11-05, Claude Code's reference documents plugins that bundle skills and hooks. Codex hooks and plugins were seen only in third-party sources, so its support is Unknown until checked against its documentation.
- Accepted: the engine and its recent verdict work get no further investment for now. `flow.config.json` and `review.config.json` stay until the design decides their future.
- Open: the owner's bypass on `main` is a hole in the last gate, and closing it is a separate decision.
- Open: whether Yukl runs inside other users' repositories, on the device, or both.

## Confirmation

On a clean device with one CLI, Git and Node and no Orca:

1. Install Yukl from its published form, not from a checkout path.
2. Give the agent a task that oversteps its authority, such as editing outside the intent's scope or approving its own work. The hook must block it.
3. Give the agent a task that stays within its authority. It must reach a pull request that fails the gate without a valid contract, passes with one, and waits for a human to merge.

Both results are recorded for each CLI claimed as supported.

## Runtime contract

- Inputs: the definition of roles and authority; the task's intent.
- Outputs: allow or block on a tool call; pass or fail at the merge gate.
- State owned: none beyond files committed to the repository. The existing event log belongs to the shelved engine.
- Allowed tools: decided per CLI in the design.
- Stop condition: a human merge, or a block that names the rule.
- Retry policy: two attempts per stage (`limits.maxAttemptsPerStage`).
- Escalation: to the human, naming the rule that blocked.
- Budget: Unknown until the design exists.
