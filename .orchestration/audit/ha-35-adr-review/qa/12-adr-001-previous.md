# ADR 001: Yukl is a routing and authority standard

- **Status:** Proposed
- **Date:** 2026-11-05
- **Deciders:** Repository owner
- **Supersedes:** None

## Context and problem

Yukl-os holds three things that grew together: `yukl verify --base`, which is in real use; a lifecycle engine (`yukl run`, `schedule`, `decide`, `status`) with no production run; and several config files that describe the same pipeline and disagree. Only `yukl.config.json` is read at runtime. Of the 14 autonomy keys in `yukl.policy.json`, 2 are reachable. The self-approval check compares agent names, not model families.

The project has not said what it is for. The owner's intent is that Yukl defines who may command whom and which route code must take, on any device, with or without an orchestrator, and that it is useful to other Claude Code and Codex users. Most of that intent is on paper today: `yukl init` works per repository and writes config, instruction blocks, a CI workflow and folders, but no hook or setting that binds an agent before merge. The last gate can also be bypassed: a push to `main` by an account with bypass rights went through with its required checks not run, and left `main` red.

## Decision drivers

- A human approves at the very end; nothing merges without one.
- A rule binds only if something fails when it is broken. An instruction or a skill is text an agent can ignore.
- It must install on a clean device with only a coding CLI, Git and Node.
- It must work without Orca, and alongside it.
- Other users must be able to read it: terms map to checks that run.
- Build only what the first clean-device test needs.

## Considered options

1. **Routing and authority standard.** One definition of roles, routes and authority. Hooks on the device and the merge gate enforce it, a skill explains it, and an install puts it on a clean device. Reuses `verify`. Build cost Unknown until the design exists.
2. **Finish the lifecycle engine** so it drives the route. Most control, but high and unmeasured cost, and no production run so far.
3. **Narrow to a verifier and CI-gate library.** Cheapest. Delivers no routing, authority or device install.

## Decision outcome

Option 1. It is the only option that delivers the stated purpose while reusing the part already in use.

- **Definition:** one source for roles, routes and who may command whom. Which file holds it is open; `yukl.config.json` and `yukl.policy.json` are the candidates.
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
2. Give the agent a task that breaks the route, such as editing outside the intent's scope or approving its own work. The hook must block it.
3. Give the agent a task that follows the route. It must reach a pull request that fails the gate without a valid contract, passes with one, and waits for a human to merge.

Both results are recorded for each CLI claimed as supported.

## Runtime contract

- Inputs: the definition of roles, routes and authority; the task's intent.
- Outputs: allow or block on a tool call; pass or fail at the merge gate.
- State owned: none beyond files committed to the repository. The existing event log belongs to the shelved engine.
- Allowed tools: decided per CLI in the design.
- Stop condition: a human merge, or a block that names the rule.
- Retry policy: two attempts per stage (`limits.maxAttemptsPerStage`).
- Escalation: to the human, naming the rule that blocked.
- Budget: Unknown until the design exists.
