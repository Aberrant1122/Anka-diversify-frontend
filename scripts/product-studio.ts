// Run npm run --silent studio < input.json in the frontend checkout. No network or credentials required.
import { readFileSync } from "node:fs";
import {
  discover,
  compileProduct,
  compareSources,
  blueprint,
  reviewMap,
} from "../lib/studio";
import { documentText } from "../lib/studio-report";
const {
  brief,
  paths = [],
  ids,
  research = "",
  custom = "",
} = JSON.parse(readFileSync(0, "utf8"));
const { main, gaps } = compileProduct(
  brief,
  ids ?? discover(brief, paths),
  compareSources(research),
  custom,
);
const design = blueprint(main, { id: "preview", hash: "unbound" }, []);
console.log(
  JSON.stringify(
    {
      mode: "proposal",
      main,
      gaps,
      report: documentText(main, design, gaps, reviewMap(main, null, [])),
    },
    null,
    2,
  ),
);
