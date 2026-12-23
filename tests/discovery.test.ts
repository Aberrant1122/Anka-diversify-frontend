import test from "node:test";
import assert from "node:assert/strict";
import { discover, compileProduct, blueprint, mergeMain } from "../lib/studio";
import {
  conflicts,
  benchmarks,
  deliveryPlan,
  resolve,
  decisionInput,
  advance,
  details,
} from "../lib/discovery";
import { inspectSources } from "../lib/inspection";
test("negative scope overrides keyword, domain defaults and repository suggestions", () => {
  assert(
    !discover(
      "Scheduling a newsletter. No bookings or reservations.",
      [],
    ).includes("booking"),
  );
  const ids = discover("Never enable outbound calls. Email only.", [
    "SalesVoice.ts",
  ]);
  assert(!ids.includes("voice") && ids.includes("mail"));
  assert(
    !discover("Build dispatcher and carrier management software.", []).includes(
      "engineering",
    ),
  );
  assert(!discover("CRM without phone calls", []).includes("voice"));
});
test("first pass covers three product journeys, concrete failures, research and dependencies", () => {
  for (const [brief, required] of [
    ["Sphere OS", ["blockers", "handoff", "release"]],
    ["Anka Sales CRM", ["inactive", "triage", "training"]],
    [
      "Anka Finance for an HVAC pilot",
      ["entities", "jobs", "invoice", "warranty", "bank", "reconcile", "close"],
    ],
  ] as const) {
    const ids = discover(brief, []),
      { main } = compileProduct(brief, ids, []);
    assert(required.every((id) => ids.includes(id)));
    assert(benchmarks(brief).length >= 2);
    assert(
      main.requirements.every(
        (r) =>
          new Set(r.acceptanceCriteria.map((x) => x.description)).size ===
          r.acceptanceCriteria.length,
      ),
    );
    const a = blueprint(main, { id: "m", hash: "h" }, []);
    assert(!JSON.stringify(a).includes("/projects/{project}/changes/"));
    assert(deliveryPlan(main, []).length === main.requirements.length);
    assert(a.components.some((x) => x.description.includes("Fields")));
  }
});
test("conflict and explicit replacement preserve other decisions and old version", () => {
  const make = (x: string) =>
    compileProduct(
      "Record",
      [],
      [],
      "update | Record | Author | Select > Save | Locked | " + x,
    ).main;
  const a = make("Old"),
    b = make("New");
  a.decisions = decisionInput("policy | Never close automatically");
  assert(conflicts(a, b).length);
  assert.equal(
    mergeMain(a, b).requirements[0].acceptanceCriteria[0].description,
    "Old",
  );
  const result = resolve(a, b, ["requirements:REQ-DV-USER-UPDATE"]);
  assert.equal(result.requirements[0].acceptanceCriteria[0].description, "New");
  assert.deepEqual(result.decisions, a.decisions);
  assert.equal(a.requirements[0].acceptanceCriteria[0].description, "Old");
});
test("workflow authority and interrupted states are enforced by the simulator", () => {
  const w = details("warranty")!;
  assert.equal(advance(w, 0, "unknown", "normal", true), 0);
  assert.equal(advance(w, 0, w.actors[0], "normal", false), 0);
  assert.equal(advance(w, 0, w.actors[0], "interrupted", true), 0);
  assert.equal(advance(w, 0, w.actors[0], "normal", true), 1);
});
test("scoped source review identifies code limits without returning raw contents", () => {
  const r = inspectSources([
    {
      path: "src/queue.js",
      body: 'export function decisionGroups(){ const internal="private"; return /^M([0-7])/.test(title) }',
    },
  ]);
  assert.match(JSON.stringify(r), /milestone/i);
  assert(!JSON.stringify(r).includes("private"));
  assert.throws(() => inspectSources([{ path: "../.env", body: "hidden" }]));
});
import { bindReview, policyWarnings } from "../lib/bindings";
import { handoff, monitoring } from "../lib/inspection";
import type { Inventory } from "../lib/product-review";
import type { WorkspaceView } from "../lib/workspace-api";
test("mapping binds whole criteria sets only to a matching inspected revision", () => {
  const main = compileProduct("Invoice", ["invoice"], []).main;
  const head = "b".repeat(40),
    repo = "demo";
  const inventory: Inventory = {
    repositoryId: repo,
    head,
    base: head,
    observedAt: "2026-12-23",
    partial: false,
    reviewPartial: false,
    reviews: [],
    changed: [],
    paths: ["app.ts", "app.test.ts"],
    comparison: "same",
  };
  const a = blueprint(main, { id: "m", hash: "a".repeat(64) }, [
    { id: repo, name: repo, materialized: true, currentIndexedCommit: head },
  ]);
  const lines = main.requirements[0].acceptanceCriteria.map((c) =>
    [c.id, repo, head, ...inventory.paths, "invoice case " + c.id].join("|"),
  );
  const bind = (list: string[], report = inventory) =>
    bindReview(main, a, [report], list.join("\n"));
  assert.throws(() => bind(lines.slice(1)));
  assert.throws(() => bind(lines, { ...inventory, partial: true }));
  assert.throws(() => bind(lines, { ...inventory, head: "c".repeat(40) }));
  const result = bind(lines);
  assert.equal(result.units[0].checks.length, lines.length);
  assert(!result.units[0].commands);
  const view = {
    head: { mainId: "m", approvalId: null },
    documents: [],
    repositories: [{ id: repo, name: "demo" }],
    readiness: { invalidatedUnitIds: ["u1"] },
  } as unknown as WorkspaceView;
  assert(
    monitoring(view, result, [{ ...inventory, head: "c".repeat(40) }]).some(
      (x) => x.includes("changed"),
    ),
  );
  assert(!handoff(main, [inventory], []).executionAuthorized);
});
test("a conflicting policy is surfaced and duplicate decision keys rejected", () => {
  const m = compileProduct(
    "Customer",
    ["inactive"],
    [],
    "retire | Automatic inactive | User | Select > Save | Error | Done",
    "manual | Manual only",
  ).main;
  assert(policyWarnings(m).length > 0);
  assert.throws(() => decisionInput("A | one\na | two"));
});
test("prior three product regression cases do not require supplied journeys", () => {
  for (const [brief, avoid] of [
    ["Sphere OS newsletter scheduling", "booking"],
    ["Anka Sales CRM assign leads", "assignment"],
    ["Anka Finance HVAC Dispatch.me", "dispatch"],
  ]) {
    const ids = discover(brief, []);
    assert(!ids.includes(avoid));
    const m = compileProduct(brief, ids, []).main;
    assert(
      new Set(
        m.requirements.flatMap((r) => r.acceptanceCriteria.map((c) => c.id)),
      ).size === m.requirements.flatMap((r) => r.acceptanceCriteria).length,
    );
  }
});

