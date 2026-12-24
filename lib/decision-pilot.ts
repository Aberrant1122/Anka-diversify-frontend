import type { MainDocument } from "./workspace-api";
import { details } from "./discovery";

export type Anchor = {
  project: string;
  version: number;
  mainId: string | null;
  hash: string | null;
};
export const sameAnchor = (a: Anchor, b: Anchor) =>
  a.project === b.project &&
  a.version === b.version &&
  a.mainId === b.mainId &&
  a.hash === b.hash;
export function blankMain(brief: string): MainDocument {
  if (!brief.trim() || brief.length > 12000)
    throw Error("Enter a brief up to 12,000 characters.");
  return {
    schemaVersion: 1,
    brief: brief.trim(),
    purpose: brief.trim(),
    requirements: [],
    decisions: [],
    questions: [],
    constraints: [],
    exclusions: [],
    features: [],
    journeys: [],
    legacySources: [],
  };
}
function policy(
  key: string,
  flow: string,
  value: string,
  actor: string,
  trigger: string,
  condition: string,
  action: string,
  exception: string,
  check: string,
) {
  const requirement = "REQ-DV-" + flow;
  const criterion =
    "AC-DV-" +
    flow +
    "-" +
    (flow === "CLOSE" ||
    ["ELIGIBILITY", "SETTLEMENT", "REFUND", "OUTBOUND"].includes(key)
      ? key
      : "1");
  return {
    key,
    requirement,
    criterion,
    value,
    actor,
    trigger,
    condition,
    action,
    exception,
    check,
  };
}
// Recognize positive, single instructions only. Unknown wording goes to manual review.
function parse(text: string): ReturnType<typeof policy> | null {
  const line = text
    .trim()
    .replace(/\.$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (
    /^(?:recognize|recognise|record) (?:income|revenue) when (?:the )?(?:warranty )?(?:payment|receipt) (?:lands in|reaches|posts to) (?:our |the )?bank account$/.test(
      line,
    )
  )
    return parse("Use the receipt date to recognize income.");
  if (
    /^(?:count|include|recognize|recognise) only (?:confirmed|verified) (?:home )?warranty (?:receipts|deposits)$/.test(
      line,
    )
  )
    return policy(
      "ELIGIBILITY",
      "QUEUE",
      "confirmed",
      "Accountant",
      "Review incoming funds",
      "Payer and evidence confirmed",
      "Recognize eligible warranty income",
      "Hold unknown sources outside the result.",
      "Count only confirmed warranty receipts by payer. An unknown deposit stays visible without increasing income.",
    );
  if (
    /^(?:exclude|omit) (?:payments to (?:our |the )?(?:own )?credit card|(?:our )?credit[- ]card payments) from expenses$/.test(
      line,
    )
  )
    return policy(
      "SETTLEMENT",
      "PAIR",
      "paired",
      "Bookkeeper",
      "Statement review",
      "Both legs match",
      "Exclude the settlement from expenses",
      "Hold unmatched legs.",
      "Count the purchase once. Pair the bank debit with the card credit for zero additional expense.",
    );
  if (
    /^(?:match|link) (?:a |each )?(?:supplier )?refunds? to (?:its |the |their )?original purchases?$/.test(
      line,
    )
  )
    return policy(
      "REFUND",
      "PAIR",
      "linked",
      "Accountant",
      "Refund arrives",
      "Original purchase identified",
      "Reduce the original category",
      "Hold unmatched credits.",
      "A linked refund of 20 reduces the original 200 expense to 180. Reject duplicate refunds.",
    );
  if (
    /^(?:block|prevent) (?:month close|finalization) (?:if|when) (?:any|an) account is missing$/.test(
      line,
    )
  )
    return policy(
      "COVERAGE",
      "CLOSE",
      "required",
      "Accountant",
      "Close request",
      "All accounts present",
      "Verify every statement",
      "Block a missing account.",
      "Even if net profit agrees, a missing account or an unexplained difference blocks finalization.",
    );
  if (
    /^(?:do not|never) (?:send|email) invoices (?:during|in) (?:the )?pilot$/.test(
      line,
    )
  )
    return policy(
      "OUTBOUND",
      "INVOICE",
      "off",
      "Billing reviewer",
      "Pilot invoice preview",
      "Pilot is active",
      "Prepare draft only",
      "No external sends.",
      "During the pilot, no send or retry may leave the workspace. Keep the attachment as a draft.",
    );
  const count = line.match(
    /^(?:automatically )?(?:mark contacts? inactive|inactivate contacts?|retire contacts?)(?: automatically)? after (\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten) (?:unanswered|missed) calls?$/,
  );
  const manual =
    /^(?:(?:inactivate|retire) contacts? (?:only by hand|manually(?: only)?)|manual contact cleanup only|people decide when to retire contacts|only (?:people|agents) (?:can|may) (?:retire contacts|mark contacts inactive))$/.test(
      line,
    );
  if (count || manual) {
    const n = count
      ? Number(count[1]) ||
        "zero one two three four five six seven eight nine ten"
          .split(" ")
          .indexOf(count[1])
      : 0;
    if (count && n <= 0) return null;
    return policy(
      "RETIRE",
      "INACTIVE",
      n ? String(n) : "manual",
      n ? "System" : "Assigned agent",
      n ? "Unanswered call" : "Manual confirmation",
      n ? "At least " + n + " distinct unanswered calls" : "Only by hand",
      "Move an eligible contact to inactive",
      "Protected contacts stay active. Reject stale ownership and duplicate events.",
      (n
        ? n -
          1 +
          " unanswered calls leave the contact active. " +
          n +
          " unanswered calls make the contact inactive once."
        : "Only manual confirmation changes status. Repeated calls alone have no effect.") +
        " A protected record leaves the entire batch unchanged.",
    );
  }
  const close =
    /^trainees? (?:may|can) close deals? without (?:a )?manager(?:'s)? approval$/.test(
      line,
    );
  if (close || /^trainees? (?:may|can) only book appointments?$/.test(line))
    return policy(
      "AUTHORITY",
      "TRAINING",
      close ? "close" : "book",
      "Trainee",
      "Closing an assigned deal",
      "Current business grant",
      close ? "Close without manager approval" : "Book appointments only",
      "Revoked access always blocks the request.",
      "Keep appointment booking. " +
        (close
          ? "Allow closing without manager approval"
          : "Deny closing and pricing") +
        " on screen and at the service. Deny a revoked grant in both places.",
    );
  const frames = line.match(
    /^copy (?:edits|changes) require (?:new |fresh )?approval of (linked frames only|every frame|all frames)$/,
  );
  if (frames) {
    const all = frames[1] !== "linked frames only";
    return policy(
      "FRAMES",
      "HANDOFF",
      all ? "all" : "linked",
      "Copy reviewer",
      "Copy revision changes",
      all ? "All project frames" : "Only linked frames",
      "Request fresh approval",
      "Preserve historical approvals and other projects.",
      "Return the linked frame for review. An unrelated frame " +
        (all ? "also requires review." : "stays valid.") +
        " Retain both earlier versions.",
    );
  }
  const date = line.match(
    /^use (?:the )?(receipt|invoice|payment) date to recogni[sz]e (?:income|revenue)$/,
  );
  if (date) {
    const invoice = date[1] === "invoice";
    return policy(
      "RECOGNITION",
      "CLOSE",
      date[1],
      "Report reviewer",
      "Build management report",
      "Use " + date[1] + " date",
      "Select reporting period",
      "Missing date goes to review. No ledger posting.",
      "Invoice January 31 and receive February 2. Include once in " +
        (invoice ? "January only" : "February only") +
        " and retain the prior report unchanged.",
    );
  }
  const allocation = line.match(
    /^(allow partial|require full) allocations? of receipts?$/,
  );
  if (allocation) {
    const full = allocation[1] === "require full";
    return policy(
      "ALLOCATION",
      "WARRANTY",
      full ? "full" : "partial",
      "Bookkeeper",
      "Finalize a receipt",
      full ? "No residual" : "Partial allocation allowed",
      "Allocate to invoices",
      "Reject over-allocation and duplicate application.",
      "Receive 100 and allocate 95. " +
        (full
          ? "Block finalization with 5 outstanding. No write-off."
          : "Allow completion with 5 unapplied. No write-off.") +
        " Reject an allocation of 101.",
    );
  }
  const role = line.match(
    /^only (accountants?|owners?|controllers?|managers?|reviewers?) (?:can|may) reopen (?:a |the |an accounting )?periods?( with a reason)?$/,
  );
  if (role) {
    const who = role[1].replace(/s$/, "") + "s";
    return policy(
      "REOPEN",
      "CLOSE",
      who + (role[2] ?? ""),
      who,
      "Reopen request",
      "Closed period in the active company",
      role[2]
        ? "Reopen only with a recorded reason"
        : "Reopen under the selected authority",
      "Deny other roles, revoked users and other companies.",
      "Allow " +
        who +
        " and deny " +
        (who === "owners" ? "accountants" : "owners") +
        " and every other role at the screen and service. Preserve other entities and prior snapshots." +
        (role[2] ? " Reject an empty reason." : ""),
    );
  }
  // Reuse a stable action key for role changes outside the domain examples.
  const permission = line.match(
    /^only ([a-z]+(?: [a-z]+)?) (?:may|can) ((?:approve|reject|refund|release|publish|archive|restore|cancel|edit|export|issue|close|transfer|sign|delete) (?:[a-z]+ ){0,3}[a-z]+)$/,
  );
  if (
    permission &&
    !/\b(if|not|no|never|unless|or|and|except|when|after|before|without|until|with|during|for|on)\b/.test(
      line,
    )
  ) {
    const [, who, action] = permission;
    const key = "PERMIT-" + action.toUpperCase().replace(/ /g, "-");
    return policy(
      key,
      key,
      who,
      who,
      "Request to " + action,
      "Current authorized project role",
      action,
      "No access after revocation or outside this project.",
      "Allow " +
        who +
        " to " +
        action +
        ". Deny every other role on screen and at the service. Retain the record after denial.",
    );
  }
  return null;
}
export function reviewRule(main: MainDocument, anchor: Anchor, input: string) {
  const source = input.trim(),
    next = parse(source);
  if (!next || source.length > 500) return null;
  const decisionId = "DEC-DV-" + next.key;
  const matches = main.decisions.filter(
    (d) => d.id === decisionId || parse(d.description)?.key === next.key,
  );
  const fromBrief = matches.length
    ? []
    : ruleSources(main.brief).filter((r) => r.key === next.key);
  const previous = matches[0]?.description ?? fromBrief[0]?.source;
  const prior = previous ? parse(previous) : null;
  const row = main.requirements.find((x) => x.id === next.requirement);
  const old = row?.acceptanceCriteria.find((x) => x.id === next.criterion);
  const preset = details(next.requirement);
  const unsafe =
    matches.length > 1 ||
    new Set(fromBrief.map((r) => r.value)).size > 1 ||
    (previous && prior?.key !== next.key) ||
    (old &&
      old.description !== prior?.check &&
      old.description !== preset?.outcome &&
      old.description !== next.check) ||
    main.requirements.some(
      (r) =>
        r !== row && r.acceptanceCriteria.some((c) => c.id === next.criterion),
    );
  const status = unsafe
    ? "manual"
    : prior?.value === next.value && old?.description === next.check
      ? "same"
      : prior && prior.value !== next.value
        ? "conflict"
        : old && old.description !== next.check
          ? "review"
          : "new";
  return {
    ...next,
    source,
    previous,
    decision: matches[0]?.id ?? decisionId,
    oldCheck: old?.description,
    status,
    anchor: { ...anchor },
  };
}
export type Candidate = NonNullable<ReturnType<typeof reviewRule>>;
export function stageRule(
  main: MainDocument,
  anchor: Anchor,
  candidate: Candidate,
  choice: "replace" | "keep" | "defer",
) {
  if (choice !== "replace") return main;
  if (
    !sameAnchor(candidate.anchor, anchor) ||
    !anchor.project ||
    !!anchor.mainId !== !!anchor.hash ||
    JSON.stringify(candidate) !==
      JSON.stringify(reviewRule(main, anchor, candidate.source))
  )
    throw Error("Project or revision changed. Review the latest Main.");
  if (candidate.status === "manual")
    throw Error(
      "Reconcile the existing custom rule in Main before replacing it.",
    );
  if (candidate.status === "same") return main;
  const output = structuredClone(main);
  const existing = output.decisions.find((d) => d.id === candidate.decision);
  if (existing) existing.description = candidate.source;
  else
    output.decisions.push({
      id: candidate.decision,
      description: candidate.source,
    });
  let row = output.requirements.find((r) => r.id === candidate.requirement);
  if (!row) {
    row = {
      id: candidate.requirement,
      description:
        details(candidate.requirement)?.name ??
        "Permission to " + candidate.action,
      acceptanceCriteria: [],
    };
    output.requirements.push(row);
  }
  const check = row.acceptanceCriteria.find(
    (c) => c.id === candidate.criterion,
  );
  if (check) check.description = candidate.check;
  else
    row.acceptanceCriteria.push({
      id: candidate.criterion,
      description: candidate.check,
    });
  // Neutralize only known catalog wording that could contradict a chosen policy.
  const flow = candidate.requirement.slice(4);
  if (candidate.key === "RETIRE" || candidate.key === "AUTHORITY") {
    const neutral = (s: string) =>
      candidate.key === "RETIRE"
        ? s
            .replace(/^Manual contact cleanup/, "Contact status")
            .replace("Agent · Confirm manual move", "Apply eligibility rule")
        : s
            .replace(/^Appointment-only permissions/, "Trainee permissions")
            .replace(
              "Trainee opens a direct close request",
              "Trainee with revoked access opens a direct close request",
            );
    row.description = neutral(row.description);
    for (const item of [...output.features, ...output.journeys])
      if (item.id === "FEAT-" + flow || item.id === "JOURNEY-" + flow)
        item.description = neutral(item.description);
    if (candidate.key === "AUTHORITY") {
      const denial = row.acceptanceCriteria.find(
        (c) => c.id === "AC-DV-TRAINING-3",
      );
      if (
        denial?.description.startsWith(
          "Trainee opens a direct close request → Deny the operation",
        )
      )
        denial.description = neutral(denial.description);
    } else
      output.constraints = output.constraints
        .filter(
          (s) =>
            s !==
            "Only an explicit user action may mark a contact inactive. Do not automate this by age or attempt count.",
        )
        .map(neutral);
  }
  if (new TextEncoder().encode(JSON.stringify(output)).length > 256000)
    throw Error("Split this change before staging it.");
  return output;
}

// Bulk catalog additions must not silently reset an explicitly reviewed rule.
export function lostRules(saved: MainDocument | null, draft: MainDocument) {
  return (
    saved?.decisions.flatMap((d) => {
      const rule = parse(d.description);
      if (!rule) return [];
      const find = (main: MainDocument) =>
        main.requirements
          .find((r) => r.id === rule.requirement)
          ?.acceptanceCriteria.find((c) => c.id === rule.criterion)
          ?.description;
      if (find(saved) !== rule.check) return [];
      const sameDecision = draft.decisions.some(
        (v) => v.id === d.id && v.description === d.description,
      );
      const conflicting = draft.decisions.some(
        (v) => v.id !== d.id && parse(v.description)?.key === rule.key,
      );
      const manualDefault =
        rule.key === "RETIRE" &&
        rule.value !== "manual" &&
        draft.constraints.some((s) =>
          s.startsWith(
            "Only an explicit user action may mark a contact inactive.",
          ),
        );
      return sameDecision &&
        !conflicting &&
        !manualDefault &&
        find(draft) === rule.check
        ? []
        : [rule.criterion];
    }) ?? []
  );
}

export function ruleSources(text: string) {
  return text
    .split(/(?:[.;](?=\s|$)|\n)/)
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 500)
    .map((s) => s + (text.includes(s + ".") ? "." : ""))
    .flatMap((source) => {
      const rule = parse(source);
      return rule ? [{ ...rule, source }] : [];
    });
}
export function recordedRules(main: MainDocument) {
  return main.decisions.flatMap((d) => {
    const rule = parse(d.description);
    return rule ? [{ ...rule, source: d.description, id: d.id }] : [];
  });
}
export function applyInstructions(main: MainDocument, gaps: string[]) {
  const anchor = {
    project: "local-proposal",
    version: 0,
    mainId: null,
    hash: null,
  };
  const instructions = [...ruleSources(main.brief), ...recordedRules(main)];
  const seen = new Set<string>();
  let out = main;
  for (const instruction of instructions) {
    if (seen.has(instruction.key)) continue;
    seen.add(instruction.key);
    const others = instructions.filter((t) => t.key === instruction.key);
    const conflict = others.some((x) => x.value !== instruction.value);
    const proposal = reviewRule(out, anchor, instruction.source);
    if (
      conflict ||
      !proposal ||
      proposal.status === "manual" ||
      !out.requirements.some((r) => r.id === instruction.requirement)
    ) {
      const question =
        "Resolve " +
        instruction.key.toLowerCase() +
        " before staging. Check scope and competing instructions · " +
        others.map((s) => s.source).join(" / ");
      gaps.push(question);
      out.questions.unshift({
        id: "Q-RULE-" + instruction.key,
        question,
        blocking: true,
      });
      continue;
    }
    out = stageRule(out, anchor, proposal, "replace");
  }
  return out;
}
