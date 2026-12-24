# Decision and discovery pilot

**Review branch only.** Open Product studio → Discover. Start in a disposable project with a short synthetic brief. Use **Proposed instruction** to compare one rule at a time. Use **Discover missing steps** to inspect a possible journey before using any catalog suggestions. The finance compiler and review path share the same rule parser. Mixed-domain briefs and unsupported instructions still need manual review.

## Walk through Finance

1. Enter “Anka Finance HVAC.” in Discover. Enter “Use the receipt date to recognize income.” as a proposed instruction and stage it. On an empty project the rule is staged with the candidate specification. In an existing project it changes the linked criterion in the editor. Check Main before saving. Use an isolated test workspace for any save.
2. With that Main saved, enter “Use the invoice date to recognize income.” Check the proposed month, old report treatment and earlier text. Keep discards the proposal. Defer retains input across tabs. Recovery after refresh needs available session storage and the same owner, project and exact revision. Neither changes Main. Stage replacement changes the editor only.
3. Check the allocation and period permissions pairs in inputs.json. The report date and reopen permission have distinct criterion IDs within the same requirement. No accounting software is operated by this test.
4. Try a stale revision, another project, a custom criterion and an ambiguous request. Reopen the current record and review the proposal again. Do not infer approval from a draft, an imported suggestion or a catalog default.
5. For discovery, try the lending brief. Review custody and exceptions, then inspect the questions. The optional JSON prompt includes the brief and revision identifiers. Use synthetic projects only. Nothing is transmitted automatically. Compare a response read-only or explicitly include it as a temporary journey before editing Main.

## Reproduce and review

Run from the frontend root with repository dependencies installed.

- npm test
- npm run --silent evaluate:pilot > pilot.jsonl
- npm run --silent evaluate:pilot -- --blind > blind.jsonl

The first evaluation-only commit e96bfe038c9c97ce42a551e45d82d990fd2a586a reproduces the old behavior via node --import tsx scripts/evaluate-pilot.ts. The review branch also runs the focused path. Labels are omitted and order varied in the blind export. Compare each pair before consulting expected behavior or the labeled export. Output style may reveal the route. Keep logs outside production.

Score each applicable item separately. Record an exact check or mark the item missed.

- The conflict identifies the correct rule, preserves the exact prior source and keeps the current draft intact before selection.
- The changed criterion specifies the expected positive, negative and boundary cases. Unrelated requirements stay identical.
- The control paraphrase changes nothing. An unrelated note cannot alter a financial rule.
- A discovery suggestion covers the source, denial, exceptions, recovery and notification. Count the questions in the preview. Flag unsupported assumptions.
- Record reviewer, build, case, attempt, corrections, active minutes, incremental spend and evidence. Unknown time or cost stays null. A failed critical clause prevents a pass. Give a variable provider three independent attempts on the same inputs, with expected answers hidden.

## Initial pilot evidence and limits at 1406e84

The frontend baseline was d00a5ebf6c2f0d502639ec20723b869649d7992c. Backend 2dd9a69bf7b62076f763b7928fb77158ad7779c0 is unchanged. The old path flagged zero of six reversals, including a spurious owner workflow on R06. The dedicated rule path flagged six and retained the prior draft in each case. Both stability checks and the local discovery example passed automated checks. See local-results.json for the measured sample. These are synthetic specification checks. No real calls, permissions, accounting entries or project approvals were changed.

- Existing owner-only Main revision saving and version checks remain authoritative. Rule previews are local. There is no separate persistent candidate store. Saving a changed decision still flags the full specification for a fresh backend review.
- The parser recognizes limited wording and simple permission changes. It does not reconcile arbitrary prose in historical briefs. Review unknown instructions and custom edits manually. The discovery pass uses heuristics, with at most three proposed questions per initial Finance review round. It cannot infer complete domain requirements or certify vendor integrations.
- No isolated authenticated hosted generation, independent assisted model comparison, blind human scoring or timed owner sessions were completed. Before choosing a drafting route, time three comparable owner changes, test unfamiliar wording and review the blocked routes. Do not treat this as evidence for a production rollout.
- Discard unsaved edits to recover the prior editor state. Closing the review branch leaves production on the existing release. No migrations or new services are required.


## Five-phase revision for a monthly comparison

Use a disposable internal Finance project. Paste this synthetic example in Discover.

> Anka Finance HVAC. Import CSV statements. Include confirmed warranty receipts, not every deposit appearing in a bank statement. Eligible warranty receipts 1000, purchase 200, matching card settlement 200, refund 20 and one unidentified deposit of 70. Require full allocation of receipts. Payroll automation may be considered later.

| Area | Where to check | Expected evidence |
| --- | --- | --- |
| Scope | Discover and Specification | Keep statement intake and account reconciliation. Leave unrelated employee attendance and website intake out. Check the numerical example and three initial questions. |
| Memory | Discover | Defer a proposed change. Return from Research. Verify the exact instruction. A new version must not inherit a stale proposal. Save through Main for durable history. |
| Behavior | Prototype → Warranty remittance | Use Receipt 100 with 80 + 50, then 60 + 35 and 60 + 40. Expect 30 excess, 5 left and zero. The first two must block full allocation. Retry gives one confirmation. |
| Handoff | Chat & Codex | Inspect structured screen, inferred fields, actors, source, steps, recovery, rules and unresolved blockers. Export never authorizes work. |
| Outcomes | Prototype → Period close and reports, then Audit | Verify 820 provisional and 70 held. Replay adds nothing. Simulate funding evidence, then try reference amounts 1010 and 190. Close remains blocked until both individual targets agree. Only the simulated accountant may finalize. Require a reopening reason and retain v1. |

Run npm test and review tests/finance-review.test.ts. The assisted eight-journey fixture is evaluated separately from free-text discovery. Screen, actor and field proposals need human confirmation. Period and allocation simulations are temporary, in cents, and do not write to any external system. The local example checks cannot measure hosted AI quality or prove real account permissions. The backend continues to invalidate broadly when decisions change.

For historical comparison, local-results.json is the original sample. The evaluation runner now labels the current compiler and guided route separately. Do not compare a new compiler against itself as a pre-change baseline.
