import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { compileProduct, discover } from "../lib/studio";
import { conflicts } from "../lib/discovery";
import { policyWarnings } from "../lib/bindings";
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
for (const { id, brief, prior, proposed, expected } of inputs.cases) {
  const start = performance.now();
  const result = legacy(brief, prior, proposed);
  const seconds = (performance.now() - start) / 1000;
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
      route: "local-baseline",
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
