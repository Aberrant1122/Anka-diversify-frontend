"use client";
import { useState } from "react";
import {
  cents,
  compareMonth,
  initialPeriod,
  money,
  sampleBalances,
  sampleRows,
  transitionPeriod,
  type Month,
} from "../../lib/month-review";

const btn = "rounded-lg border px-3 py-2 min-h-11 disabled:opacity-50";
const fields = [
  "receipt",
  "purchase",
  "refund",
  "settlement",
  "unknown",
] as const;
export function MonthPreview({
  start,
  fromBrief,
  reopenRole,
  recognition,
  blocked,
}: {
  start: Month;
  fromBrief: boolean;
  reopenRole: string;
  recognition?: string;
  blocked: boolean;
}) {
  const [invoice, invoiceDate] = useState("2026-01-31"),
    [payment, paidDate] = useState("2026-02-02");
  const [expected, expect] = useState(["", ""]);
  const [amounts, edit] = useState(() =>
    fields.map((k) => (start[k] / 100).toFixed(2)),
  );
  const [role, as] = useState("Accountant"),
    [resolved, resolve] = useState(false),
    [repeat, replay] = useState(false),
    [state, save] = useState(initialPeriod),
    [reason, setReason] = useState("");
  const [missing, omit] = useState(false),
    [granted, grant] = useState(true);
  const values = amounts.map(cents);
  const valid = values.every((x) => x !== null);
  const m = Object.fromEntries(
    fields.map((k, i) => [k, values[i] ?? 0]),
  ) as Month;
  const rows = sampleRows(m).map((row) =>
    resolved && row.kind === "hold"
      ? { ...row, kind: "funding" as const }
      : row,
  );
  const reported = sampleBalances(start);
  const balances = missing ? { Bank: reported.Bank } : reported;
  const result = compareMonth(repeat ? [...rows, ...rows] : rows, balances);
  const canEdit = granted && !state.final && role === "Accountant";
  const provided = expected.some((x) => x.trim());
  const agrees =
    cents(expected[0]) === result.receipts &&
    cents(expected[1]) === result.expenses;
  const okay =
    (!provided || agrees) &&
    valid &&
    result.ready &&
    !blocked &&
    recognition !== "invoice";
  const roles = [...new Set(["Bookkeeper", "Accountant", "Owner", reopenRole])];
  return (
    <section className="min-w-0 space-y-3 rounded-xl border p-4">
      <h3 className="text-lg font-semibold">
        Month comparison · v{state.version} ·{" "}
        {state.final ? "Final simulation" : "Provisional"}
      </h3>
      <p className="text-sm">
        {fromBrief
          ? "Illustrative amounts from the brief."
          : "Synthetic example. Missing inputs are not evidence of zero."}{" "}
        USD. No posting or live approvals. Account endings are fixed to the
        original example.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label>
          Simulate role{" "}
          <select
            className={btn}
            value={role}
            onChange={(e) => as(e.target.value)}
          >
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => grant(!granted)}>
          {granted ? "Revoke sample access" : "Restore sample access"}
        </button>
      </div>
      {!granted ? (
        <p role="status">Access denied. Review and export paused.</p>
      ) : (
        <>
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer">
              Compare reporting dates
            </summary>
            <div className="grid gap-2 sm:grid-cols-2">
              <label>
                Invoice date
                <input
                  type="date"
                  className="block border p-2"
                  value={invoice}
                  onChange={(e) => invoiceDate(e.target.value)}
                />
              </label>
              <label>
                Receipt date
                <input
                  type="date"
                  className="block border p-2"
                  value={payment}
                  onChange={(e) => paidDate(e.target.value)}
                />
              </label>
            </div>
            <p>
              Invoice basis · {invoice.slice(0, 7) || "date missing"} / Receipt
              basis · {payment.slice(0, 7) || "date missing"}
            </p>
            <p>
              Selected rule · {recognition ?? "unconfirmed"}. The cash example
              below uses receipts. Changing these illustrative dates never
              alters a signed report.
            </p>
          </details>
          {recognition === "invoice" && (
            <p role="alert">
              Invoice basis needs billed amounts. This receipt example cannot
              finalize under that rule.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              "Eligible receipts",
              "Card purchase",
              "Linked refund",
              "Card payment",
              "Unidentified deposit",
            ].map((name, i) => (
              <label key={name}>
                {name}
                <input
                  className="block min-h-11 w-full rounded-lg border bg-background px-3 text-base"
                  inputMode="decimal"
                  value={amounts[i]}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const value = e.target.value;
                    edit(amounts.map((a, j) => (j === i ? value : a)));
                    resolve(false);
                  }}
                />
              </label>
            ))}
          </div>
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer">
              Check a separate reference report
            </summary>
            <p>
              Optional synthetic targets. A mismatch in either line blocks the
              simulated close, even when the net agrees.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {["Reference receipts", "Reference net expenses"].map(
                (title, i) => (
                  <label key={title}>
                    {title}
                    <input
                      className="block w-full border bg-background p-2"
                      inputMode="decimal"
                      value={expected[i]}
                      disabled={!canEdit}
                      onChange={(e) => {
                        const v = e.target.value;
                        expect(expected.map((a, j) => (j === i ? v : a)));
                      }}
                    />
                  </label>
                ),
              )}
            </div>
          </details>
          <p role="status">
            {!provided
              ? "No independent reference supplied."
              : valid && agrees
                ? "Both reference totals match."
                : "Check both reference amounts. Simulated close blocked."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={!canEdit}
              type="button"
              className={btn}
              onClick={() => replay(true)}
            >
              Replay statements
            </button>
            <button
              disabled={!canEdit}
              type="button"
              className={btn}
              onClick={() => omit(!missing)}
            >
              {missing ? "Restore statement" : "Omit card statement"}
            </button>
            <button
              disabled={!canEdit}
              type="button"
              className={btn}
              onClick={() => {
                edit(fields.map((k) => (start[k] / 100).toFixed(2)));
                omit(false);
                replay(false);
                resolve(false);
              }}
            >
              Restore amounts
            </button>
          </div>
          {!valid ? (
            <p role="alert">
              Use nonnegative amounts with at most two decimal places.
            </p>
          ) : (
            <>
              <div className="rounded-lg bg-muted p-3" aria-live="polite">
                <p>
                  Receipts {money(result.receipts)} · Expenses{" "}
                  {money(result.expenses)}
                </p>
                <strong className="text-xl">Net {money(result.net)}</strong>
                <p>
                  Held {money(result.held)} · {result.rows} rows ·{" "}
                  {result.duplicates} duplicate rows skipped
                </p>
                <p>
                  Bank ending {money(reported.Bank.ending)} · Card ending{" "}
                  {money(reported.Card.ending)}
                </p>
                {result.blockers.map((b) => (
                  <p key={b}>{b}</p>
                ))}
                {blocked && (
                  <p>Policy conflict. Return to Main before finalizing.</p>
                )}
              </div>
              {m.unknown > 0 && (
                <button
                  type="button"
                  disabled={!canEdit || resolved}
                  className={btn}
                  onClick={() => resolve(true)}
                >
                  {resolved
                    ? "Sample evidence attached · owner contribution"
                    : "Simulate evidence of owner contribution"}
                </button>
              )}
            </>
          )}
          {!state.final ? (
            <button
              type="button"
              className={btn}
              disabled={!canEdit || !okay}
              onClick={() =>
                save((s) =>
                  transitionPeriod(
                    s,
                    role,
                    result,
                    state.version,
                    "finalize",
                    "",
                  ),
                )
              }
            >
              Finalize sample
            </button>
          ) : (
            <>
              <label className="block">
                Reopening reason
                <input
                  disabled={role !== reopenRole}
                  className="block w-full rounded border bg-background p-2"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                type="button"
                className={btn}
                disabled={role !== reopenRole || !reason.trim()}
                onClick={() => {
                  save((s) =>
                    transitionPeriod(
                      s,
                      role,
                      result,
                      state.version,
                      "reopen",
                      reason,
                      reopenRole,
                    ),
                  );
                  setReason("");
                }}
              >
                Reopen sample as {reopenRole}
              </button>
            </>
          )}
          {state.history.map((h) => (
            <p key={h.version}>
              Signed sample v{h.version} · {money(h.net)}{" "}
              {h.reopened && "· Reopened · " + h.reopened}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
