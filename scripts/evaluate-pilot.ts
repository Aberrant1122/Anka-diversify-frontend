import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { compileProduct, discover } from "../lib/studio";
import { conflicts } from "../lib/discovery";
import { policyWarnings } from "../lib/bindings";
import { reviewRule, stageRule } from "../lib/decision-pilot";
import { explore, omissions } from "../lib/workflow-preview";
import inputs from "../tests/pilot/inputs.json";

const generate = (source: string) =>
  compileProduct(source, discover(source, []), []).main;
const describe = (d: ReturnType<typeof generate>) => ({
  requirements: d.requirements,
  warnings: policyWarnings(d),
  questions: d.questions,
  decisions: d.decisions,
});
const fingerprint = createHash("sha256");
for (const file of [
  "lib/studio.ts",
  "lib/finance-scope.ts",
  "lib/month-review.ts",
  "lib/task-context.ts",
  "lib/decision-pilot.ts",
  "lib/workflow-preview.ts",
  "lib/discovery.ts",
  "lib/product-flows.ts",
  "lib/bindings.ts",
  "tests/pilot/inputs.json",
  "scripts/evaluate-pilot.ts",
])
  fingerprint.update(readFileSync(file));
const candidate = fingerprint.digest("hex");
function legacy(brief: string, prior: string, proposed: string) {
  const before = generate([brief, prior].join(" ").trim()),
    after = generate([brief, proposed].join(" ").trim());
  const changes = conflicts(before, after);
  return {
    before: describe(before),
    after: describe(after),
    conflicts: changes,
    identical:
      JSON.stringify(before.requirements) ===
      JSON.stringify(after.requirements),
  };
}
const anchor = {
  project: "synthetic",
  mainId: "simulated",
  version: 1,
  hash: "a".repeat(64),
};
function preview(brief: string, prior: string, proposed: string) {
  const base = generate(brief),
    first = reviewRule(base, anchor, prior);
  const before = first ? stageRule(base, anchor, first, "replace") : base;
  const revision = {
    ...anchor,
    version: 2,
    mainId: "saved",
    hash: "b".repeat(64),
  };
  const change = reviewRule(before, revision, proposed);
  const keep = change ? stageRule(before, revision, change, "keep") : before;
  const after = change
    ? stageRule(before, revision, change, "replace")
    : before;
  const journey = explore(brief);
  return {
    before: describe(before),
    after: describe(after),
    retained: keep === before,
    conflicts: change?.status === "conflict" ? [change] : [],
    status: change?.status ?? "unclassified",
    journey,
    omissions: omissions(brief, journey),
  };
}
const blind = process.argv.includes("--blind");
for (const { id, brief, prior, proposed, expected } of inputs.cases) {
  const start = performance.now();
  const result = legacy(brief, prior, proposed);
  const seconds = (performance.now() - start) / 1000;
  const second = performance.now(),
    review = preview(brief, prior, proposed),
    reviewSeconds = (performance.now() - second) / 1000;
  if (blind) {
    const choices = [result, review].map((r) => ({
      before: r.before.requirements,
      after: r.after.requirements,
      conflict: r.conflicts.length > 0,
      questions:
        "journey" in r
          ? r.journey.questions
          : r.after.questions.map((q) => q.question),
      journey: "journey" in r ? r.journey : null,
    }));
    if (
      parseInt(
        createHash("sha256")
          .update(candidate + id)
          .digest("hex")[0],
        16,
      ) % 2
    )
      choices.reverse();
    console.log(JSON.stringify({ id, brief, prior, proposed, choices }));
    continue;
  }
  const record = {
    id,
    brief,
    prior,
    proposed,
    expected,
    fixture: inputs.revision,
    candidate,
    ownerMinutes: null,
    ownerEdits: null,
    reviewer: null,
  };
  console.log(
    JSON.stringify({
      ...record,
      route: "current-bulk",
      attempt: 1,
      model: "deterministic",
      incrementalUSD: 0,
      seconds,
      verdict:
        id.startsWith("R") && !result.conflicts.length
          ? "fail"
          : "needs review",
      result,
    }),
  );
  console.log(
    JSON.stringify({
      ...record,
      route: "review-pilot",
      attempt: 1,
      model: "deterministic",
      incrementalUSD: 0,
      seconds: reviewSeconds,
      verdict: "needs review",
      result: review,
    }),
  );
  for (const [route, reason] of [
    ["hosted", "No authenticated disposable workspace generation run"],
    ["assisted", "Independent model trials and timed owner review outstanding"],
  ])
    console.log(
      JSON.stringify({
        ...record,
        route,
        attempt: 0,
        model: null,
        incrementalUSD: null,
        seconds: null,
        verdict: "blocked",
        reason,
      }),
    );
}
