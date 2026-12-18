import type {WorkspaceView,MainDocument,ArchitectureDocument} from './workspace-api';

// Check these observations against the selected project's own indexed revision.
// No project records, personal data or blanket approvals belong in the catalogue.
const os="https://github.com/sobanahmad001-hash/anka-os/blob/0756bf146c964cea8d03e29b17231983134a6b2b/src/";
const engineering="https://github.com/Aberrant1122/Anka-diversify-frontend/blob/49b5925ccbf8f4c17a80c68dd677b5651f61d1d8/";
export const library=[
 {area:'Sphere',name:'Review a shared milestone',source:os+'data/managerFlow.js',test:os+'data/managerFlow.test.js',
 user:'Delivery manager',observed:'Project Work reads milestone decisions and page dependencies. A design dependency can still allow copy preparation.',
 reuse:'Use the existing pipeline and page progress. Keep the project ID and selected version on every handoff.',
 steps:['Open the project','Review the shared milestone','Recheck each page'],
 exception:'A selected design is stale. Identify that page and preserve unrelated approvals.',
 outcome:'Three pages with one shared dependency give one decision. A separate hold remains. Nothing is published.'},
 {area:'Sales',name:'Reconcile a promise',source:os+'data/salesWork.js',test:os+'data/salesWork.test.js',
 user:'Sales manager',observed:'The Sales queue uses the next open task, due date, contact owner, decline and meeting status.',
 reuse:'Reuse the existing record and queue. Check the latest outcome before suggesting contact or reassignment.',
 steps:['Open a due promise','Check later activity','Confirm the next action'],
 exception:'The task is still open after a reply. Reconcile the earlier outcome before suggesting outreach.',
 outcome:'The original promise and activity remain linked. No contact or ownership change occurs during review.'},
 {area:'People',name:'Check delivery cover',source:os+'data/peopleCoverage.js',test:os+'data/peopleCoverage.test.js',
 user:'Operations manager',observed:'Coverage combines confirmed account links with recent status and existing work. People owns the employment record.',
 reuse:'Read minimum availability and status age. Keep individual details inside People.',
 steps:['Check the pairing','Review availability','Identify work that needs cover'],
 exception:'The last update is stale or unpaired. Ask People to verify before routing.',
 outcome:'Unavailable capacity is flagged and existing assignments stay intact.'},
 {area:'Anka OS',name:'Trace an owner decision',source:os+'data/ownerWorkshop.js',test:os+'data/ownerWorkshop.test.js',
 user:'Owner',observed:'The Owner Workshop reads the Sales board and Sphere project snapshots. Projects can fail to load independently.',
 reuse:'Keep source links to existing tasks. Show check time and missing coverage.',
 steps:['Refresh the workshop','Inspect the source','Return to the decision'],
 exception:'One source is missing. Mark the view partial and keep independent work visible.',
 outcome:'The owner reaches the underlying record once. A missing source cannot appear as a cleared backlog.'},
 {area:'Diversify',name:'Recover an engineering assignment',source:engineering+'components/project/NativeAssignmentPanel.tsx',test:engineering+'tests/workspace-drafts.test.ts',
 user:'Product owner',observed:'Main and Architecture revisions determine the assignment scope. Evidence and release history belong to that assignment.',
 reuse:'Reuse version checks, repository bindings, the receipt form and recovery observations.',
 steps:['Read saved requirements','Verify files and baseline','Inspect receipts and release'],
 exception:'A document revision changed. Stop the old assignment and review the revised scope.',
 outcome:'A new session can recover the same criterion and identify missing deployment or user proof.'}
];
export type Pattern=typeof library[number];
export type Discovery={user:string;problem:string;observed:string;proposal:string;exception:string;test:string;source:string;reason:string;prototype:string;material:boolean};
export function draftChange(d:Discovery){
 if(![d.user,d.problem,d.observed,d.proposal,d.exception,d.test,d.source,d.reason].every(x=>x.trim()))throw Error('Complete the workflow and its evidence first.');
 if(d.material&&!d.prototype.trim())throw Error('Describe the preview and recovery path before adding this change.');
 return ['Proposed change · pending review','User · '+d.user,'Problem · '+d.problem,'Observed · '+d.observed,
 'Evidence · '+d.source,'Proposed result · '+d.proposal,'Reason and alternatives · '+d.reason,
 'Failure and recovery · '+d.exception,'Acceptance test · '+d.test,
 d.material?'Prototype for review · '+d.prototype:'Reuse existing screen',
 'Preserve previous decisions. Review the exact Main and Architecture revisions before implementation.'].join('\n');
}
export function maintenance(view:WorkspaceView){
 const main=view.documents.find(x=>x.kind==='MAIN'&&x.id===view.head.mainId);
 const architecture=view.documents.find(x=>x.kind==='ARCHITECTURE'&&x.id===view.head.architectureId);
 const m=main?.content as MainDocument|undefined,a=architecture?.content as ArchitectureDocument|undefined;
 const linked=!!a&&!!main&&a.sourceMain.id===main.id&&a.sourceMain.hash===main.contentHash;
 const approved=linked&&view.approvals.some(v=>v.id===view.head.approvalId&&v.architectureId===architecture?.id&&v.mainId===main?.id);
 const blockers=[...(m?.questions||[]),...(a?.questions||[])].filter(q=>q.blocking);
 const drift=(a?.repositories||[]).flatMap(r=>{
  const repo=view.repositories.find(x=>x.id===r.id);
  return repo?.currentIndexedCommit===r.baseline?[]:[{name:repo?.name||r.id,reason:repo?.currentIndexedCommit?'Indexed version differs':'Baseline unverified'}];
 });
 const criteria=(m?.requirements||[]).flatMap(r=>r.acceptanceCriteria);
 const mapped=new Set(a?.schemaVersion===2?a.validationProfiles.flatMap(v=>v.criterionIds):a?.units.flatMap(u=>u.checks.map(c=>c.criterionId)));
 return {main:main?.version,architecture:architecture?.version,linked,approved,blockers,drift,
  unmapped:criteria.filter(c=>!mapped.has(c.id)),invalidated:view.readiness.invalidatedUnitIds,criteria:criteria.length,
  reused:a?.components||[],decisions:m?.decisions||[]};
}
