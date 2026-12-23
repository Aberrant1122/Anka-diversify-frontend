import { flows } from "./product-flows";
import type {
  MainDocument,
  ArchitectureDocument,
  ImplementationArchitectureDocument,
  WorkspaceView,
} from "./workspace-api";
import type { Inventory } from "./product-review";

function profile(
  id: string,
  name: string,
  keywords: RegExp,
  roles: string[],
  actions: string[],
  exception: string,
  recover: string,
  outcome: string,
  question: string,
  dependencies = ["access"],
) {
  return {
    id,
    name,
    keywords,
    roles,
    actions,
    exception,
    recover,
    outcome,
    question,
    dependencies,
  };
}
export const catalog = [
  profile(
    "chat",
    "Project conversation",
    /chat|messag|thread/i,
    ["Member", "Moderator"],
    [
      "Open a project thread",
      "Send a scoped message",
      "Switch projects and reopen the thread",
    ],
    "Membership revoked during send",
    "Refresh membership and keep the unsent draft private",
    "Switch projects without exposing messages. A retried message appears exactly once.",
    "Who may see earlier messages after membership changes?",
  ),
  profile(
    "booking",
    "Reserve capacity",
    /bookings?|reserv|calendar|scheduling/i,
    ["Member", "Coordinator"],
    [
      "Find an available slot",
      "Hold the slot",
      "Confirm and issue a reference",
    ],
    "Another user takes the slot",
    "Release the hold and offer current availability",
    "Two simultaneous requests yield one confirmed reservation. Cancellation restores capacity.",
    "When do holds expire and which timezone governs cancellation?",
  ),
  profile(
    "dispatch",
    "Dispatch a load",
    /dispatch|freight|shipment|carrier|trucking|logistics/i,
    ["Dispatcher", "Driver"],
    [
      "Match an available vehicle",
      "Accept the route",
      "Submit proof of delivery",
    ],
    "Driver declines the route",
    "Return the load to dispatch without losing history",
    "A declined route is available again. Delivery requires matching proof.",
    "Who can reassign an active load and authorize exceptions?",
    ["access", "assignment"],
  ),
  profile(
    "assignment",
    "Assign responsibility",
    /assign|task|kanban|project management/i,
    ["Manager", "Contributor"],
    [
      "Choose an eligible contributor",
      "Acknowledge ownership",
      "Return finished work for review",
    ],
    "Assignee loses access",
    "Return to the manager queue",
    "Exactly one current owner is visible to both roles. Reassignment removes old access.",
    "Who covers an unavailable assignee?",
    ["access", "approval"],
  ),
  profile(
    "record",
    "Record lifecycle",
    /$^/,
    ["Contributor", "Reviewer"],
    ["Create a draft", "Submit a version", "Confirm the reviewed result"],
    "A newer version exists",
    "Compare changes before submitting again",
    "Reopening shows the accepted version and preserves earlier revisions.",
    "What is the primary record, final state and retention policy?",
  ),
  ...flows.filter((f) => f.id !== "custom"),
];
export function discover(brief: string, paths: string[]) {
  const matches = catalog
    .filter(
      (f) =>
        f.keywords.test(brief) ||
        paths.some((p) =>
          f.keywords.test(
            p
              .split("/")
              .pop()!
              .replace(/\.[^.]+$/, ""),
          ),
        ),
    )
    .map((f) => f.id);
  if (!matches.length) matches.push("record");
  return [...new Set([...matches, "access"])];
}
function rows(text: string, n: number) {
  if (text.length > 30000)
    throw Error("Shorten this section to 30,000 characters.");
  const lines = text.trim() ? text.trim().split(/\r?\n/) : [];
  if (lines.length > 30) throw Error("Use up to 30 rows per section.");
  return lines.map((line) => {
    const parts = line.split("|").map((v) => v.trim());
    if (parts.length !== n || parts.some((x) => !x))
      throw Error("Provide all " + n + " fields separated by | on each line.");
    return parts;
  });
}
export function compareSources(text: string) {
  return [
    ...new Set(
      rows(text, 5).map(([product, url, date, finding, choice]) => {
        const link = new URL(url);
        if (
          link.protocol !== "https:" ||
          link.username ||
          link.password ||
          !/^\d{4}-\d\d-\d\d$/.test(date) ||
          !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date ||
          Date.parse(date) > Date.now()
        )
          throw Error(
            "Use a public HTTPS source and a valid observation date.",
          );
        return [product, link.href, date, finding, choice].join(" | ");
      }),
    ),
  ];
}
export function customFlows(text: string) {
  return rows(text, 6).map(([key, name, actor, path, exception, result]) => {
    const actions = path.split(">").map((x) => x.trim());
    if (
      !/^[a-z][a-z0-9-]{0,35}$/.test(key) ||
      actions.length < 2 ||
      actions.length > 10 ||
      actions.some((x) => !x)
    )
      throw Error("Use a lowercase key and 2–10 actions separated by >.");
    return profile(
      "user-" + key,
      name,
      /$^/,
      [actor],
      actions,
      exception,
      "Recheck the affected record and resume from the last confirmed step",
      result,
      "Who resolves " + exception + "?",
    );
  });
}
export function compileProduct(
  brief: string,
  ids: string[],
  sources: string[],
  custom = "",
) {
  if (!brief.trim() || brief.length > 12000)
    throw Error("Describe the product in 1–12,000 characters.");
  const selected = [...new Set(ids)]
    .map((id) => {
      const f = catalog.find((x) => x.id === id);
      if (!f) throw Error("Unknown workflow");
      return f;
    })
    .concat(customFlows(custom));
  if (
    !selected.length ||
    new Set(selected.map((f) => f.id)).size !== selected.length
  )
    throw Error("Choose at least one workflow and use unique keys.");
  const main: MainDocument = {
    schemaVersion: 1,
    brief: brief.trim(),
    purpose: brief.trim(),
    requirements: [],
    features: [],
    journeys: [],
    questions: [],
    decisions: [],
    constraints: [
      "Proposed roles require confirmation. Enforce project access on each request and after role changes.",
      "Support phone and desktop. Preserve progress on interruption. Record actor, change and time without private payloads.",
    ],
    exclusions: [
      "No business task execution, external sends or production data changes during simulation.",
      "Unselected integrations and automation remain out of scope until approved.",
    ],
    legacySources: compareSources(sources.join("\n")),
  };
  const gaps: string[] = [];
  for (const f of selected) {
    const k = "DV-" + f.id.toUpperCase();
    const actors = f.roles.join(" / ");
    const path = f.actions.join(" → ");
    main.features.push({
      id: "FEAT-" + k,
      description: f.name + " · " + actors,
    });
    main.journeys.push({
      id: "JOURNEY-" + k,
      description:
        f.name +
        " · " +
        path +
        ". Exception · " +
        f.exception +
        " Recovery · " +
        f.recover,
    });
    main.requirements.push({
      id: "REQ-" + k,
      description: f.name + " for " + actors + " · " + path,
      acceptanceCriteria: [
        f.outcome,
        "On interruption or denial, prevent duplicate writes and unauthorized changes. " +
          f.exception +
          " → " +
          f.recover,
        "On a phone and desktop, complete " +
          path +
          " and verify the same saved result after reopening.",
      ].map((description, i) => ({
        id: "AC-" + k + "-" + (i + 1),
        description,
      })),
    });
    main.questions.push({ id: "Q-" + k, question: f.question, blocking: true });
    for (const dep of f.dependencies)
      if (!selected.some((s) => s.id === dep))
        gaps.push(
          f.name + " · consider " + catalog.find((x) => x.id === dep)?.name,
        );
  }
  main.constraints.push(
    "Proposed automation · after a confirmed transition, update the visible status once per request ID. Queue only approved notifications. Surface exhausted retries to the responsible role.",
  );
  main.questions.push({
    id: "Q-DV-RULES",
    question:
      "Which transitions trigger notifications or external integrations? Confirm recipients, retry limits, costs and manual fallback.",
    blocking: true,
  });
  if (new TextEncoder().encode(JSON.stringify(main)).length > 256000)
    throw Error("Split the proposal into smaller changes before staging.");
  return { main, selected, gaps: [...new Set(gaps)] };
}
function unique<T extends { id: string }>(a: T[], b: T[]) {
  return [...a, ...b.filter((v) => !a.some((x) => x.id === v.id))];
}
export function mergeMain(
  a: MainDocument | null,
  b: MainDocument,
): MainDocument {
  if (!a) return b;
  const union = (x: string[], y: string[]) => [...new Set([...x, ...y])];
  return {
    ...a,
    features: unique(a.features, b.features),
    requirements: unique(a.requirements, b.requirements),
    questions: unique(a.questions, b.questions),
    journeys: unique(a.journeys, b.journeys),
    constraints: union(a.constraints, b.constraints),
    exclusions: union(a.exclusions, b.exclusions),
    legacySources: union(a.legacySources, b.legacySources),
  };
}
export function blueprint(
  main: MainDocument,
  sourceMain: { id: string; hash: string },
  repos: WorkspaceView["repositories"],
): ImplementationArchitectureDocument {
  return {
    schemaVersion: 1,
    sourceMain,
    overview: "Proposed design · " + main.purpose,
    components: main.requirements.map((r, i) => ({
      id: "COMP-DV-" + (i + 1),
      description:
        r.id +
        " · Phone and desktop view → project service → versioned record · " +
        r.description,
    })),
    interfaces: main.requirements.map(
      (r) =>
        r.id +
        " · POST /projects/{project}/changes/" +
        r.id.toLowerCase() +
        " with expected version and request ID. Return saved version, 403 on denial or 409 on conflict. Verify · " +
        r.acceptanceCriteria[0]?.description,
    ),
    dataMigrations: [
      "Reuse existing records first. If needed, add project, record, revision, actor and request ID. Enforce one result per project and request. Backfill in batches and compare counts before switching reads.",
    ],
    security: [
      "Validate role and tenant on the server. Recheck revoked sessions and deny cross-project reads. Redact logs.",
    ],
    operations: [
      "Reuse existing hosting. Measure throughput, queue age and storage. Estimate monthly compute, storage and provider calls before scaling.",
      "Use an outbox for approved integrations, bounded retries and manual replay by request ID.",
      "Test a restore before migration. Release behind a flag, compare error rates, disable new writes and restore the prior build on regression.",
    ],
    repositories: repos.flatMap((r) =>
      r.currentIndexedCommit &&
      /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(r.currentIndexedCommit) &&
      !/^0+$/.test(r.currentIndexedCommit)
        ? [{ id: r.id, baseline: r.currentIndexedCommit }]
        : [],
    ),
    units: [],
    questions: [
      {
        id: "Q-DV-SCOPE",
        blocking: true,
        question:
          "Confirm actual interfaces, capacity, costs and repository revisions. Map every criterion to files and executable checks before approval.",
      },
    ],
  };
}
export function reviewMap(
  main: MainDocument,
  arch: ArchitectureDocument | null,
  reports: Inventory[],
) {
  const notes: string[] = [];
  if (!arch)
    notes.push("Architecture missing or stale. Reconcile with saved Main.");
  if (!reports.length)
    notes.push("Repository evidence missing. Inspect connected repositories.");
  for (const r of reports) {
    notes.push(
      r.repositoryId +
        " @ " +
        r.head +
        " · " +
        r.observedAt +
        " · " +
        r.paths.length +
        " paths · " +
        r.changed.length +
        " changes · " +
        r.comparison,
    );
    if (r.partial || r.reviewPartial)
      notes.push("Partial inventory or review history. Confirm omitted paths.");
    if (
      r.head !== r.base ||
      !arch?.repositories.some(
        (x) => x.id === r.repositoryId && x.baseline === r.head,
      )
    )
      notes.push("Reconcile repository baseline before release.");
    const tests = r.paths.filter((p) => /test|spec/i.test(p));
    for (const path of r.changed.slice(0, 50)) {
      const name = path.split("/").pop()!.split(".")[0];
      if (!/test|spec/i.test(path) && !tests.some((t) => t.includes(name)))
        notes.push(
          "Check regression coverage · no matching test filename for " + path,
        );
    }
  }
  for (const req of main.requirements) {
    const units =
      arch?.schemaVersion === 1
        ? arch.units.filter((u) => u.requirementIds.includes(req.id))
        : [];
    const missing = req.acceptanceCriteria.filter(
      (c) => !units.some((u) => u.checks.some((x) => x.criterionId === c.id)),
    );
    notes.push(
      req.id +
        " · " +
        (units.length
          ? units.map((u) => u.id).join(", ")
          : "implementation unmapped") +
        " · " +
        (missing.length
          ? "checks needed " + missing.map((c) => c.id).join(", ")
          : "checks mapped, results unverified"),
    );
  }
  return notes;
}
export function simulate(
  state: string,
  index: number,
  action: string,
  length: number,
) {
  return state === "normal" && action === "advance"
    ? Math.min(index + 1, length)
    : index;
}
export function readPacket(text: string, project: string, version: number) {
  if (text.length > 100000) throw Error("Packet too large.");
  const p = JSON.parse(text);
  if (
    !p ||
    p.project !== project ||
    p.version !== version ||
    Object.keys(p).sort().join(",") !==
      "brief,custom,ids,project,research,version" ||
    typeof p.brief !== "string" ||
    typeof p.custom !== "string" ||
    typeof p.research !== "string" ||
    !Array.isArray(p.ids) ||
    p.ids.length > catalog.length
  )
    throw Error("Use the current project and revision input packet only.");
  compileProduct(p.brief, p.ids, compareSources(p.research), p.custom);
  return p as {
    project: string;
    version: number;
    ids: string[];
    brief: string;
    research: string;
    custom: string;
  };
}