test("a replacement brief excludes the removed scope, including hints from files", () => {
  const ids = discover(
    "Anka Finance instead of freight dispatch and outbound calls.",
    ["Freight.ts", "Voice.ts"],
  );
  assert(ids.includes("ledger"));
  assert(!ids.includes("dispatch") && !ids.includes("voice"));
});
test("a changed or incomplete review cannot bind stale or overlapping files", () => {
  const head = "f".repeat(40);
  const m = compileProduct("Request", ["record"], []).main;
  const design = blueprint(m, { id: "main", hash: "a".repeat(64) }, [
    {
      id: "repo",
      name: "Test",
      materialized: true,
      currentIndexedCommit: head,
    },
  ]);
  const inv: Inventory = {
    repositoryId: "repo",
    head,
    base: head,
    observedAt: "2026-12-23",
    partial: false,
    reviewPartial: false,
    reviews: [],
    changed: [],
    paths: ["src/form.ts", "src/form.test.ts", "src/contest.ts"],
    comparison: "same",
  };
  const rows = m.requirements[0].acceptanceCriteria
    .map((c) =>
      [c.id, "repo", head, "src/form.ts", "src/form.test.ts", c.id].join("|"),
    )
    .join("\n");
  assert.throws(() =>
    bindReview(m, design, [{ ...inv, reviewPartial: true }], rows),
  );
  assert.throws(() =>
    bindReview(
      m,
      design,
      [{ ...inv, reviews: [{ number: 2, paths: ["src/form.test.ts"] }] }],
      rows,
    ),
  );
  assert.throws(() =>
    bindReview(m, design, [inv], rows.replaceAll("form.test.ts", "contest.ts")),
  );
  assert.equal(
    bindReview(
      m,
      design,
      [{ ...inv, reviews: [{ number: 1, paths: ["irrelevant.ts"] }] }],
      rows,
    ).units.length,
    1,
  );
});
test("conflict decisions stay scoped to their own document section", () => {
  const a = compileProduct("demo", ["record"], []).main;
  a.decisions = [{ id: "SHARED", description: "Keep" }];
  a.features = [{ id: "SHARED", description: "Before" }];
  const b = structuredClone(a);
  b.features[0].description = "After";
  b.decisions[0].description = "Replace";
  const merged = resolve(a, b, ["features:SHARED"]);
  assert.equal(merged.features[0].description, "After");
  assert.equal(merged.decisions[0].description, "Keep");
});

test("handoff keeps shared workflow dependencies separate from execution order", () => {
  const m = compileProduct(
    "Team CRM",
    ["voice", "incoming", "mail", "access"],
    [],
  ).main;
  const tasks = handoff(m, [], []).tasks;
  const incoming = tasks.find((t) => t.requirement === "REQ-DV-INCOMING")!;
  assert(incoming.missing.includes("REQ-DV-COVERAGE"));
  assert(incoming.related.includes("REQ-DV-VOICE"));
  assert(!incoming.dependsOn.includes("REQ-DV-VOICE"));
});
