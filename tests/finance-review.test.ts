import { test } from "node:test";
import assert from "node:assert/strict";
import { compileProduct, discover, blueprint } from "../lib/studio";
import { reviewRule, stageRule } from "../lib/decision-pilot";
import { handoff } from "../lib/inspection";
import { conflicts } from "../lib/discovery";
import { explore } from "../lib/workflow-preview";
const generate = (b: string, d = "") =>
  compileProduct(b, discover(b, []), [], "", d).main;
const name = "Anka Finance HVAC. ";
const anchor = {
  project: "sample",
  version: 3,
  mainId: "m",
  hash: "a".repeat(64),
};
const source =
  name +
  "Import bank and card files. Include confirmed warranty receipts, not every deposit appearing in a bank statement. Do not record a card payment as a second expense. Payroll automation may be considered later. Prepare a profit and loss statement without rebuilding the profit and loss report in Excel.";
test("Scope separates exclusions of financial effects from exclusions of entire workflows", () => {
  const ids = discover(source, []);
  for (const k of ["bank", "payables", "close", "reconcile"])
    assert.ok(ids.includes(k), k);
  for (const k of [
    "attendance",
    "intake",
    "assignment",
    "chat",
    "mail",
    "owner",
  ])
    assert(!ids.includes(k));
  const m = generate(source);
  assert(m.questions.length <= 3);
  assert(!handoff(m, [], []).tasks.some((t) => t.missing.length));
  assert.match(
    explore(
      "Help our accountant close a month for HVAC using bank and card statements.",
    ).actors,
    /accountant/i,
  );
});
test("Defer and exclude remove dependencies, including suggestions from files", () => {
  const b =
    name +
    "No invoicing. No bank imports. No live posting. No Dispatch integration.";
  for (const k of [
    "bank",
    "warranty",
    "reconcile",
    "invoice",
    "jobs",
    "margin",
    "ledger",
  ])
    assert(!discover(b, ["invoice.ts"]).includes(k), k);
  const m = generate(
    name +
      "Review bank and card statements. Defer Dispatch, invoicing and payroll until later.",
  );
  assert(!m.requirements.some((r) => /INVOICE|JOBS|ATTENDANCE/.test(r.id)));
  assert(!handoff(m, [], []).tasks.some((t) => t.missing.length));
  assert(
    !discover(
      name +
        "Only change how a supplier refund links to a purchase. Do not alter jobs or invoices.",
      [],
    ).includes("jobs"),
  );
});
test("Free text and decision history affect the relevant criteria", () => {
  const a = generate(name + "Use the receipt date to recognize income."),
    b = generate(name + "Use the invoice date to recognize income.");
  assert(conflicts(a, b).some((x) => x.id === "REQ-DV-CLOSE"));
  const m = generate(
    name,
    "revenue | Include only confirmed warranty receipts.",
  );
  assert(
    m.requirements.some((r) =>
      r.acceptanceCriteria.some((c) =>
        c.description.includes("confirmed warranty receipts"),
      ),
    ),
  );
  const old = generate(name + "Only accountants may reopen a period.");
  old.decisions = [];
  assert.equal(
    reviewRule(old, anchor, "Only owners may reopen a period.")?.status,
    "conflict",
  );
});
test("Specific instructions preserve their condition and source", () => {
  const base = generate(name);
  for (const input of [
    "Recognize revenue when the warranty payment lands in our bank account.",
    "Count only confirmed warranty receipts.",
    "Exclude payments to our own credit card from expenses.",
    "Match a refund to its original purchase.",
    "Block month close if any account is missing.",
    "Only owners may reopen a period with a reason.",
    "Do not send invoices during the pilot.",
  ]) {
    const c = reviewRule(base, anchor, input);
    assert(c, input);
    const m = stageRule(base, anchor, c, "replace");
    const row = handoff(m, [], []).tasks.find(
      (t) => t.requirement === c.requirement,
    )!;
    assert(row.checks.some((k) => k.expected === c.check));
    assert(JSON.stringify(row).includes(input));
  }
});
test("Numeric assumptions change the output and unsupported terms remain open", () => {
  const sample = (n: number) =>
    generate(
      name +
        "Eligible warranty receipts " +
        n +
        ", purchase 200, matching card settlement 200, refund 20 and one unidentified deposit of 70.",
    );
  const checks = (n: number) => JSON.stringify(sample(n).requirements);
  assert.match(checks(1000), /820\.00/);
  assert.match(checks(1010), /830\.00/);
  assert.match(checks(1000), /70\.00/);
  assert(
    generate(name + "Compare Dispatch.com with Dispatch.me.").questions.some(
      (q) => q.question.includes("Dispatch.com"),
    ),
  );
});
test("Custom journeys reach Architecture and review-only tasks", () => {
  const m = compileProduct(
    "Equipment loans",
    [],
    [],
    "loan | Hand back equipment | Custodian | Verify serial > Accept return | Unknown serial | Block an unmatched serial",
  ).main;
  const task = handoff(m, [], []).tasks[0];
  assert.equal(task.screen, "Hand back equipment");
  assert.deepEqual(task.actors, ["Custodian"]);
  assert(task.fields?.length);
  assert(
    JSON.stringify(blueprint(m, { id: "m", hash: anchor.hash }, [])).includes(
      "Custodian",
    ),
  );
  assert.equal(handoff(m, [], []).executionAuthorized, false);
});

