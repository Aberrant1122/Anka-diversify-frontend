import { test } from "node:test";
import assert from "node:assert/strict";
import { hydratedWorkspaceFixture } from "./workspace-hydration-fixture";
import { collectDrafts, readDrafts, restoreDrafts, serverEditor, storageKey } from "../lib/workspace-drafts";

for (const field of ["main", "architecture"] as const) {
  test("saving " + field + " preserves the other draft on reopen", () => {
    const view = hydratedWorkspaceFixture().workspace();
    const editor = structuredClone(serverEditor(view).editor);
    editor.main!.purpose = "New purpose";
    editor.architecture!.overview = "New overview";
    const stored = JSON.stringify(collectDrafts(view, editor));
    const rev = view.documents[field === "main" ? 0 : 1];
    rev.content = structuredClone(editor[field]!);
    rev.contentHash = "new hash";
    const restored = restoreDrafts(view, readDrafts(stored));
    assert.deepEqual(restored.editor, editor);
    assert.deepEqual(restored.conflicts, {});
    assert.equal(collectDrafts(view, restored.editor)[field], undefined);
  });
}
test("a newer version cannot silently acquire a stale draft", () => {
  const view = hydratedWorkspaceFixture().workspace();
  const editor = structuredClone(serverEditor(view).editor);
  editor.main!.purpose = "Unsaved";
  editor.architecture!.overview = "Still valid";
  const drafts = collectDrafts(view, editor);
  view.documents[0].contentHash = "other";
  const result = restoreDrafts(view, drafts);
  assert.equal(result.conflicts.main?.value?.purpose, "Unsaved");
  assert.notEqual(result.editor.main?.purpose, "Unsaved");
  assert.equal(result.editor.architecture?.overview, "Still valid");
});
test("drafts are scoped to the user and project and malformed storage is rejected", () => {
  assert.notEqual(storageKey("a:b", "c"), storageKey("b", "c:a"));
  assert.notEqual(storageKey("a", "c"), storageKey("a", "d"));
  assert.notEqual(storageKey("a", "c"), storageKey("b", "c"));
  assert.throws(() => readDrafts('{"main":{"base":"bad","value":{}}}'));
  assert.throws(() => readDrafts("bad"));
  assert.deepEqual(readDrafts(null), {});
});
test("unsaved brief and first architecture draft survive when no prior architecture exists", () => {
  const view = hydratedWorkspaceFixture().workspace();
  const editor = structuredClone(serverEditor(view).editor);
  view.head.architectureId = null;
  editor.brief = "New brief";
  const recovered = restoreDrafts(view, readDrafts(JSON.stringify(collectDrafts(view, editor))));
  assert.deepEqual(recovered.editor, editor);
});

import {inspectRelease} from "../lib/github-release";
test("GitHub evidence requires the tested head, current checks and a matching deployment",async()=>{
 const sha="a".repeat(40),merge="b".repeat(40),url="https://github.com/example/app/pull/1";
 const mock=(items:unknown[])=>async()=>Response.json(items.shift());
 const pr={merged:true,head:{sha},merge_commit_sha:merge};
 const checks={total_count:1,check_runs:[{head_sha:sha,conclusion:"success"}]};
 await assert.rejects(inspectRelease(url,merge,mock([pr])),/differs/);
 await assert.rejects(inspectRelease(url,sha,mock([pr,{...checks,total_count:2}])),/incomplete/);
 assert.equal((await inspectRelease(url,sha,mock([pr,checks,[]]))).deployment,"");
 const result=await inspectRelease(url,sha,mock([pr,checks,[{id:9,sha:merge,environment:"test"}],[{state:"success"}]]));
 assert.equal(result.environment,"test");
});
import {library,maintenance,draftChange} from "../lib/workflow-library";
test("observations stay separate from approvals and repository drift is visible",()=>{
 const v=hydratedWorkspaceFixture().workspace();
 const a=maintenance(v);
 assert.equal(a.linked,true);
 assert.equal(a.approved,false);
 assert.equal(a.blockers.length,2);
 assert.equal(a.unmapped.length,1);
 assert.equal(a.drift.length,0);
 v.repositories[0].currentIndexedCommit="c".repeat(40);
 assert.equal(maintenance(v).drift.length,1);
 v.documents[0].contentHash="different";
 assert.equal(maintenance(v).linked,false);
});
test("a material change needs prototype evidence and always enters as a proposal",()=>{
 const d={user:"Manager",problem:"Three decisions",observed:"Three pages waiting",source:"Sample",proposal:"One review",reason:"Reuse the queue",test:"One decision",exception:"Keep the hold",material:true,prototype:""};
 assert.throws(()=>draftChange(d),/preview/);
 assert.match(draftChange({...d,prototype:"Mobile and desktop"}),/pending review/);
 assert.match(draftChange({...d,material:false}),/Reuse existing/);
 assert.throws(()=>draftChange({...d,test:""}),/Complete/);
 assert.equal(new Set(library.map(p=>p.area)).size,5);
 for(const p of library)assert.match(p.source,/\/blob\/[a-f0-9]{40}\//);
});
