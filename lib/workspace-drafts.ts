import type { ArchitectureDocument, MainDocument, WorkspaceView } from "./workspace-api";

export type Editor = { main: MainDocument | null; architecture: ArchitectureDocument | null; brief: string };
type Entry<T> = { base: string; value: T };
export type Drafts = { [K in keyof Editor]?: Entry<Editor[K]> };
export type DraftField = keyof Editor;

export function storageKey(project: string, user: string) {
  return "diversify:drafts:v1:" + JSON.stringify([user, project]);
}

export function serverEditor(view: WorkspaceView) {
  const m = view.documents.find(d => d.kind === "MAIN" && d.id === view.head.mainId);
  const a = view.documents.find(d => d.kind === "ARCHITECTURE" && d.id === view.head.architectureId);
  const main = (m?.content as MainDocument | undefined) ?? null;
  const architecture = (a?.content as ArchitectureDocument | undefined) ?? null;
  const mainBase = JSON.stringify([view.head.mainId, m?.contentHash]);
  return {
    editor: { main, architecture, brief: main?.brief ?? "" },
    bases: { main: mainBase, architecture: JSON.stringify([view.head.architectureId, a?.contentHash]), brief: mainBase },
  };
}

export function collectDrafts(view: WorkspaceView, editor: Editor): Drafts {
  const server = serverEditor(view);
  function capture<K extends DraftField>(field: K): Entry<Editor[K]> | undefined {
    return JSON.stringify(editor[field]) === JSON.stringify(server.editor[field])
      ? undefined : { base: server.bases[field], value: editor[field] };
  }
  return { main: capture("main"), architecture: capture("architecture"), brief: capture("brief") };
}

// Server storage may return object keys in a different order after a save.
function equivalent(a: unknown, b: unknown) {
  const ordered = (_key: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value;
  return JSON.stringify(a, ordered) === JSON.stringify(b, ordered);
}

export function restoreDrafts(view: WorkspaceView, drafts: Drafts) {
  const { editor, bases } = serverEditor(view);
  const conflicts: Drafts = {};
  function restore<K extends DraftField>(field: K) {
    const entry = drafts[field];
    if (!entry || equivalent(entry.value, editor[field])) return;
    if (entry.base !== bases[field]) {
      conflicts[field] = entry;
      return;
    }
    editor[field] = entry.value;
  }
  restore("main");
  restore("architecture");
  restore("brief");
  return { editor, conflicts };
}

export function readDrafts(raw: string | null): Drafts {
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("Invalid drafts");
  const { main, architecture, brief } = parsed;
  const lists = (doc: Record<string, unknown>, fields: string[]) => fields.every(k => Array.isArray(doc?.[k]));
  if ([main, architecture, brief].some(x => x !== undefined && typeof x?.base !== "string") ||
    (brief && typeof brief.value !== "string") ||
    (main && (!lists(main.value, ["requirements", "questions", "features", "journeys", "decisions", "constraints", "exclusions"]) ||
      !main.value.requirements.every((req: { acceptanceCriteria?: unknown }) => Array.isArray(req?.acceptanceCriteria)))) ||
    (architecture && (!architecture.value?.sourceMain || !lists(architecture.value, ["units", "questions", "components", "interfaces", "operations", "repositories", "dataMigrations", "security"]) ||
      !architecture.value.units.every((unit: Record<string, unknown>) => lists(unit, ["files", "checks", "requirementIds", "dependsOn"]))))) {
    throw Error("Invalid draft fields");
  }
  return { main, architecture, brief };
}
