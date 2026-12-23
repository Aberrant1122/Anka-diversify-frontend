import type {
  ImplementationArchitectureDocument as Design,
  MainDocument,
  Unit,
} from "./workspace-api";
import type { Inventory } from "./product-review";
import { checkPath } from "./inspection";
import { details } from "./discovery";

// A binding declares the exact source path and a static test assertion for one criterion.
// It never accepts an executable command or treats a matching string as a passing test.
export function bindReview(
  main: MainDocument,
  design: Design,
  reports: Inventory[],
  mapping: string,
): Design {
  if (!mapping.trim()) return design;
  if (design.sourceMain.hash === "unbound" || !design.sourceMain.id)
    throw Error("Save Main before binding a repository.");
  if (mapping.length > 60000)
    throw Error("Split this work into smaller revisions.");
  const units: Unit[] = [];
  const seen = new Set<string>();
  const byId = new Map(main.requirements.map((r) => [r.id, r]));
  for (const row of mapping.trim().split(/\r?\n/)) {
    const [criterion, repo, baseline, file, test, assertion, ...extra] = row
      .split("|")
      .map((x) => x.trim());
    const req = main.requirements.find((r) =>
      r.acceptanceCriteria.some((c) => c.id === criterion),
    );
    if (
      !req ||
      seen.has(criterion) ||
      !assertion ||
      assertion.length > 300 ||
      extra.length
    )
      throw Error(
        "Each line needs a unique current criterion, repository, full revision, source, test and assertion.",
      );
    seen.add(criterion);
    const inventory = reports.find((r) => r.repositoryId === repo);
    if (
      !inventory ||
      inventory.partial ||
      inventory.reviewPartial ||
      inventory.head !== baseline ||
      inventory.base !== baseline ||
      inventory.comparison !== "same" ||
      !design.repositories.some((x) => x.id === repo && x.baseline === baseline)
    )
      throw Error(
        "Inspect a complete repository at the exact indexed revision before binding.",
      );
    for (const path of [file, test]) {
      checkPath(path);
      if (!inventory.paths.includes(path) || !/^[a-z0-9_./-]+$/i.test(path))
        throw Error("Select existing safe paths from the pinned inventory.");
    }
    if (
      inventory.reviews.some(
        (r) => r.paths.includes(file) || r.paths.includes(test),
      )
    )
      throw Error(
        "An open review touches the selected files. Reconcile the overlap and inspect again.",
      );
    if (
      test.toLowerCase() === file.toLowerCase() ||
      !/(?:^|[./_-])(?:tests?|specs?)(?:[./_-]|$)|(?:Test|Spec)s?\.|__(?:tests|specs)__\//.test(
        test,
      )
    )
      throw Error("Provide a separate test path.");
    const id = "UNIT-" + req.id;
    let unit = units.find((x) => x.id === id);
    if (!unit) {
      unit = {
        id,
        title: req.description.slice(0, 160),
        repositoryId: repo,
        requirementIds: [req.id],
        dependsOn: [],
        files: [],
        checks: [],
      };
      units.push(unit);
    }
    if (unit.repositoryId !== repo)
      throw Error("Split cross-repository requirements before binding.");
    for (const path of [file, test])
      if (!unit.files.some((x) => x.path === path))
        unit.files.push({ path, action: "modify" });
    unit.checks.push({
      id: "CHECK-" + criterion,
      criterionId: criterion,
      type: "contains",
      path: test,
      expected: assertion,
    });
  }
  for (const unit of units) {
    const req = byId.get(unit.requirementIds[0])!;
    if (req.acceptanceCriteria.some((x) => !seen.has(x.id)))
      throw Error("Map all criteria for " + req.id + ".");
    const depends = details(req.id)?.dependencies ?? [];
    unit.dependsOn = depends
      .map((d) => "UNIT-REQ-DV-" + d.toUpperCase())
      .filter((d) => units.some((u) => u.id === d));
  }
  return {
    ...design,
    units,
    operations: [
      ...design.operations,
      "Static assertions are presence checks only. Capture behavioral test results separately.",
    ],
  };
}
export function policyWarnings(main: MainDocument) {
  const policies = main.decisions
    .map((d) => d.description)
    .concat(main.exclusions);
  const checks: [RegExp, RegExp, string][] = [
    [
      /manual|never.*inactiv/i,
      /\b(?:auto(?:matic(?:ally)?)?|scheduled)\b.{0,35}\binactiv/i,
      "Manual inactivity policy",
    ],
    [
      /appointment.only|trainees? (?:can|may) only/i,
      /trainees?.{0,30}(?:may|can|allow).*?(?:close|proposal|pricing)/i,
      "Restricted trainee",
    ],
    [
      /notes.only|only notes/i,
      /(?:replace|overwrite|update).{0,24}(?:phone|owner|email)/i,
      "Notes-only import",
    ],
    [
      /no (?:external )?(?:sending|sends)|sending (?:disabled|off)/i,
      /send (?:live|external|now|immediately)/i,
      "External sending disabled",
    ],
  ];
  return checks.flatMap(([policy, trigger, label]) =>
    policies.some((x) => policy.test(x))
      ? main.requirements
          .filter((r) =>
            trigger.test(
              [
                r.description,
                ...r.acceptanceCriteria.map((c) => c.description),
              ].join(" "),
            ),
          )
          .map(
            (r) =>
              label +
              " · review " +
              r.id +
              " against saved decisions before approval.",
          )
      : [],
  );
}
