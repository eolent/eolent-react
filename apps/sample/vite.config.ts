import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

// The sample backend of eolent-dotnet (samples/minimal) listens here by default.
const api = process.env.EOLENT_API_URL ?? "http://localhost:18080";

function isLoopback(address: string | undefined): boolean {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

// Development only: the sample backend writes test tokens to a file (EOLENT_SAMPLE_TOKENS_FILE, lines of NAME=token). While the dev server runs it serves them at /dev/tokens, read on every request because the backend issues new ones at every start, so the login page can offer one-click sign-in. Not part of the build.
function devTokens(): Plugin {
  return {
    name: "eolent-dev-tokens",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/dev/tokens", (request, response) => {
        // The tokens are served to this machine only, whatever address the dev server listens on (`--host` would otherwise put them on the network).
        if (!isLoopback(request.socket.remoteAddress)) {
          response.statusCode = 403;
          response.end();
          return;
        }
        const file = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "/tmp/eolent-sample-tokens.env";
        const tokens: Record<string, string> = {};
        try {
          for (const line of readFileSync(file, "utf8").split("\n")) {
            const match = /^EOLENT_TOKEN_([A-Z0-9_]+)=(.+)$/.exec(line.trim());
            if (match?.[1] !== undefined && match[2] !== undefined) {
              tokens[match[1]] = match[2];
            }
          }
        } catch {
          // No file: the page then asks for a pasted token.
        }
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(tokens));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devTokens()],
  server: { port: 5173, proxy: { "/api": api, "/openapi": api } },
  preview: { port: 5173, proxy: { "/api": api, "/openapi": api } },
});