import {
  allocate,
  cents,
  confirmSplit,
  sampleRows,
  sampleBalances,
  sampleMonth,
  compareMonth,
  extractMonth,
  transitionPeriod,
  initialPeriod,
} from "../lib/month-review";
import { previewPolicy, verifyExamples } from "../lib/verification";
import { studioKey } from "../lib/studio-memory";
test("Independent examples and precision limits", () => {
  for (const item of verifyExamples()) assert(item.passed, item.name);
  for (const input of [
    "0.009",
    "-1",
    "1.2.0",
    "12,00",
    "1e4",
    "",
    "1 2",
    "NaN",
  ])
    assert.equal(cents(input), null);
  assert.equal(cents("$1,024.09"), 102409);
  assert.equal(allocate("3.00", "1.01+1.99", true).remaining, 0);
  assert.equal(allocate("3.00", "1.01+2.00", false).remaining, -1);
  assert.equal(allocate("3", "1.01+", false).valid, false);
  assert.equal(confirmSplit([], "3", "1+2", true, "Bookkeeper", 0).length, 0);
  const first = confirmSplit([], "3", "1+2", true, "Accountant", 0);
  assert.equal(confirmSplit(first, "3", "2+1", true, "Accountant", 0), first);
});
test("Period statements must reconcile separately, even with equal net", () => {
  const m = {
    receipt: 98765,
    purchase: 23332,
    refund: 1456,
    settlement: 14800,
    unknown: 0,
  };
  const rows = sampleRows(m);
  const balances = {
    Bank: { opening: 0, ending: 83965 },
    Card: { opening: 0, ending: -7076 },
  };
  const report = compareMonth(rows, balances);
  assert.deepEqual(
    [report.receipts, report.expenses, report.net, report.ready],
    [98765, 21876, 76889, true],
  );
  assert(
    !compareMonth(rows, {
      Bank: { opening: 0, ending: 83964 },
      Card: { opening: 0, ending: -7075 },
    }).ready,
  );
  assert(!compareMonth([...rows, { ...rows[0], amount: 99 }], balances).ready);
  const equal = compareMonth([...rows, { ...rows[1], ref: "P2" }], {
    ...balances,
    Card: { opening: 0, ending: -30408 },
  });
  assert.equal(equal.expenses, 45208);
  assert(equal.ready);
  assert(
    !compareMonth(
      rows.filter((r) => r.ref !== "S2"),
      balances,
    ).ready,
  );
  assert(
    !compareMonth(
      rows.map((r) => (r.ref === "F" ? { ...r, link: "missing" } : r)),
      balances,
    ).ready,
  );
  const locked = transitionPeriod(
    initialPeriod,
    "Accountant",
    report,
    1,
    "finalize",
    "",
  );
  assert.equal(
    transitionPeriod(
      locked,
      "Owner",
      report,
      1,
      "reopen",
      "Test",
      "Accountant",
    ),
    locked,
  );
  assert.equal(
    transitionPeriod(
      locked,
      "Accountant",
      report,
      2,
      "reopen",
      "Test",
      "Accountant",
    ),
    locked,
  );
  assert.equal(
    transitionPeriod(
      locked,
      "Accountant",
      report,
      1,
      "reopen",
      "Test",
      "Accountant",
    ).version,
    2,
  );
});
test("Balances alone do not authorize a close or resolve a hold", () => {
  const month = { ...sampleMonth, unknown: 7500 };
  const r = compareMonth(sampleRows(month), sampleBalances(month));
  assert.equal(r.net, 82000);
  assert.equal(r.held, 7500);
  assert(!r.ready);
  assert.equal(extractMonth("Purchase 10 and receipt 5"), null);
  assert.equal(
    extractMonth(
      "Eligible receipts 10, refund 4, purchase 3, card payment 2, unknown deposit 1, refund 2.",
    ),
    null,
  );
});
test("Scope and review keys isolate source revisions and accounts", () => {
  const k = studioKey("a", anchor, "brief");
  for (const other of [
    { ...anchor, version: 4 },
    { ...anchor, hash: "other" },
    { ...anchor, project: "other" },
  ])
    assert.notEqual(k, studioKey("a", other, "brief"));
  assert.notEqual(k, studioKey("b", anchor, "brief"));
  const conflicting = generate(
    name +
      "Allow partial allocations of receipts. Require full allocation of receipts.",
  );
  assert(previewPolicy(conflicting).blocked);
  const m = generate(name + "Require full allocation of receipts.");
  assert(previewPolicy(m).full);
  m.requirements.find(
    (r) => r.id === "REQ-DV-WARRANTY",
  )!.acceptanceCriteria[0].description = "Custom edited check";
  assert(previewPolicy(m).blocked);
});
test("Source-specific assertions and role checks survive task export", () => {
  const m = generate(
    name +
      "Upload CSV or XLSX. Review supplier refunds. Only accountants may reopen a period with a reason.",
  );
  const t = handoff(m, [], []);
  assert.equal(previewPolicy(m).reopenRole, "Accountant");
  assert(
    t.tasks.some((x) =>
      x.source.clauses.some((c) => c.source.includes("supplier refunds")),
    ),
  );
  assert(!t.tasks.some((x) => x.tests.some((k) => !k.linked)));
  assert(t.reviewBlockers.length);
});
test("An unpriced policy sentence does not hide a priced monthly example", () => {
  const brief =
    "Include confirmed warranty receipts, not every deposit appearing in a bank statement. Eligible receipts 1000, purchase 200, matching card settlement 200, refund 20 and one unidentified deposit of 70.";
  assert.deepEqual(extractMonth(brief), sampleMonth);
  assert.equal(extractMonth(brief + " Confirmed receipts 2000."), null);
});
