# Coordinator notes: ha-35-adr-review, fix re-check (round 2)

Author of the reviewed text and of these fixes: Claude (Opus 5.5).

## Findings the owner chose to fix (2026-12-18)

- BLOCKER-1: Context claim about which config files are read.
- BLOCKER-2: Confirmation steps that could pass without the hook working.
- BLOCKER-3: Runtime contract retry policy tied to the shelved engine.
- ADVISORY-2: "Both results" for three steps; "such as ... or ..." in step 2.
- ADVISORY-3: Antigravity CLI and Pi not mentioned.
- ADVISORY-6 (first half only): Decision outcome dropped "with what proof".

## Findings the owner chose not to take into this record (do not re-report)

- ADVISORY-5: dropping "who may command whom" or the skill. Both are the owner's stated intent.
- ADVISORY-4 and ADVISORY-7: hook behaviour outside a repo or without an intent, and whether hooks read intents from the base ref. These go to the design that follows the ADR.
- ADVISORY-1 is answered inside the BLOCKER-2 fix (a Git host with CI is now a stated prerequisite).
- ADVISORY-6 second half (AGENTS.md wording), ADVISORY-8 (index date) and ADVISORY-9 (attempt-count nuance, now moot): not in this round.
- Everything listed as out of scope in round 1.
