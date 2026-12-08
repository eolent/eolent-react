// Runs a sample application with the plain proof kit in place of @eolent/ui. An application of a company does the same with a package alias in its package.json
// ("@eolent/ui": "npm:@example/eolent-ui@<version>"); the proof has no package to point an alias at, so the dev server's resolver points the two specifiers at this folder instead.
// The Tailwind plugin of the application is left out: the plain kit's styles.css is plain CSS, and nothing else in the application may need Tailwind (decision 3 of the plan).
import { join } from "node:path";
import type { ConfigEnv, PluginOption, UserConfig } from "vite";

const here = import.meta.dirname;

function withoutTailwind(plugins: readonly PluginOption[]): PluginOption[] {
  return plugins.flatMap((plugin): PluginOption[] => {
    if (Array.isArray(plugin)) {
      return withoutTailwind(plugin);
    }
    const name = typeof plugin === "object" && plugin !== null && "name" in plugin ? plugin.name : "";
    return name.startsWith("@tailwindcss/") ? [] : [plugin];
  });
}

/** The configuration of the application in `root` (its `defineConfig` object or function), on `port`, with the plain kit as `@eolent/ui`. */
export function withPlainUi(
  application: UserConfig | ((env: ConfigEnv) => UserConfig),
  root: string,
  port: number,
): (env: ConfigEnv) => UserConfig {
  return (env) => plain(typeof application === "function" ? application(env) : application, root, port);
}

function plain(config: UserConfig, root: string, port: number): UserConfig {
  return {
    ...config,
    root,
    // Its own cache of pre-bundled dependencies, apart from the application's usual dev server.
    cacheDir: join(root, "node_modules", ".vite-plain-ui"),
    plugins: withoutTailwind(config.plugins ?? []),
    resolve: {
      ...config.resolve,
      alias: [
        { find: /^@eolent\/ui\/styles\.css$/, replacement: join(here, "styles.css") },
        { find: /^@eolent\/ui$/, replacement: join(here, "index.ts") },
      ],
    },
    server: { ...config.server, port, strictPort: true },
  };
}
