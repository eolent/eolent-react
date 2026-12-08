// Compiles a stylesheet of the default kit with Tailwind itself, the way an application's build does, so a broken import or variable mapping fails in a test and not in an application.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";

const require = createRequire(import.meta.url);
const tailwindDir = dirname(require.resolve("tailwindcss/package.json"));

/** Compiles the stylesheet at `file` (a path) with Tailwind; the result knows the `@source` folders (`sources`) and builds the CSS for a list of class names (`build`). */
export function compileStylesheet(file: string): ReturnType<typeof compile> {
  return compile(readFileSync(file, "utf8"), {
    base: dirname(file),
    loadStylesheet: (id, base) => {
      const path =
        id === "tailwindcss"
          ? `${tailwindDir}/index.css`
          : id.startsWith("tailwindcss/")
            ? `${tailwindDir}/${id.slice("tailwindcss/".length)}`
            : resolve(base, id);
      return Promise.resolve({ path, base: dirname(path), content: readFileSync(path, "utf8") });
    },
  });
}

/** Compiles the stylesheet at `file` (a path) with Tailwind and builds the utilities of `candidates` (the class names that a scan of the sources would find). */
export async function compileWithTailwind(file: string, candidates: readonly string[] = []): Promise<string> {
  const compiler = await compileStylesheet(file);
  return compiler.build([...candidates]);
}
