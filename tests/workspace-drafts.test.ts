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
