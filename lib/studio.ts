import { taskContext } from "./task-context";
import { financeScope, dependencies, financeEvidence } from "./finance-scope";
import { applyInstructions } from "./decision-pilot";
import { extractMonth, expectedMonth } from "./month-review";
import {
  benchmarks,
  decisionInput,
  details,
  resolve,
  scope,
  workflows,
} from "./discovery";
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
  ...workflows,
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
  const finance = financeScope(brief);
  if (finance.finance) return finance.ids;
  const { positive, negative, domains } = scope(brief);
  const ids = new Set(domains.flatMap((c) => c.ids));
  const names = paths.slice(0, 30000).map((p) =>
    p
      .split("/")
      .pop()!
      .replace(/\.[^.]+$/, "")
      .replace(/([a-z])([A-Z])/g, "$1 $2"),
  );
  const patterns: Record<string, RegExp> = {
    booking:
      /\b(?:booking|bookings|reserve|reservations?|calendar slots?|schedule appointments?)\b/i,
    engineering:
      /\b(?:engineer|deployment|deploy|codex|pull request|diversify|software development)\b/i,
    voice:
      /\b(?:dial|dialer|telnyx|quick dial|outbound calls?|voice|phone|calling|calls?)\b/i,
    incoming: /incoming call|callback|voicemail|inbound call/i,
    mail: /mailbox|inbox|personal email|email only|communications?|^email$|\bemail\b(?! (?:campaign|release|newsletter))/i,
    work: /project work|collaborat|task assignment|design assignment|attachment/i,
    dispatch: /carrier management|freight|trucking|dispatch a load|shipments?/i,
    review: /figma|milestone|website|wordpress|frame review|brand identity/i,
    imports:
      /import contacts|contact import|sheet notes|lead import|customer import|spreadsheet contacts/i,
    promise: /follow.up|lead|pipeline|meeting|deal|appointment|crm/i,
  };
  for (const f of catalog) {
    const re = patterns[f.id] ?? f.keywords;
    if (re.test(positive) || names.some((p) => re.test(p))) ids.add(f.id);
    if (re.test(negative)) ids.delete(f.id);
  }
  if (
    /calls?|voice|phone|dial/i.test(negative) ||
    /email only/i.test(positive)
  ) {
    ids.delete("voice");
    ids.delete("incoming");
  }
  if (/email|mailbox/i.test(negative)) ids.delete("mail");
  if (/invoice|invoicing/i.test(negative)) ids.delete("invoice");
  if (
    /hvac|dispatch\.me/i.test(positive) &&
    domains.some((d) => d.key === "finance")
  )
    ids.add("warranty");
  if (/warranty/i.test(negative)) ids.delete("warranty");
  if (
    domains.some((d) => d.key === "sales") &&
    /assign leads|lead assignment/i.test(positive)
  )
    ids.delete("assignment");
  if (!ids.size) ids.add("record");
  ids.add("access");
  return [...ids];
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
  decisions = "",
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
  const context = financeScope(brief);
  let main: MainDocument = {
    schemaVersion: 1,
    brief: brief.trim(),
    purpose: brief.trim(),
    requirements: [],
    features: [],
    journeys: [],
    questions: [],
    decisions: decisionInput(decisions),
    constraints: [
      "Proposed roles require confirmation. Enforce project access on each request and after role changes.",
      "Support phone and desktop. Preserve progress on interruption. Record actor, change and time without private payloads.",
    ],
    exclusions: [
      "No business task execution, external sends or production data changes during simulation.",
      "Unselected integrations and automation remain out of scope until approved.",
    ],
    legacySources: compareSources(
      [...new Set([...benchmarks(brief), ...sources])].join("\n"),
    ),
  };
  const gaps: string[] = [];
  const { negative } = scope(brief);
  if (context.finance) {
    main.exclusions.push(
      ...context.excluded.map((x) => "Limit · " + x),
      ...context.deferred.map((x) => "Deferred · " + x),
    );
    main.constraints.push(
      "Comparison only. No external submission, live posting or payment. Keep approved exports and source evidence by account and period.",
    );
    if (context.noBank)
      gaps.push(
        "Statement-dependent work is blocked until an approved source is identified.",
      );
  } else if (negative.trim())
    main.exclusions.push("Explicit limits · " + negative.trim());
  if (!main.legacySources.length)
    gaps.push(
      "Research missing. Supply dated vendor evidence and compare implementation options.",
    );
  if (selected.some((f) => f.id === "record"))
    gaps.push(
      "Discovery incomplete. Define a domain journey or use AI discovery before planning work.",
    );
  if (
    selected.some((f) => f.id === "jobs") &&
    selected.some((f) => f.id === "invoice")
  )
    main.constraints.push(
      "A billable completed job must link to its invoice or stay in an unbilled review list. Do not create a second invoice on retry.",
    );
  if (selected.some((f) => f.id === "inactive"))
    main.constraints.push(
      "Only an explicit user action may mark a contact inactive. Do not automate this by age or attempt count.",
    );

  for (const f of selected) {
    const k = "DV-" + f.id.toUpperCase();
    const actors = f.roles.join(" / ");
    const w = details(f.id);
    const path = w
      ? w.actions.map((step, i) => w.actors[i] + " · " + step).join(" → ")
      : f.actions.join(" → ");
    if (w)
      main.constraints.push(
        f.name +
          " · Required fields · " +
          w.fields.join(", ") +
          ". " +
          w.guard +
          " Notify " +
          w.actors[2] +
          " of unresolved exceptions once per request.",
      );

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
      acceptanceCriteria: w
        ? [
            w.outcome,
            w.guard,
            w.exception +
              " → " +
              w.recover +
              ". Confirm the original " +
              w.fields[0] +
              " remains linked when reopening on mobile.",
            "Deny an unauthorized attempt to " +
              w.actions[2].toLowerCase() +
              ". Retain the last confirmed " +
              w.fields[1] +
              " and record the denial.",
          ].map((description, i) => ({
            id: "AC-" + k + "-" + (i + 1),
            description,
          }))
        : [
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
    for (const dep of dependencies(f.id, f.dependencies, ids))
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
  if (context.finance) {
    const add = (flow: string, key: string, description: string) => {
      const row = main.requirements.find((r) => r.id === "REQ-DV-" + flow);
      row?.acceptanceCriteria.push({
        id: "AC-DV-" + flow + "-" + key,
        description,
      });
    };
    add(
      "BANK",
      "MAPPING",
      "Preview bank and card CSV and XLSX by permitted company, account, month and currency. Map dates, debit, credit or signed amount. Reject invalid columns with a correction path.",
    );
    add(
      "BANK",
      "REPLAY",
      "Replay adds zero rows. Hold conflicting amounts under a stable account reference. Preserve two genuine equal purchases.",
    );
    add(
      "QUEUE",
      "EVIDENCE",
      "Show one exception queue with original evidence, payer alias, category, reviewer and prior decision. Explicitly approve merchant rules and reject stale edits.",
    );
    add(
      "RECONCILE",
      "BALANCES",
      "Match opening balance plus activity against each statement, including held items and excluding duplicate copies. Require full account coverage.",
    );
    add(
      "CLOSE",
      "REPORT",
      "Compare eligible receipts by payer minus net expenses by category to each reported line. Export a versioned Excel or PDF draft with evidence. Hold differences even if net profit matches.",
    );
    add(
      "CLOSE",
      "REVISIONS",
      "Finalization requires coverage and cleared exceptions. Keep each signed version immutable. Require fresh review after a linked correction.",
    );
    add(
      "INVOICE",
      "DRAFT",
      "Review the PDF, payer address and amount. Preserve rejection history and require manual submission proof without authorized integration. Pilot sending stays off.",
    );
    add(
      "JOBS",
      "IDENTITY",
      "Verify provider and permitted export before connecting. One completed job yields one billable reference across retries.",
    );
    for (const item of financeEvidence(brief))
      add(item.flow, item.key, item.check);
    const month = extractMonth(brief);
    if (month) add("CLOSE", "EXAMPLE", expectedMonth(month));
    else if (/\b(?:receipts?|refund|purchase)\s*(?:of )?\$?\d/i.test(brief))
      gaps.push(
        "Confirm the amounts for receipts, purchase, settlement, linked refund and unidentified deposit. Missing values are unknown.",
      );
    main.questions = context.questions.map((question) => ({
      id:
        "Q-DV-FINANCE-" +
        (question.startsWith("Dispatch")
          ? "VENDOR"
          : question.startsWith("Is a")
            ? "INPUT"
            : question.startsWith("Which original")
              ? "REFUND"
              : question.startsWith("Which company")
                ? "ENTITY"
                : question.startsWith("Which dates")
                  ? "DATES"
                  : "ACCESS"),
      question,
      blocking: true,
    }));
    gaps.push(...context.remaining.map((q) => "Next review · " + q));
  }
  main = applyInstructions(main, gaps);
  if (main.questions.length > 3 && context.finance) {
    const remaining = main.questions.splice(3);
    for (const item of remaining)
      main.constraints.push(
        "Next review required · " + item.id + " · " + item.question,
      );
    gaps.push("Further questions require another review before approval.");
  }
  if (new TextEncoder().encode(JSON.stringify(main)).length > 256000)
    throw Error("Split the proposal into smaller changes before staging.");
  return { main, selected, gaps: [...new Set(gaps)] };
}
export function mergeMain(a: MainDocument | null, b: MainDocument) {
  return resolve(a, b, []);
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
    components: main.requirements.map((r) => {
      const w = details(r.id);
      const context = taskContext(main, r.id);
      return {
        id: "COMP-" + r.id.slice(4),
        description:
          r.id +
          " · " +
          (w
            ? w.name + " · Fields · " + w.fields.join(", ") + " · " + w.record
            : r.description +
              " · Proposed fields · " +
              context.fields.join(", ")),
      };
    }),
    interfaces: main.requirements.map((r) => {
      const w = details(r.id);
      return (
        r.id +
        " · " +
        (w
          ? w.service + " · " + w.guard
          : "Confirm interface and owner for " +
            r.description.split(" · ")[0] +
            " · " +
            r.acceptanceCriteria[0]?.description)
      );
    }),
    dataMigrations: [
      ...main.requirements.flatMap((r) => {
        const w = details(r.id);
        return w
          ? [
              r.id +
                " · Map " +
                w.record +
                " to existing records. Reconcile counts before switching reads. Recovery · " +
                w.recover,
            ]
          : [];
      }),
      "Reuse existing records first. If needed, add project, record, revision, actor and request ID. Enforce one result per project and request. Backfill in batches and compare counts before switching reads.",
    ],
    security: [
      ...main.requirements.flatMap((r) => {
        const w = details(r.id);
        return w
          ? [
              r.id +
                " · " +
                w.actions.map((a, i) => w.actors[i] + " → " + a).join(" / "),
            ]
          : [];
      }),
      ...main.requirements
        .filter((r) => r.id.startsWith("REQ-DV-USER-"))
        .map((r) => {
          const task = taskContext(main, r.id);
          return (
            r.id + " · " + task.actors.join(" / ") + " · " + task.permission
          );
        }),
      "Validate role and tenant on the server. Recheck revoked sessions and deny cross-project reads. Redact logs.",
    ],
    operations: [
      ...main.requirements
        .filter((r) => r.id.startsWith("REQ-DV-USER-"))
        .map((r) => r.id + " · Recover · " + taskContext(main, r.id).recovery),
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
    Object.keys(p).some(
      (k) =>
        ![
          "decisions",
          "brief",
          "custom",
          "ids",
          "project",
          "research",
          "version",
        ].includes(k),
    ) ||
    (p.decisions !== undefined && typeof p.decisions !== "string") ||
    typeof p.brief !== "string" ||
    typeof p.custom !== "string" ||
    typeof p.research !== "string" ||
    !Array.isArray(p.ids) ||
    p.ids.length > catalog.length
  )
    throw Error("Use the current project and revision input packet only.");
  compileProduct(
    p.brief,
    p.ids,
    compareSources(p.research),
    p.custom,
    p.decisions,
  );
  return p as {
    decisions?: string;
    project: string;
    version: number;
    ids: string[];
    brief: string;
    research: string;
    custom: string;
  };
}
