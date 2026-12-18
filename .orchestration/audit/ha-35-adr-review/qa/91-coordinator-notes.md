# Coordinator notes: ha-35-adr-review

Author of the reviewed text: Claude (Opus 5.5), both the 2026-11-05 draft and the 2026-12-17 revision.

## What is under review

ADR 001, status Proposed, not yet committed in the main checkout. `10-adr-001.md` is a byte-identical copy of the current text. `12-adr-001-previous.md` is the 2026-11-05 draft and `13-adr-narrowing.diff` the change between them.

## Why it changed

On 2026-12-17 the owner chose "authority only": Yukl defines who may command whom, approve and merge, and with what proof. Which agent or model takes which role (routing) stays with the user's own setup; for the owner that is orca-setup's routing file. This matches the earlier orca-setup decision in `20-orca-setup-decision-excerpt.md`.

## Judgement call to test

The revision counts the path a change must take to merge (intent scope, contract, independent audit, human merge) as authority, not routing. If that reading is wrong, the Confirmation section loses its point.

## Out of scope (do not re-report)

- The lifecycle engine's internals; the ADR shelves it.
- Whether `lifecycle.runtimes` is dropped or kept as engine configuration: a separate, open decision.
- The owner's bypass on `main`: already listed as Open in the ADR.
- Two known Windows test failures (G1, G2 in `tests/init.test.js`): unrelated to this text.
