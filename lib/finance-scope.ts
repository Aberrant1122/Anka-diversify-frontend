// Limit defaults to this domain. A prohibition on double counting is not an
// instruction to remove the account or its source statements.
export function financeScope(brief: string) {
  const text = brief.replace(/\s+/g, " ").trim();
  const finance =
    /\b(?:finance|accounting|bookkeeping|general ledger|profit and loss|p&l|bank statements?|warranty receipts?|card statements?)\b/i.test(
      text,
    );
  const excluded: string[] = [],
    deferred: string[] = [];
  for (const clause of text.split(/[;!]|\.(?=\s|$)|\bbut\b/i)) {
    const limit = clause.match(
      /\b(?:no |without |do not (?:add |connect |use |enable |include |alter |send |post |integrate )?|never (?:enable |connect )?|exclude |defer |skip |omit |postpone |instead of )([^,;]*.*)$/i,
    );
    if (
      /\b(?:defer|later phase|postpone|can be considered later|may be considered later|out of scope)\b/i.test(
        clause,
      )
    )
      deferred.push(clause.trim());
    else if (
      limit &&
      !/^(?:rebuilding|manually|double|record|count|treat|missing|evidence|duplicates?|reason|approval|every|extra|a second)\b/i.test(
        limit[1],
      )
    )
      excluded.push(limit[0].trim());
  }
  const denied = [...excluded, ...deferred].join(" ");
  const noBank =
    /\bbank (?:statement )?(?:files?|imports?|uploads?|statements?)\b|\b(?:no|without|exclude|skip|defer) (?:banking|banks?)\b/i.test(
      denied,
    );
  const noInvoices = /invoic|billing|receivables/i.test(
    denied.replace(/(?:do not|never) (?:send|email) invoices/gi, ""),
  );
  const noJobs = /dispatch|job import|\bjobs?\b/i.test(denied);
  const noPosting = /\bpost(?:ing|s)?\b|ledger\b/i.test(denied);
  const noWarranty = /\b(?:warranty|remittance)\b/i.test(denied);
  const focused = /\bonly (?:change|fix|update|adjust|correct|edit)\b/i.test(
    text,
  );
  const refundOnly = focused && /refund|supplier credit/i.test(text);
  const monthOnly =
    /\b(?:only (?:bank|statements?)|month comparison only|statements? only)\b/i.test(
      text,
    );
  const vendor = /dispatch\.com/i.test(text) && /dispatch\.me/i.test(text);
  const ids = ["entities", "books-access"];
  if (refundOnly) ids.push("pair");
  else {
    if (!noBank) ids.push("bank", "queue", "pair", "reconcile", "close");
    if (!noInvoices && !monthOnly) ids.push("invoice");
    if (
      !noBank &&
      !noInvoices &&
      !monthOnly &&
      !noWarranty &&
      /hvac|warranty|remittance|allocation/i.test(text)
    )
      ids.push("warranty");
    if (
      !noJobs &&
      !monthOnly &&
      /hvac|dispatch|job import|work order/i.test(text)
    )
      ids.push("jobs");
    if (!noPosting && !monthOnly) ids.push("ledger");
    if (!monthOnly && !/payables|vendor bills/i.test(denied))
      ids.push("payables");
    if (
      !noJobs &&
      !noInvoices &&
      !monthOnly &&
      /job (?:cost|margin|profitability)/i.test(text)
    )
      ids.push("margin");
  }
  const questions = [
    ...(vendor
      ? [
          "Dispatch.com and Dispatch.me differ. Which provider and authorized export are confirmed?",
        ]
      : []),
    ...(noBank
      ? [
          "Is a separate approved data source available for excluded statement inputs? Matching remains on hold.",
        ]
      : []),
    ...(refundOnly
      ? ["Which original purchase and reporting period receive the refund?"]
      : []),
    "Which company, currency and complete list of bank and card accounts define this month?",
    "Which dates apply to receipts, purchases and refunds, and can non-warranty income qualify?",
    "Who can resolve exceptions, finalize or reopen a report, and what evidence is mandatory?",
  ];
  return {
    finance,
    ids,
    excluded,
    deferred,
    noBank,
    noPosting,
    noInvoices,
    noJobs,
    vendor,
    refundOnly,
    questions: questions.slice(0, 3),
    remaining: questions.slice(3),
  };
}
export function dependencies(
  id: string,
  original: string[],
  selected: string[],
) {
  if (!selected.includes("books-access")) return original;
  switch (id) {
    case "entities":
      return ["books-access"];
    case "books-access":
      return [];
    case "close":
      return ["reconcile", "queue", "pair"];
    case "reconcile":
      return ["bank"];
    case "pair":
      return selected.includes("bank") ? ["bank"] : ["entities"];
    case "jobs":
      return ["entities"];
    case "margin":
      return [
        "invoice",
        ...(selected.includes("payables") ? ["payables"] : []),
      ];
    default:
      return original.map((d) => (d === "access" ? "books-access" : d));
  }
}

