import { flows, type Flow } from "./product-flows";
import type {
  ArchitectureDocument,
  MainDocument,
  WorkspaceView,
} from "./workspace-api";
import { maintenance } from "./workflow-library";
import { serverEditor } from "./workspace-drafts";
export { flows };
export interface Inventory {
  repositoryId: string;
  head: string;
  base: string | null;
  observedAt: string;
  paths: string[];
  changed: string[];
  partial: boolean;
  comparison: string;
  reviewPartial: boolean;
  reviews: { number: number; paths: string[] }[];
}
export function handoffChecks(text: string, selected?: Flow) {
  const checks: string[] = [];
  for (const f of flows) {
    if (
      !["intake", "delivery"].includes(f.id) ||
      !(selected?.id === f.id || f.keywords.test(text))
    )
      continue;
    checks.push(
      f.outcome,
      f.id === "intake"
        ? "Keep the source, service, timeline, message and existing owner. A rejected submission is visible to the manager with a reason. Retry by submission ID. Separate requests from the same person remain separate."
        : "A rejected handoff returns to its closer with a reason. Keep the original request and retry only in the correct business. An unqualified lead cannot count as revenue.",
    );
  }
  return checks;
}
export function plan(text: string) {
  const direct = flows.filter(
    (f) => f.id !== "custom" && f.keywords.test(text),
  );
  if (!direct.length) direct.push(flows[flows.length - 1]);
  // Lead capture and delivery must stay visible even if the goal also matches a channel.
  direct.sort(
    (a, b) =>
      Number(["intake", "delivery"].includes(b.id)) -
      Number(["intake", "delivery"].includes(a.id)),
  );
  return [
    ...new Set([
      ...direct,
      ...direct.flatMap((f) =>
        f.dependencies.map((id) => flows.find((x) => x.id === id)!),
      ),
    ]),
  ];
}
const words = (s: string) =>
  new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g) || []);
const overlap = (a: Set<string>, b: Set<string>) =>
  [...a].filter((w) => b.has(w)).length /
  Math.max(1, new Set([...a, ...b]).size);
