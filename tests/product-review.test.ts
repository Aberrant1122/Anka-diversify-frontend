import { test } from "node:test";
import assert from "node:assert/strict";
import {
  plan,
  flows,
  propose,
  impact,
  stepForward,
  projectGaps,
} from "../lib/product-review";
import { hydratedWorkspaceFixture } from "./workspace-hydration-fixture";
test("discovery covers dependencies even for one-line requests", () => {
  assert.deepEqual(
    plan("Add a dialer")
      .slice(0, 2)
      .map((f) => f.id),
    ["voice", "incoming"],
  );
  assert.ok(plan("schedule newsletter").some((f) => f.id === "reply"));
  assert.ok(plan("custom dashboard").length);
});
test("a proposal preserves all other requirements and the input, rejects duplicates", () => {
  const prior = hydratedWorkspaceFixture().currentMain().content,
    before = JSON.stringify(prior);
  const next = propose(
    prior,
    "keep local edits",
    "Set up calls",
    flows[0],
    "Agent",
    "Review with manager",
    "One check",
    [],
  );
  assert.equal(JSON.stringify(prior), before);
  assert.ok(next.brief.startsWith("keep local edits"));
  assert.equal(next.requirements.length, prior.requirements.length + 1);
  assert.throws(() =>
    propose(
      next,
      next.brief,
      "Set up calls",
      flows[0],
      "Agent",
      "Review with manager",
      "One check",
      [],
    ),
  );
});
test("impact stays scoped to the repository and follows dependent units", () => {
  const view = hydratedWorkspaceFixture().workspace();
  const arch = hydratedWorkspaceFixture().currentArchitecture().content;
  const unit = (id: string, repositoryId: string, dependsOn: string[]) => ({
    id,
    repositoryId,
    dependsOn,
    title: id,
    requirementIds: [],
    files: [{ action: "modify" as const, path: "src/one.ts" }],
    checks: [
      {
        id: "K",
        type: "contains" as const,
        path: "src/one.ts",
        expected: "ok",
        criterionId: "AC-" + id,
      },
    ],
  });
  const report = impact(
    {
      repositoryId: view.repositories[0].id,
      base: "b".repeat(40),
      head: "a".repeat(40),
      comparison: "ahead",
      paths: ["src/one.ts"],
      partial: false,
      reviewPartial: true,
      observedAt: "",
      changed: ["src/one.ts", "new.ts"],
      reviews: [{ number: 7, paths: ["new.ts"] }],
    },
    {
      ...arch,
      units: [
        unit("ONE", "repo", []),
        unit("TWO", "other", ["ONE"]),
        unit("THREE", "other", []),
      ],
    },
  );
  assert.deepEqual(report.criteria, ["AC-ONE", "AC-TWO"]);
  assert.deepEqual(report.untracked, ["new.ts"]);
  assert.equal(report.overlaps[0].number, 7);
  assert.ok(report.warnings.length);
});
test("manual recovery and blocked states never imply completion", () => {
  assert.equal(stepForward(1, "Blocked"), -1);
  assert.equal(stepForward(-1, "Blocked"), 0);
  assert.equal(stepForward(0, "Empty"), -1);
  assert.equal(stepForward(-1, "Interrupted"), 1);
  assert.equal(stepForward(2, "Standard"), 3);
});
test("all workflow references resolve and cross-product discovery flags permissions", () => {
  for (const flow of flows)
    for (const id of flow.dependencies)
      assert.ok(flows.find((x) => x.id === id));
  const view = hydratedWorkspaceFixture().workspace();
  const findings = projectGaps(view, "dialer", flows[0]).join(" ");
  assert.match(findings, /unauthorized/);
  assert.match(findings, /voicemail/);
  assert.match(findings, /Resolve Main/);
});
test("a new specification has unique test IDs and does not auto approve", () => {
  const main = propose(
    null,
    "",
    "Route calls",
    flows[0],
    "Agent",
    "Keep missed calls",
    "One task",
    [],
  );
  assert.equal(main.decisions.length, 0);
  assert.equal(
    new Set(main.requirements[0].acceptanceCriteria.map((x) => x.id)).size,
    4,
  );
});
test("only selected, related checks become draft criteria", () => {
  const change = propose(
    null,
    "",
    "New line",
    flows[0],
    "Agent",
    "Keep the callback",
    "One entry",
    [],
    ["incoming", "incoming", "attendance"],
  );
  const checks = change.requirements[0].acceptanceCriteria;
  assert.equal(checks.length, 5);
  assert.match(checks[4].description, /voicemail/);
});
