// `apps/erp-sample` with the plain proof kit as @eolent/ui, for e2e/plain-ui-erp.config.ts.
import { join } from "node:path";
import erp from "../../apps/erp-sample/vite.config.ts";
import { withPlainUi } from "./vite.ts";

export default withPlainUi(erp, join(import.meta.dirname, "../../apps/erp-sample"), 5178);