const evidenceRules = [
  [
    "BANK",
    "FILE",
    /\b(?:csv|xlsx|excel format)\b/i,
    "Use a header-only file, a missing debit column and a valid card export. Show a mapping error before any rows are accepted, then allow a corrected retry.",
  ],
  [
    "BANK",
    "DUPLICATE",
    /\bduplicate (?:imports?|counting|transactions?)\b/i,
    "Submit overlapping files. One repeated bank ID imports once. A changed amount for that ID must be reviewed.",
  ],
  [
    "QUEUE",
    "PAYER",
    /warranty (?:companies|receipts|company)|by payer/i,
    "Two payer aliases for one confirmed company must roll up together. Hold an unknown payer and record the reviewer's evidence before reuse.",
  ],
  [
    "QUEUE",
    "MERCHANT",
    /regular merchants?|merchant names|corrected categories|categoris|categoriz/i,
    "A reviewer corrects a recurring merchant. Suggest that category next time only if the reviewer separately approves a reusable rule.",
  ],
  [
    "PAIR",
    "CARD",
    /credit.card balance|card (?:payment|settlement)|payment to (?:the )?card/i,
    "With a purchase of 50 and a payment of 50, show 50 of spending. Both matched settlement entries stay out of the result.",
  ],
  [
    "PAIR",
    "CREDIT",
    /refund|reversal|supplier credit/i,
    "Given a linked supplier refund in another month, preserve the original transaction and ask which reporting date applies before recalculation.",
  ],
  [
    "CLOSE",
    "LAYOUT",
    /gross.profit|operating.profit|simple (?:monthly )?p&l/i,
    "Compare the simple export with the signed layout. Show receipts, expenses and net without additional profit sections.",
  ],
  [
    "CLOSE",
    "FILES",
    /excel or pdf|pdf export|excel and pdf/i,
    "Compare Excel and PDF totals from the same version after an approved correction. Keep the prior version available.",
  ],
  [
    "JOBS",
    "FIELDS",
    /job id|technician|completed job/i,
    "A completed job must keep its provider ID, payer, customer reference, technician, amount and state when invoice preparation begins.",
  ],
  [
    "INVOICE",
    "DELIVERY",
    /email recipient|portal submission|invoice attached/i,
    "Show the proposed recipient, PDF and attachments before dispatch. Without authority require a manual portal receipt. Never send in the pilot.",
  ],
  [
    "INVOICE",
    "LIFECYCLE",
    /submitted, rejected|invoice status/i,
    "Show pending, submitted, rejected and paid separately. A failed attempt stays actionable without creating a second invoice.",
  ],
] as const;
export function financeEvidence(brief: string) {
  const clauses = brief
    .split(/(?:[.;](?=\s|$)|[●•])/)
    .map((s) => s.replace(/\s+/g, " ").trim());
  return evidenceRules.flatMap(([flow, key, re, check]) => {
    const source = clauses.find(
      (c) =>
        re.test(c) &&
        !/\b(?:defer|postpone|may be considered later)\b/i.test(c) &&
        !c.endsWith("?"),
    );
    return source
      ? [
          {
            flow,
            key,
            check,
            source: source.slice(0, 480),
            criterion: "AC-DV-" + flow + "-" + key,
          },
        ]
      : [];
  });
}
