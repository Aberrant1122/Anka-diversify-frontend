// npm run --silent studio < input.json
// Add --inspect src/file.ts ... to read only these tracked paths at HEAD in the current checkout.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  discover,
  compileProduct,
  compareSources,
  blueprint,
  reviewMap,
} from "../lib/studio";
import { documentText } from "../lib/studio-report";
import { inspectSources, checkPath, summary, handoff } from "../lib/inspection";
import { policyWarnings } from "../lib/bindings";
import { conflicts, resolve } from "../lib/discovery";

const {
  brief,
  paths = [],
  ids,
  research = "",
  custom = "",
  decisions = "",
  currentMain = null,
} = JSON.parse(readFileSync(0, "utf8"));
const [mode, ...files] = process.argv.slice(2);
if (mode && (mode !== "--inspect" || !files.length || files.length > 80))
  throw Error("Expected --inspect with 1–80 tracked source paths.");
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 450000 });
const revision = mode ? git("rev-parse", "--verify", "HEAD").trim() : null;
let total = 0;
const inspection = inspectSources(
  files.map((path) => {
    checkPath(path);
    const body = git("cat-file", "blob", revision + ":" + path);
    if ((total += body.length) > 4000000)
      throw Error("Reduce the file selection.");
    return { path, body };
  }),
);
const { main: proposal, gaps } = compileProduct(
  brief,
  ids ?? discover(brief, paths.concat(files)),
  compareSources(research),
  custom,
  decisions,
);
const issues = conflicts(currentMain, proposal);
const main = resolve(currentMain, proposal, []);
const design = blueprint(main, { id: "preview", hash: "unbound" }, []);
const audit = [
  ...policyWarnings(main),
  ...reviewMap(main, null, []),
  ...issues.map((x) => "Review conflicting revision · " + x.id),
  ...summary(inspection),
];
console.log(
  JSON.stringify(
    {
      mode: "proposal",
      main,
      gaps,
      conflicts: issues,
      design,
      revision,
      inspection,
      plan: handoff(main, [], inspection),
      report: documentText(main, design, gaps, audit),
    },
    null,
    2,
  ),
);
