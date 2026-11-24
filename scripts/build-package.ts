// Builds one package for publication (plan item P0): run it from the package folder (`pnpm build` does).
// 1. compile src to dist with declarations (the sources import each other with .ts extensions, which the compiler rewrites to .js in the JavaScript);
// 2. rewrite the same extensions in the declaration files, which the compiler leaves alone, so a consumer's TypeScript resolves them;
// 3. copy the stylesheets and the declaration files that are not compiled, and the licence of the repository, which every package must carry.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const tsc = join(root, "node_modules", ".bin", "tsc");

rmSync("dist", { recursive: true, force: true });
execFileSync(tsc, ["-p", "tsconfig.build.json"], { stdio: "inherit" });

const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

// Declaration files that are written by hand or generated (the API types) are not emitted by the compiler: copy them, like the stylesheets.
for (const file of walk("src").filter((path) => path.endsWith(".css") || path.endsWith(".d.ts"))) {
  const target = join("dist", file.slice("src/".length));
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
}

// Rewrite the extensions in every declaration file, the copied ones included.
for (const file of walk("dist").filter((path) => path.endsWith(".d.ts"))) {
  const text = readFileSync(file, "utf8");
  const fixed = text.replace(/((?:from|import\()\s*)(["'])(\.{1,2}\/[^"']+)\.tsx?\2/g, "$1$2$3.js$2");
  if (fixed !== text) {
    writeFileSync(file, fixed);
  }
}

// A package without the licence must not be built: the licence is part of what is published.
if (!existsSync(join(root, "LICENSE"))) {
  throw new Error("The LICENSE of the repository is missing: " + join(root, "LICENSE"));
}
copyFileSync(join(root, "LICENSE"), "LICENSE");

// No relative import may keep a TypeScript extension in what is published, in the JavaScript or in the declarations.
for (const file of walk("dist").filter((path) => /\.(js|d\.ts)$/.test(path))) {
  const left = /(?:from|import\()\s*["']\.{1,2}\/[^"']+\.tsx?["']/.exec(readFileSync(file, "utf8"));
  if (left) {
    throw new Error(`${file} still imports a TypeScript file: ${left[0]}`);
  }
}
