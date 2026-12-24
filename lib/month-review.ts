// Pure, synthetic comparisons. No ledger access or side effects.
export function cents(value: string) {
  const normalized = value.trim().replace(/^\$/, "");
  if (!/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(normalized))
    return null;
  const [whole, fraction = ""] = normalized.replaceAll(",", "").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export const money = (v: number) =>
  (v < 0 ? "−$" : "$") + (Math.abs(v) / 100).toFixed(2);
export function allocate(receipt: string, allocation: string, full: boolean) {
  const paid = cents(receipt.replace(/^receipt\s+/i, ""));
  const lines = allocation.split("+").map(cents);
  if (!paid || lines.length > 20 || lines.some((x) => x === null || x <= 0))
    return {
      valid: false,
      remaining: null,
      message:
        "Enter a positive receipt and each allocation separated by +, with up to two decimals.",
    };
  const remaining = paid - (lines as number[]).reduce((a, b) => a + b, 0);
  return {
    remaining,
    valid: remaining >= 0 && (!full || remaining === 0),
    message:
      remaining < 0
        ? "Over by " + money(-remaining) + ". Reduce an allocation."
        : remaining
          ? money(remaining) +
            " unapplied." +
            (full
              ? " Full allocation required."
              : " Review the remaining balance.")
          : "Balanced · $0.00 unapplied.",
  };
}
export type Month = {
  receipt: number;
  purchase: number;
  refund: number;
  settlement: number;
  unknown: number;
};
export const sampleMonth: Month = {
  receipt: 100000,
  purchase: 20000,
  refund: 2000,
  settlement: 20000,
  unknown: 7000,
};
export function extractMonth(brief: string): Month | null {
  const fields = [
    /\b(?:eligible|confirmed)(?: warranty)? receipts?\s*(?:of |[:=] *)?/i,
    /\b(?:card )?purchase\s*(?:of |[:=] *)?/i,
    /\brefund\s*(?:of |[:=] *)?/i,
    /\b(?:card settlement|card payment)\s*(?:of |[:=] *)?/i,
    /\b(?:unknown|unidentified) deposit\s*(?:of |[:=] *)?/i,
  ];
  const amounts = fields.map((re) => {
    const hits = [...brief.matchAll(new RegExp(re.source, "gi"))].filter(
      (match) => /^[$+\d-]/.test(brief.slice(match.index! + match[0].length)),
    );
    if (hits.length !== 1) return null;
    const tail = brief.slice(hits[0].index! + hits[0][0].length);
    return cents(
      tail.match(/^(\$?\d+(?:,\d{3})*(?:\.\d+)?)(?=$|\s|[,.;](?!\d))/)?.[1] ??
        "",
    );
  });
  if (amounts.some((x) => x === null)) return null;
  const [receipt, purchase, refund, settlement, unknown] = amounts as number[];
  return { receipt, purchase, refund, settlement, unknown };
}
export type StatementLine = {
  account: string;
  ref: string;
  amount: number;
  kind: "eligible" | "purchase" | "refund" | "transfer" | "hold" | "funding";
  link?: string;
};
export type Balance = { opening: number; ending: number };
export function sampleRows(m: Month): StatementLine[] {
  return [
    { account: "Bank", ref: "R", amount: m.receipt, kind: "eligible" },
    { account: "Card", ref: "P", amount: -m.purchase, kind: "purchase" },
    { account: "Card", ref: "F", amount: m.refund, kind: "refund", link: "P" },
    {
      account: "Bank",
      ref: "S1",
      amount: -m.settlement,
      kind: "transfer",
      link: "S2",
    },
    {
      account: "Card",
      ref: "S2",
      amount: m.settlement,
      kind: "transfer",
      link: "S1",
    },
    { account: "Bank", ref: "H", amount: m.unknown, kind: "hold" },
  ].filter((x) => x.amount !== 0) as StatementLine[];
}
export function compareMonth(
  rows: StatementLine[],
  balances: Record<string, Balance>,
) {
  const unique = new Map<string, StatementLine>(),
    blockers = new Set<string>(),
    moves = new Map<string, number>(),
    credited = new Map<string, number>();
  const key = (account: string, ref: string) => JSON.stringify([account, ref]);
  let duplicates = 0,
    receipts = 0,
    expenses = 0,
    held = 0;
  for (const row of rows) {
    if (
      !row.account.trim() ||
      !row.ref.trim() ||
      !Number.isSafeInteger(row.amount) ||
      !row.amount
    ) {
      blockers.add("Invalid source row");
      continue;
    }
    const id = key(row.account, row.ref),
      old = unique.get(id);
    if (old) {
      if (
        old.amount !== row.amount ||
        old.kind !== row.kind ||
        old.link !== row.link
      )
        blockers.add("Conflicting reference " + row.ref);
      else duplicates++;
      continue;
    }
    unique.set(id, row);
  }
  const transfers = new Map<string, StatementLine[]>();
  for (const r of unique.values())
    if (r.kind === "transfer")
      transfers.set(r.ref, [...(transfers.get(r.ref) ?? []), r]);
  for (const row of unique.values()) {
    const { account, ref, amount, kind, link } = row;
    moves.set(account, (moves.get(account) ?? 0) + amount);
    if (kind === "eligible" && amount > 0) receipts += amount;
    else if (kind === "purchase" && amount < 0) expenses -= amount;
    else if (kind === "refund") {
      const target = key(account, link ?? ""),
        total = (credited.get(target) ?? 0) + amount;
      const original = unique.get(target);
      if (
        !original ||
        original.kind !== "purchase" ||
        amount <= 0 ||
        total > -original.amount
      )
        blockers.add("Review refund " + ref);
      else {
        expenses -= amount;
        credited.set(target, total);
      }
    } else if (kind === "transfer") {
      const pair = transfers.get(link ?? "");
      if (
        pair?.length !== 1 ||
        transfers.get(ref)?.length !== 1 ||
        pair[0].account === account ||
        pair[0].link !== ref ||
        pair[0].amount !== -amount
      )
        blockers.add("Unpaired transfer " + ref);
    } else if (kind === "funding" && amount > 0) {
      continue;
    } else {
      held += amount;
      blockers.add("Unresolved source " + ref);
    }
  }
  if (!unique.size) blockers.add("No statement evidence");
  for (const account of new Set([...moves.keys(), ...Object.keys(balances)])) {
    const b = balances[account];
    if (
      !moves.has(account) ||
      !b ||
      !Number.isSafeInteger(b.opening) ||
      !Number.isSafeInteger(b.ending) ||
      !Number.isSafeInteger(b.opening + moves.get(account)!) ||
      b.opening + moves.get(account)! !== b.ending
    )
      blockers.add("Missing statement or variance · " + account);
  }
  if (
    ![receipts, expenses, receipts - expenses, held].every(Number.isSafeInteger)
  )
    blockers.add("Totals exceed supported precision");
  return {
    receipts,
    expenses,
    net: receipts - expenses,
    held,
    duplicates,
    rows: unique.size,
    blockers: [...blockers],
    ready: !blockers.size,
  };
}
export function sampleBalances(m: Month) {
  return {
    Bank: { opening: 0, ending: m.receipt - m.settlement + m.unknown },
    Card: { opening: 0, ending: m.settlement - m.purchase + m.refund },
  };
}
export function expectedMonth(m: Month) {
  const r = compareMonth(sampleRows(m), sampleBalances(m));
  return (
    "Provisional comparison · " +
    money(r.receipts) +
    " eligible receipts less " +
    money(r.expenses) +
    " net expenses = " +
    money(r.net) +
    ". Exclude the paired " +
    money(m.settlement) +
    " settlement. " +
    (m.unknown
      ? "Hold " + money(m.unknown) + " outside income and block finalization."
      : "Check all account balances and unresolved rows before review.")
  );
}

export type MonthState = {
  version: number;
  final: boolean;
  history: { version: number; net: number; reopened?: string }[];
};
export const initialPeriod: MonthState = {
  version: 1,
  final: false,
  history: [],
};
export function transitionPeriod(
  current: MonthState,
  role: string,
  result: ReturnType<typeof compareMonth>,
  expectedVersion: number,
  action: "finalize" | "reopen",
  reason: string,
  reopenRole = "Owner",
): MonthState {
  if (expectedVersion !== current.version) return current;
  if (action === "finalize") {
    if (current.final || role !== "Accountant" || !result.ready) return current;
    return {
      ...current,
      final: true,
      history: [
        ...current.history,
        { version: current.version, net: result.net },
      ],
    };
  }
  if (!current.final || role !== reopenRole || !reason.trim()) return current;
  return {
    version: current.version + 1,
    final: false,
    history: current.history.map((entry) =>
      entry.version === current.version
        ? { ...entry, reopened: reason.trim() }
        : entry,
    ),
  };
}
export type SplitRecord = {
  receipt: string;
  lines: string;
  remaining: number;
  version: number;
};
export function confirmSplit(
  history: SplitRecord[],
  receipt: string,
  lines: string,
  full: boolean,
  role: string,
  expected: number,
) {
  const test = allocate(receipt, lines, full);
  if (
    !test.valid ||
    test.remaining === null ||
    role !== "Accountant" ||
    history.length !== expected
  )
    return history;
  const previous = history.at(-1);
  if (previous && previous.receipt === receipt && previous.lines === lines)
    return history;
  return [
    ...history,
    { receipt, lines, remaining: test.remaining, version: expected + 1 },
  ];
}
