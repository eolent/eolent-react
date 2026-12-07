// `apps/sample` with the plain proof kit as @eolent/ui, for e2e/plain-ui.config.ts.
import { join } from "node:path";
import sample from "../../apps/sample/vite.config.ts";
import { withPlainUi } from "./vite.ts";

export default withPlainUi(sample, join(import.meta.dirname, "../../apps/sample"), 5177);
