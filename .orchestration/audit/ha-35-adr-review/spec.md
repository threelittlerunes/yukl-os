You are the independent design reviewer for task ha-35-adr-review in the yukl-os repo (yukls-power-harness). The reviewed work is a decision record written by a Claude model.

HARD RULES (evidence-in, verdict-out):
- Do NOT run any shell command except the final worker_done send. Read files only with your built-in file viewer.
- Do NOT create, edit or delete any file, except writing your verdict to .audit/92-qa-verdict.md with your file-edit tool.
- If you need something not provided, list it as a gap; do not fetch it.

Open exactly these files (the workspace is checked out at f224631):
- .audit/10-adr-001.md (the decision record under review)
- .audit/11-adr-index.md
- .audit/12-adr-001-previous.md (the earlier draft)
- .audit/13-adr-narrowing.diff (earlier draft to current text)
- .audit/20-orca-setup-decision-excerpt.md (the owner's earlier decision in another repo)
- .audit/91-coordinator-notes.md (context, the judgement call to test, out-of-scope items: do not re-report them)
- yukl.config.json
- yukl.policy.json
- AGENTS.md
- scripts/lifecycle/engine.js and scripts/lifecycle/stages.js (only for the self-approval claim in question 2)
You may also open any other source file by exact path.

Answer each question with a verdict AND file:line evidence (a bare yes does not count):
1. Scope: does every section of .audit/10-adr-001.md keep Yukl to authority only, as .audit/20-orca-setup-decision-excerpt.md and .audit/91-coordinator-notes.md describe? Name any line that still assigns Yukl routing (which agent or model takes which role). Then judge the call in .audit/91-coordinator-notes.md: is the path to merge (intent scope, contract, independent audit, human merge) authority or routing? Label this answer judgement and give your reasons.
2. Facts: check each factual claim in the Context section against the named files: only yukl.config.json is read at runtime; 14 autonomy keys in yukl.policy.json, of which 2 are reachable; the self-approval check compares agent names, not model families; the retry policy cites limits.maxAttemptsPerStage with 2 attempts. Mark each claim confirmed, contradicted or not checkable from the files you were given.
3. Confirmation: would the clean-device test in the Confirmation section fail if the decision were not implemented? For each step, name the wrong behaviour it catches. Is there a known-bad leg and a known-good leg, and is every pass or fail condition something a machine can check?
4. Where it runs: for each enforcement point the record names (device hooks, merge gate), can it be carried out as written in the main checkout, in an Orca task worktree (plain git, no .jj) and outside a repo, and in each tool that would load it (Claude Code, Antigravity CLI, Pi, native Codex CLI)? Name any that cannot, or that the record leaves undecided without saying so.
5. Consistency: does anything in the record conflict with AGENTS.md, yukl.config.json or yukl.policy.json as they stand, or with itself (for example Decision outcome against Runtime contract)?
6. Structure: does the record commit to anything that no decision driver needs (an option, file, layer or promise)? For each, give the driver, the cost and the smallest change.
7. Missing: what would a reader adopting Yukl need from this record that it does not give? Only gaps that block adoption or the Confirmation test, not new features.

Write the full verdict to .audit/92-qa-verdict.md: first line "Model: <provider/model you run on>"; verdict PASS or FAIL; answers with evidence; findings classified strictly as BLOCKER (a wrong fact, a scope contradiction, or a Confirmation step that cannot fail; causes FAIL) or ADVISORY (does not cause FAIL), each with file:line and a concrete failure scenario; a line "TOOLS USED:". No cosmetic-only comments: wording is a finding only when it changes what the record decides or what a reader would do.
Deliver by reference: send worker_done with a one-line body "QA PASS" or "QA FAIL", the matching --outcome, and --report-path set to the absolute path of .audit/92-qa-verdict.md. Never put verdict text or backticks in the body.
