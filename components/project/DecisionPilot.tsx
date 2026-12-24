"use client";
import { useStudioText } from "../../lib/studio-memory";
import { useState } from "react";
import type { MainDocument } from "../../lib/workspace-api";
import {
  blankMain,
  reviewRule,
  stageRule,
  type Anchor,
} from "../../lib/decision-pilot";
import {
  explore,
  omissions,
  readSuggestion,
  suggestionPrompt,
} from "../../lib/workflow-preview";
const field = "mt-1 w-full rounded-lg border bg-background p-3 text-base";
const button =
  "min-h-11 rounded-lg border px-3 py-2 text-left font-medium hover:bg-muted disabled:opacity-50";
type Props = {
  onInclude: (line: string) => void;
  anchor: Anchor;
  main: MainDocument | null;
  draft?: MainDocument;
  brief: string;
  approved: boolean;
  blocked: boolean;
  dirty: boolean;
  onDraft: (next: MainDocument) => void;
};
export function DecisionPilot({
  anchor,
  onInclude,
  main,
  draft,
  brief,
  approved,
  blocked,
  dirty,
  onDraft,
}: Props) {
  const [input, setInput, canRecover] = useStudioText(anchor, "instruction"),
    [notice, say] = useState(""),
    [response, setResponse] = useStudioText(anchor, "suggestion");
  const available = brief.trim() && brief.length <= 12000;
  if (!available) return <p>Enter a short product brief to start a review.</p>;
  const base = main ?? draft ?? blankMain(brief);
  const proposal = reviewRule(base, anchor, input);
  const local = explore(brief);
  let suggestion = local,
    warning = "";
  if (response.trim()) {
    try {
      suggestion = readSuggestion(response, brief, anchor);
    } catch {
      warning =
        "Response ignored. Check the project, source, version and journey fields. The local suggestion is shown.";
    }
  }
  const gaps = omissions(brief, suggestion);
  const locked =
    blocked ||
    dirty ||
    !!main !== !!anchor.mainId ||
    !!anchor.mainId !== !!anchor.hash;
  const reference = dirty
    ? "Unsaved editor"
    : approved
      ? "Approved Main"
      : main
        ? "Saved Main draft"
        : "New proposal";
  return (
    <section
      className="min-w-0 space-y-3 rounded-xl border p-3"
      aria-label="Decision review"
    >
      <h3 className="font-semibold">Review a rule · Pilot</h3>
      <p className="text-sm">
        {reference} · State {anchor.version}. Review one instruction at a time.
        This step only stages an edit. Save and approval stay separate.
      </p>
      <label className="block">
        Proposed instruction
        <textarea
          aria-label="Proposed instruction"
          className={field}
          rows={2}
          maxLength={500}
          value={input}
          placeholder="Only accountants may reopen a period."
          onChange={(e) => {
            setInput(e.target.value);
            say("");
          }}
        />
      </label>
      {!proposal && input.trim() && (
        <p role="status">
          No confident match. Which role, condition and expected outcome should
          this change? Review the exact instruction manually in Main. Nothing
          changed.
        </p>
      )}
      {proposal && (
        <div className="space-y-3">
          <p className="font-medium">
            {
              {
                new: "New rule",
                review: "Review existing check",
                conflict: "Rule conflict",
                manual: "Custom rule requires manual review",
                same: "Same rule · no change",
              }[proposal.status]
            }{" "}
            · {proposal.criterion}
          </p>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="min-w-0 rounded-lg border p-3">
              <strong>{reference}</strong>
              <p>{proposal.previous ?? "No matching decision found."}</p>
              <p className="mt-2 text-sm">
                {proposal.oldCheck ?? "No saved check."}
              </p>
            </div>
            <div className="min-w-0 rounded-lg bg-muted p-3">
              <strong>Proposed</strong>
              <p>{proposal.source}</p>
              <p className="mt-2 text-sm">{proposal.check}</p>
            </div>
          </div>
          <dl className="text-sm">
            {[
              ["Actor", proposal.actor],
              ["Trigger", proposal.trigger],
              ["Condition", proposal.condition],
              ["Action", proposal.action],
              ["Exception", proposal.exception],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="inline font-semibold">{k} · </dt>
                <dd className="inline">{v}</dd>
              </div>
            ))}
          </dl>
          {locked && (
            <p>
              Staging paused. Save or discard pending edits and load the current
              Main revision first.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              onClick={() => {
                setInput("");
                say("Current rule retained. Main unchanged.");
              }}
            >
              Keep current
            </button>
            <button
              type="button"
              className={
                button +
                " bg-primary text-primary-foreground enabled:hover:bg-primary/90"
              }
              disabled={locked || ["same", "manual"].includes(proposal.status)}
              onClick={() => {
                try {
                  const next = stageRule(base, anchor, proposal, "replace");
                  onDraft(next);
                  setInput("");
                  say(
                    "Rule staged in the unsaved Main editor. Check its effect before saving.",
                  );
                } catch (e) {
                  say(
                    e instanceof Error ? e.message : "Review the latest Main.",
                  );
                }
              }}
            >
              {proposal.previous || proposal.oldCheck
                ? "Stage replacement"
                : "Stage new rule"}
            </button>
            <button
              type="button"
              className={button}
              onClick={() =>
                say(
                  canRecover
                    ? "Deferred in this tab for the same revision. Main unchanged."
                    : "Deferred in this session. Keep this page open.",
                )
              }
            >
              Defer
            </button>
          </div>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      <details className="space-y-2">
        <summary className="cursor-pointer py-2 font-semibold">
          Discover missing steps ·{" "}
          {suggestion === local ? "Local suggestion" : "Imported suggestion"}
        </summary>
        <p className="text-sm">
          Based on the brief above. Proposed roles and actions need review. This
          preview adds nothing to Main.
        </p>
        <dl className="space-y-2">
          {[
            ["Actors", suggestion.actors],
            ["Records", suggestion.records],
            ["Journey", suggestion.normal],
            ["Exception", suggestion.exception],
            ["Denied", suggestion.denied],
            ["Notification", suggestion.notify],
            ["Recovery", suggestion.recovery],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-medium">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {gaps.length > 0 && (
          <div>
            <strong>Coverage review</strong>
            {gaps.map((g) => (
              <p key={g}>{g}</p>
            ))}
          </div>
        )}
        {suggestion !== local && (
          <button
            type="button"
            className={button}
            onClick={() => {
              const safe = (value: string) =>
                value.replace(/[|>\r\n]/g, " ").trim();
              const actions = suggestion.normal
                .split(/→|>/)
                .map(safe)
                .filter(Boolean);
              if (actions.length < 2) actions.push("Verify the saved outcome");
              const line = [
                "assisted",
                "Assisted review",
                safe(suggestion.actors),
                actions.slice(0, 10).join(" > "),
                safe(suggestion.exception),
                safe(
                  [
                    suggestion.records,
                    suggestion.denied,
                    suggestion.notify,
                    suggestion.recovery,
                    ...suggestion.questions,
                  ].join(" · "),
                ),
              ].join(" | ");
              onInclude(line);
              say("Added to temporary custom journeys. Review before staging.");
            }}
          >
            Include as a draft journey
          </button>
        )}
        <strong>Open questions</strong>
        <ol className="list-decimal pl-5">
          {suggestion.questions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ol>
        <details className="space-y-2">
          <summary className="cursor-pointer py-2">
            Compare a ChatGPT suggestion
          </summary>
          <p>
            Use synthetic briefs only. Check the project identifiers before
            sharing. Nothing is sent automatically.
          </p>
          <textarea
            aria-label="Journey prompt"
            readOnly
            className={field}
            value={suggestionPrompt(brief, anchor)}
            rows={4}
          />
          <label className="block">
            Paste response JSON
            <textarea
              aria-label="Journey response"
              maxLength={40000}
              className={field}
              value={response}
              rows={3}
              onChange={(e) => setResponse(e.target.value)}
            />
          </label>
          {warning && <p role="alert">{warning}</p>}
        </details>
      </details>
    </section>
  );
}
