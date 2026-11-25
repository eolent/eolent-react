import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { mayReadTokens, parseTokens } from "../sample/dev-tokens.ts";
import type { Plugin } from "vite";

// The erp sample backend of eolent-dotnet (samples/erp: Parties and Invoicing) listens here by default.
const api = process.env.EOLENT_ERP_API_URL ?? "http://localhost:18081";

// Development only, like the sample application: the backend writes test tokens to a file (lines of NAME=token) and the dev server serves them at /dev/tokens to a request from this machine, so the sign-in page can offer one click.
function devTokens(): Plugin {
  return {
    name: "eolent-dev-tokens",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/dev/tokens", (request, response) => {
        if (!mayReadTokens(request.socket.remoteAddress, request.headers)) {
          response.statusCode = 403;
          response.end();
          return;
        }
        const file = process.env.EOLENT_ERP_TOKENS_FILE ?? "/tmp/eolent-erp-tokens.env";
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

export default defineConfig({
  plugins: [react(), tailwindcss(), devTokens()],
  server: { port: 5174, proxy: { "/api": api, "/openapi": api } },
  preview: { port: 5174, proxy: { "/api": api, "/openapi": api } },
});
