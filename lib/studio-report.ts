import type {
  MainDocument,
  ImplementationArchitectureDocument,
} from "./workspace-api";
export function documentText(
  main: MainDocument,
  design: ImplementationArchitectureDocument,
  gaps: string[],
  audit: string[],
) {
  const named = (items: MainDocument["features"]) =>
    items.map((x) => x.id + " · " + x.description);
  return [
    [
      "Product specification",
      main.purpose,
      ...(main.brief !== main.purpose ? [main.brief] : []),
    ],
    ["Features and roles", ...named(main.features)],
    ["User journeys and recovery", ...named(main.journeys)],
    [
      "Requirements and acceptance",
      ...main.requirements.flatMap((r) => [
        r.id + " · " + r.description,
        ...named(r.acceptanceCriteria).map((x) => "  " + x),
      ]),
    ],
    ["Rules and boundaries", ...main.constraints, ...main.exclusions],
    ["Recorded decisions", ...named(main.decisions)],
    ["Sources supplied for review", ...main.legacySources],
    [
      "Open questions",
      ...main.questions.map(
        (q) => (q.blocking ? "Blocking · " : "") + q.question,
      ),
      ...gaps,
    ],
    [
      "Proposed architecture",
      design.overview,
      ...named(design.components),
      ...design.interfaces,
      ...design.dataMigrations,
      ...design.security,
      ...design.operations,
      ...design.repositories.map((r) => r.id + " @ " + r.baseline),
      ...design.units.flatMap((u) => [
        u.id +
          " · " +
          u.repositoryId +
          " · " +
          u.files.map((f) => f.path).join(", "),
        ...u.checks.map((c) => c.criterionId + " · presence only · " + c.path),
      ]),
      ...design.questions.map((q) => q.question),
    ],
    ["Current project audit", ...audit],
    [
      "Codex delivery plan · no execution authority",
      "1. Inspect the pinned source. Resolve blocking questions and compare reuse, configuration, integration and custom work. Confirm file scope and release owner.",
      "2. Establish permissions and data contracts. Rehearse migrations and rollback on synthetic records.",
      ...main.requirements.map(
        (r) =>
          "Implement " +
          r.id +
          " with regression checks for " +
          r.acceptanceCriteria.map((c) => c.id).join(", ") +
          ". Capture actual and expected results.",
      ),
      "3. Test cross-role handoffs, stale versions, retries and mobile layouts. Run the full existing suite against the proposed revision.",
      "4. Verify the deployed revision and smoke checks. Restore the prior release on regression. Record user acceptance separately.",
    ],
  ]
    .map(
      ([title, ...items]) =>
        title + "\n" + (items.join("\n") || "None recorded"),
    )
    .join("\n\n");
}
export const researchPrompt =
  "Use public vendor documentation to compare two relevant software products. Use synthetic examples only. For each workflow, identify the differentiator and weigh reuse, configuration, integration and custom development by delivery time, ongoing cost, team effort, dependencies and rework. Flag unknowns. Return one line per observation using Product | HTTPS URL | YYYY-MM-DD | observed behavior | recommendation and trade-offs. Do not invent evidence.";
