import type {
  MainDocument,
  WorkspaceView,
  ArchitectureDocument,
} from "./workspace-api";
import type { Inventory } from "./product-review";
import { catalog } from "./studio";
import { taskContext } from "./task-context";
import { deliveryPlan } from "./discovery";

export type Source = { path: string; body: string };
const supported =
  /^[a-zA-Z0-9_@()+-][\w.@()+/-]*\.(?:[cm]?[jt]sx?|py|sql|go|rs|php|java|kt|swift|rb)$/i;
export function checkPath(p: string) {
  if (
    !supported.test(p) ||
    p.length > 300 ||
    p
      .split("/")
      .some(
        (x) =>
          !x ||
          x.startsWith(".") ||
          /^(?:node_modules|vendor|private|keys?|secrets?|credentials?|dist|build)$/i.test(
            x,
          ),
      )
  )
    throw Error("Select application source or tests only.");
}
const patterns: [RegExp, string, string][] = [
  [
    /M\(\[0-7\]\)|M\[0-7\]/,
    "blockers",
    "Grouping depends on milestone codes M0–M7. Compare unlabelled holds and M8 against the complete item list.",
  ],
  [
    /\[2-9\]\\d\{2\}\[2-9\]\\d\{6\}/,
    "voice",
    "North American number pattern. Check supported markets with synthetic numbers before promising international dialing.",
  ],
  [
    /cardinality\(blocked\).*changed.*0/i,
    "inactive",
    "A protected row may stop the whole batch. Verify a mixed selection and a retry.",
  ],
  [
    /cardinality\(ids\).*review/i,
    "notes",
    "Ambiguous record matches enter review. Confirm no mutation on two matches.",
  ],
  [
    /sphere_reach_heartbeat.*newsletter/i,
    "release",
    "Scheduling depends on newsletter worker state. Rehearse a missing heartbeat and stale layout.",
  ],
  [
    /layout_revision.*distinct from/i,
    "release",
    "A layout revision comparison exists. Exercise concurrent edits before release.",
  ],
  [
    /on conflict|idempotency[_-]?key/i,
    "",
    "Retry handling candidate. Compare identical and conflicting submissions.",
  ],
  [
    /unique\s*\([^)]*(?:company|entity|organization)/i,
    "entities",
    "Company-scoped uniqueness candidate. Verify duplicate references across companies.",
  ],
  [
    /period.*(?:locked|closed)|(?:locked|closed).*period/i,
    "close",
    "Period guard candidate. Test a late entry and authorized reopening.",
  ],
];
export function inspectSources(files: Source[]) {
  if (files.length > 80) throw Error("Inspect up to 80 files per batch.");
  let total = 0;
  return files.map(({ path, body }) => {
    checkPath(path);
    if (
      typeof body !== "string" ||
      body.length > 400000 ||
      (total += body.length) > 4000000
    )
      throw Error(
        "Reduce the source selection to 400 KB per file and 4 MB per batch.",
      );
    const lines = body.split(/\r?\n/);
    const symbols: string[] = [];
    const findings: {
      line: number;
      requirement: string;
      observation: string;
    }[] = [];
    const seen = new Set<number>();
    lines.forEach((line, i) => {
      const m = line
        .trim()
        .match(
          /^(?:(?:export|default|async|public|private|static)\s+)*(?:function|class|def|interface|type|create(?: or replace)? (?:function|table|view))\s+([\w.]{2,80})/i,
        );
      if (m && symbols.length < 60) symbols.push(m[1] + " @ " + (i + 1));
      if (/^\s*(?:\/\/|--|#|\*)/.test(line)) return;
      patterns.forEach(([re, id, observation], n) => {
        if (!seen.has(n) && re.test(line.slice(0, 3000))) {
          seen.add(n);
          findings.push({
            line: i + 1,
            requirement: id ? "REQ-DV-" + id.toUpperCase() : "Cross-cutting",
            observation,
          });
        }
      });
    });
    return {
      path,
      kind: /test|spec/i.test(path)
        ? "test"
        : /\.sql$/i.test(path)
          ? "database"
          : /\.([jt]sx|swift)$/i.test(path)
            ? "screen"
            : "module",
      symbols,
      findings,
    };
  });
}
export type Inspection = ReturnType<typeof inspectSources>;
export function summary(files: Inspection) {
  return files.flatMap((f) => [
    f.kind +
      " · " +
      f.path +
      " · " +
      (f.symbols.slice(0, 8).join(", ") || "No declarations identified"),
    ...f.findings.map(
      (t) =>
        f.path + " L" + t.line + " · " + t.requirement + " · " + t.observation,
    ),
  ]);
}
export function monitoring(
  view: WorkspaceView,
  a: ArchitectureDocument | null,
  reports: Inventory[],
) {
  const result: string[] = [];
  for (const repo of view.repositories) {
    const live = reports.find((r) => r.repositoryId === repo.id);
    const base = a?.repositories.find((r) => r.id === repo.id)?.baseline;
    if (!base || !live)
      result.push(repo.name + " · baseline or fresh inspection missing");
    else if (live.head !== base || live.partial || live.reviewPartial)
      result.push(
        repo.name + " · changed or incomplete · recheck " + live.head,
      );
  }
  for (const u of view.readiness?.invalidatedUnitIds ?? [])
    result.push(u + " · prior evidence invalidated");
  if (
    !a ||
    !view.head.approvalId ||
    !view.approvals?.some(
      (p) =>
        p.id === view.head.approvalId &&
        p.mainId === view.head.mainId &&
        p.architectureId === view.head.architectureId,
    )
  )
    result.push("Current pair lacks matching approval evidence.");
  if (view.head.mainId) {
    const current = view.documents.find((d) => d.id === view.head.mainId);
    const previous = view.documents.find(
      (d) => d.id === current?.previousId && d.kind === "MAIN",
    );
    if (current && previous) {
      const before = (previous.content as MainDocument).decisions,
        after = (current.content as MainDocument).decisions;
      for (const d of before)
        if (
          !after.some((n) => n.id === d.id && n.description === d.description)
        )
          result.push(
            d.id + " · decision changed or removed since v" + previous.version,
          );
    }
  }
  return result;
}
export function handoff(
  main: MainDocument,
  reports: Inventory[],
  scan: Inspection,
) {
  const tasks = deliveryPlan(main, reports).map((t) => {
    const evidence = scan
      .filter((s) => s.findings.some((f) => f.requirement === t.requirement))
      .map((s) => s.path);
    const id = t.requirement.replace(/^REQ-DV-/, "").toLowerCase();
    const context = taskContext(main, t.requirement);
    // Reference workflows can depend on each other in both directions.
    // Keep these links visible without turning cycles into execution order.
    const pattern = catalog.find((f) => f.id === id);
    const related = t.dependsOn.length
      ? t.dependsOn
      : (pattern?.dependencies ?? []).map((d) => "REQ-DV-" + d.toUpperCase());
    return {
      ...t,
      sourceHints: evidence,
      related,
      ...context,
      rollback: context.recovery ?? t.rollback,
      missing: related.filter(
        (id) => !main.requirements.some((r) => r.id === id),
      ),
    };
  });
  return {
    mode: "REVIEW_ONLY",
    reviewBlockers: [
      ...main.questions.filter((q) => q.blocking).map((q) => q.id),
      ...tasks.flatMap((t) =>
        t.missing.map((m) => t.requirement + " needs " + m),
      ),
      ...tasks.flatMap((t) =>
        t.tests
          .filter((c) => !c.linked)
          .map((c) => c.criterion + " differs from its decision"),
      ),
      ...tasks
        .filter((t) => !t.candidates.length)
        .map((t) => t.requirement + " has no inspected source candidates"),
      "Require exact approved document versions and executable evidence before implementation.",
    ],
    constraints: main.constraints,
    references: main.legacySources,
    executionAuthorized: false,
    scope: main.purpose,
    decisions: main.decisions,
    exclusions: main.exclusions,
    questions: main.questions.filter((q) => q.blocking),
    tasks,
    evidenceRequired: [
      "approved Main and Architecture hashes",
      "exact repository, file scope and baseline",
      "tested and deployed commits",
      "criterion, command, exit code and result",
      "separate user acceptance",
    ],
  };
}
