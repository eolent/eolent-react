import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { mayReadTokens, parseTokens } from "./dev-tokens.ts";
import type { Plugin } from "vite";

// The sample backend of eolent-dotnet (samples/minimal) listens here by default.
const api = process.env.EOLENT_API_URL ?? "http://localhost:18080";

// Development only: the sample backend writes test tokens to a file (EOLENT_SAMPLE_TOKENS_FILE, lines of NAME=token). While the dev server runs it serves them at /dev/tokens, read on every request because the backend issues new ones at every start, so the login page can offer one-click sign-in. Not part of the build.
function devTokens(): Plugin {
  return {
    name: "eolent-dev-tokens",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/dev/tokens", (request, response) => {
        // The tokens are served only to a request that comes straight from this machine: a loopback peer without forwarding headers, whatever address the dev server listens on (`--host` would otherwise put them on the network). A tunnel or a reverse proxy that strips its forwarding headers would still get through: the tokens are test tokens of the sample backend, and the endpoint is meant for a dev server that is reached directly.
        if (!mayReadTokens(request.socket.remoteAddress, request.headers)) {
          response.statusCode = 403;
          response.end();
          return;
        }
        const file = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "/tmp/eolent-sample-tokens.env";
        let tokens: Record<string, string> = {};
        try {
          tokens = parseTokens(readFileSync(file, "utf8"));
        } catch {
          // No file: the page then asks for a pasted token.
        }
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify(tokens));
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), devTokens()],
  // The proxy-mode dev server of the end-to-end tests runs next to the other one: its own cache, so the two do not optimise the dependencies into the same folder. The mode is read as the application reads it
  // (the environment and the .env files).
  cacheDir:
    loadEnv(mode, process.cwd(), "VITE_").VITE_EOLENT_AUTH === "proxy"
      ? "node_modules/.vite-proxy"
      : "node_modules/.vite",
  server: { port: 5173, proxy: { "/api": api, "/openapi": api } },
  preview: { port: 5173, proxy: { "/api": api, "/openapi": api } },
}));
