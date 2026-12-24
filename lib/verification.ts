import type { MainDocument } from "./workspace-api";
import { recordedRules } from "./decision-pilot";
import {
  allocate,
  compareMonth,
  confirmSplit,
  initialPeriod,
  sampleMonth,
  sampleRows,
  sampleBalances,
  transitionPeriod,
} from "./month-review";
// Independent expected values. Do not compute the oracle with the implementation.
export function verifyExamples() {
  const rows = sampleRows(sampleMonth),
    balances = sampleBalances(sampleMonth);
  const held = compareMonth(rows, balances);
  const twice = compareMonth([...rows, ...rows], balances);
  const cleared = compareMonth(
    rows.map((r) =>
      r.kind === "hold" ? { ...r, kind: "funding" as const } : r,
    ),
    balances,
  );
  const signed = transitionPeriod(
    initialPeriod,
    "Accountant",
    cleared,
    1,
    "finalize",
    "",
  );
  const reopen = transitionPeriod(
    signed,
    "Owner",
    cleared,
    1,
    "reopen",
    "Correction",
  );
  const split = confirmSplit([], "100", "60 + 40", true, "Accountant", 0);
  const over = allocate("100", "80 + 50", true);
  return [
    {
      name: "Reject $30 excess on a $100 receipt",
      passed: !over.valid && over.remaining === -3000,
    },
    {
      name: "$5 residual blocks full allocation only",
      passed:
        !allocate("100", "60+35", true).valid &&
        allocate("100", "60+35", false).valid &&
        allocate("100", "60+35", false).remaining === 500,
    },
    {
      name: "Balanced retry records one confirmation",
      passed:
        split.length === 1 &&
        split[0].remaining === 0 &&
        confirmSplit(split, "100", "60 + 40", true, "Accountant", 1).length ===
          1,
    },
    {
      name: "$180 expenses and $820 result with $70 held",
      passed:
        held.expenses === 18000 &&
        held.net === 82000 &&
        held.held === 7000 &&
        !held.ready &&
        !transitionPeriod(initialPeriod, "Accountant", held, 1, "finalize", "")
          .final,
    },
    {
      name: "Replay adds no rows or income",
      passed:
        twice.duplicates === 6 &&
        twice.rows === 6 &&
        twice.receipts === 100000 &&
        twice.net === 82000,
    },
    {
      name: "Missing account or unauthorized close is blocked",
      passed:
        !compareMonth(rows.slice(0, 1), balances).ready &&
        !transitionPeriod(
          initialPeriod,
          "Bookkeeper",
          cleared,
          1,
          "finalize",
          "",
        ).final,
    },
    {
      name: "Reasoned reopening retains version 1",
      passed:
        signed.final &&
        transitionPeriod(signed, "Owner", cleared, 1, "reopen", "") ===
          signed &&
        reopen.version === 2 &&
        reopen.history[0].net === 82000,
    },
  ];
}
export function previewPolicy(main: MainDocument) {
  const rules = recordedRules(main);
  const byKey = (key: string) => rules.find((r) => r.key === key);
  const blocked =
    main.questions.some((q) => q.id.startsWith("Q-RULE-")) ||
    rules.some(
      (r) =>
        !main.requirements
          .find((t) => t.id === r.requirement)
          ?.acceptanceCriteria.some(
            (k) => k.id === r.criterion && k.description === r.check,
          ),
    );
  const actor = byKey("REOPEN")?.actor.replace(/s$/, "") ?? "owner";
  return {
    full: byKey("ALLOCATION")?.value === "full",
    blocked,
    reopenRole: actor[0].toUpperCase() + actor.slice(1),
    recognition: byKey("RECOGNITION")?.value,
  };
}
