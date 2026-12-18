import { test } from "node:test";
import assert from "node:assert/strict";
import { readJson, readYaml } from "../scripts/lib/harness.js";
import {
  validateFlowConfig,
  validateIntent,
  validateYuklConfig,
} from "../scripts/validate-config.js";
import {
  ALLOWED_AGENTS,
  validateGithubStandards,
  validateShippedFiles,
} from "../scripts/repo-checks.js";

test("flow.config.json parses and satisfies the pipeline schema", () => {
  const raw = readJson("flow.config.json");
  assert.equal(typeof raw.artifactsDir, "string");
  assert.ok(raw.pipeline.length > 0, "pipeline must not be empty");

  const { errors } = validateFlowConfig();
  assert.deepEqual(errors, []);
});

test("flow.config.json and yukl.config.json route the drafting runtime to omp and validate (task routing-omp)", () => {
  const flow = readJson("flow.config.json");
  const drafter = flow.pipeline.find((s) => s.id === "expert-power-drafter");
  assert.ok(drafter, "expert-power-drafter stage is required");
  assert.equal(drafter.agent, "omp", "the drafter stage must route to omp");

  // `yukl run` dispatches from yukl.config.json (lifecycle.runtimes),
  // not flow.config.json.
  const yukl = readJson("yukl.config.json");
  const runtimes = yukl.lifecycle?.runtimes ?? {};
  assert.equal(
    runtimes.implement?.agent,
    "omp",
    "yukl.config.json must route the implement stage to omp",
  );
  assert.equal(
    runtimes.audit?.agent,
    "antigravity",
    "yukl.config.json must leave the audit stage on antigravity",
  );
  assert.equal(
    runtimes.review?.agent,
    "antigravity",
    "yukl.config.json must leave the review stage on antigravity",
  );

  assert.ok(ALLOWED_AGENTS.includes("omp"), "omp must be an allowed agent");

  assert.deepEqual(validateFlowConfig().errors, []);
});

test("yukl.config.json accepts shipped runtime agents and rejects an unknown agent", () => {
  assert.deepEqual(validateYuklConfig().errors, []);

  const config = readJson("yukl.config.json");
  config.lifecycle.runtimes.audit.agent = "unknown-agent";
  assert.deepEqual(validateYuklConfig(config).errors, [
    `yukl.config.json: lifecycle.runtimes.audit.agent "unknown-agent" is not in ${ALLOWED_AGENTS.join(", ")}`,
  ]);
});

test("flow.config.json drafter writes the standardised contract path", () => {
  const raw = readJson("flow.config.json");
  const drafter = raw.pipeline.find((s) => s.id === "expert-power-drafter");
  assert.ok(drafter, "expert-power-drafter stage is required");
  assert.equal(drafter.writes, ".orchestration/contracts/<task_id>.json");
});

test("flow.config.json auditor gate is explicitly declared (IC-5)", () => {
  const raw = readJson("flow.config.json");
  const auditor = raw.pipeline.find((s) => s.id === "coercive-power-auditor");
  assert.ok(auditor, "coercive-power-auditor stage is required");
  assert.equal(typeof auditor.gate, "boolean");
});

test(".yukl-intent.yml parses and contains no placeholder text (IC-10)", () => {
  const doc = readYaml(".yukl-intent.yml");
  assert.ok(doc.intent, "intent block is required");
  assert.ok(doc.rational_persuasion.empirical_proof.length > 0);

  const { errors } = validateIntent();
  assert.deepEqual(errors, []);
});

test("GitHub community-health files are present", () => {
  const { errors } = validateGithubStandards();
  assert.deepEqual(errors, []);
});

test("shipped files contain no template placeholders (V-4)", () => {
  const { errors } = validateShippedFiles();
  assert.deepEqual(errors, []);
});