export function projectGaps(view: WorkspaceView, goal: string, flow: Flow) {
  const m = maintenance(view),
    { main, architecture } = serverEditor(view).editor;
  const needs = main?.requirements || [],
    items: string[] = [];
  if (!main) items.push("No saved specification. Start a Main draft.");
  if (!m.linked) items.push("Link Architecture to the saved Main version.");
  if (!m.approved) items.push("No matching implementation approval on file.");
  m.blockers.forEach((b) => items.push(b.id + " · " + b.question));
  m.drift.forEach((d) => items.push(d.name + " · " + d.reason));
  if (m.invalidated.length)
    items.push("Recheck changed units " + m.invalidated.join(", "));
  if (m.unmapped.length)
    items.push("Missing checks for " + m.unmapped.map((c) => c.id).join(", "));
  const direct = needs.filter(
    (r) => flow.id !== "custom" && flow.keywords.test(r.description),
  );
  const criteria = direct
    .flatMap((r) => r.acceptanceCriteria.map((c) => c.description))
    .join(" ");
  for (const check of handoffChecks(goal, flow))
    if (!criteria.includes(check)) items.push("Check handoff · " + check);
  if (!direct.length)
    items.push(
      "No matching requirement found by keyword. Check existing scope.",
    );
  if (
    !/denied|permission|unauthori|access|restricted|forbidden|cannot/i.test(
      criteria,
    )
  )
    items.push("Test an unauthorized role.");
  if (!/retry|recover|resume|unavailable|timeout|restore/i.test(criteria))
    items.push("Define recovery after interruption.");
  if (!/mobile|phone|touch/i.test(criteria))
    items.push("Check the phone journey.");
  for (const dep of flow.dependencies) {
    const d = flows.find((f) => f.id === dep)!;
    if (!needs.some((r) => d.keywords.test(r.description)))
      items.push("Check dependency · " + d.area + " / " + d.name);
  }
  const text = words(goal);
  for (const r of needs)
    if (goal.trim() && overlap(text, words(r.description)) >= 0.6)
      items.push("Possible duplicate · " + r.id);
  for (const d of [...(main?.decisions || []), ...needs]) {
    if (
      flow.id !== "custom" &&
      flow.keywords.test(d.description) &&
      /\b(never|only|disable[ds]?|cannot|must not|deny|exclude[ds]?)\b/i.test(
        d.description,
      )
    )
      items.push(
        "Check existing restriction · " + d.id + " · " + d.description,
      );
  }
  const owners = new Map<string, string>();
  for (const u of architecture?.units || [])
    for (const file of u.files) {
      const id = u.repositoryId + ":" + file.path;
      if (owners.has(id) && owners.get(id) !== u.id)
        items.push(
          "Shared file · " +
            file.path +
            " in " +
            owners.get(id) +
            " and " +
            u.id,
        );
      owners.set(id, u.id);
    }
  return items;
}
export function impact(i: Inventory, a: ArchitectureDocument | null) {
  const changed = new Set(i.changed);
  const units = (a?.units || []).filter(
    (u) => u.repositoryId === i.repositoryId,
  );
  const touched = new Set(
    units
      .filter((u) => u.files.some((f) => changed.has(f.path)))
      .map((u) => u.id),
  );
  // A dependent unit can live in a different repository.
  for (let n = 0; n < (a?.units.length || 0); n++) {
    const prior = touched.size;
    for (const u of a?.units || [])
      if (u.dependsOn.some((d) => touched.has(d))) touched.add(u.id);
    if (prior === touched.size) break;
  }
  const tracked = new Set(units.flatMap((u) => u.files.map((f) => f.path)));
  const affected = (a?.units || []).filter((u) => touched.has(u.id));
  const overlaps = i.reviews
    .map((p) => ({
      number: p.number,
      paths: p.paths.filter(
        (path) =>
          tracked.has(path) ||
          changed.has(path) ||
          i.reviews.some(
            (other) => p.number !== other.number && other.paths.includes(path),
          ),
      ),
    }))
    .filter((p) => p.paths.length);
  const baseline = a?.repositories.find(
    (r) => r.id === i.repositoryId,
  )?.baseline;
  const warnings = [
    ...(!baseline || i.base !== baseline
      ? ["Architecture and index are not aligned."]
      : []),
    ...(i.head !== i.base
      ? ["Recheck the repository baseline before handoff."]
      : []),
    ...(i.partial || !["same", "ahead"].includes(i.comparison)
      ? ["Incomplete source comparison."]
      : []),
    ...(i.reviewPartial ? ["Open review coverage is partial."] : []),
  ];
  return {
    warnings,
    overlaps,
    units: [...touched],
    criteria: [
      ...new Set(affected.flatMap((u) => u.checks.map((c) => c.criterionId))),
    ],
    untracked: i.changed.filter((p) => !tracked.has(p)),
    missing: i.partial
      ? []
      : units.flatMap((u) =>
          u.files
            .filter((f) => f.action === "modify" && !i.paths.includes(f.path))
            .map((f) => f.path),
        ),
  };
}
export function group(path: string) {
  if (/(__tests__|[/]tests?[/]|^tests?\/|[.-](test|spec)\.|test_)/i.test(path))
    return "Tests";
  if (/migration|schema|\.sql$/i.test(path)) return "Data";
  if (/auth|permission|access|role|policy/i.test(path)) return "Access";
  if (/service|route|controller|function|api\//i.test(path)) return "Services";
  if (/\.([jt]sx|vue|svelte|css)$|screens?\//i.test(path)) return "Screens";
  return "Logic";
}
export type Scenario = "Standard" | "Empty" | "Blocked" | "Interrupted";
export function stepForward(step: number, scenario: Scenario) {
  if (step === 3) return 0;
  if (step === -1) return scenario === "Interrupted" ? 1 : 0;
  if (scenario === "Empty" && step === 0) return -1;
  if (step === 1 && (scenario === "Blocked" || scenario === "Interrupted"))
    return -1;
  return step + 1;
}
export function propose(
  prior: MainDocument | null,
  brief: string,
  goal: string,
  f: Flow,
  role: string,
  answer: string,
  test: string,
  sources: string[],
  related: string[] = [],
): MainDocument {
  if (![goal, role, answer, test].every((s) => s.trim()))
    throw Error("Complete the request, decision and success check.");
  const description = goal.trim() + " · " + f.name + " · " + role;
  if (
    prior?.requirements.some(
      (r) =>
        r.description
          .toLowerCase()
          .startsWith(description.toLowerCase() + " — ") ||
        r.description.toLowerCase() === description.toLowerCase(),
    )
  )
    throw Error("Already in Main. Edit the original requirement below.");
  const id = globalThis.crypto.randomUUID().slice(0, 12).toUpperCase();
  const steps = f.actions.join(" → ");
  const proposal = [
    description,
    "Proposal for review · " + answer.trim(),
    "Recovery · " + f.exception + " " + f.recover,
    "Dependencies · " +
      f.dependencies.map((i) => flows.find((d) => d.id === i)!.name).join(", "),
    ...sources,
  ].join("\n");
  const next = [brief.trim() ? brief : "", proposal]
    .filter(Boolean)
    .join("\n\n");
  if (next.length > 100000)
    throw Error(
      "The brief is too long. Shorten it before adding this request.",
    );
  const m = prior || {
    schemaVersion: 1 as const,
    purpose: goal.trim(),
    features: [],
    journeys: [],
    constraints: [],
    exclusions: [],
    decisions: [],
    requirements: [],
    questions: [],
    legacySources: [],
  };
  const checks = [
    test.trim(),
    ...handoffChecks(goal, f),
    f.exception + " " + f.recover + ". Retry without duplicate work.",
    "An unauthorized user cannot perform this action or see restricted details.",
    "On mobile and desktop, complete the journey and recover from an empty state.",
    ...flows
      .filter((d) => f.dependencies.includes(d.id) && related.includes(d.id))
      .map((d) => d.area + " · " + d.name + " · " + d.outcome),
  ];
  const result = {
    ...m,
    brief: next,
    requirements: [
      ...m.requirements,
      {
        id: "REQ-" + id,
        description: description + " — " + answer.trim(),
        acceptanceCriteria: [...new Set(checks)].map((description, i) => ({
          id: "AC-" + id + "-" + (i + 1),
          description,
        })),
      },
    ],
    journeys: [
      ...m.journeys,
      {
        id: "J-" + id,
        description: role + " · " + steps + " · " + test.trim(),
      },
    ],
  };
  if (
    new TextEncoder().encode(JSON.stringify(result)).length > 256000 ||
    [result.requirements, result.journeys].some((l) => l.length > 1000)
  )
    throw Error("Document size limit reached. Review existing entries first.");
  return result;
}
