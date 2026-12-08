// @vitest-environment jsdom
// The contract tests of @eolent/ui run against the plain proof kit, the way a company's implementation runs them: its own exports, and its styles.css as the browser gets it (plain CSS
// here, so the file itself). The import is the one a company writes, `@eolent/ui/contract`, through the `exports` of the package (a workspace dependency of the repository root).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describeUiContract } from "@eolent/ui/contract";
import * as plain from "./index.ts";

describeUiContract({
  name: "the plain proof kit",
  ui: plain,
  stylesheet: () => readFile(join(import.meta.dirname, "styles.css"), "utf8"),
});
