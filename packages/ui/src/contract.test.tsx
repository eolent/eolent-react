// @vitest-environment jsdom
// The contract tests of @eolent/ui (packages/ui/contract) run against this package, the default kit.
import { describeUiContract } from "../contract/ui-contract.tsx";
import { join } from "node:path";
import { compileWithTailwind } from "../contract/tailwind.ts";
import * as ui from "./index.ts";

describeUiContract({
  name: "the default kit",
  ui,
  stylesheet: () => compileWithTailwind(join(import.meta.dirname, "styles.css")),
});
