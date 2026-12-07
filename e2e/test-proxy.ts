// A minimal same-origin proxy for the end-to-end tests of the proxy sign-in (`@eolent/core/proxy`), playing the part of an auth gateway or a company's own proxy:
//
//   GET  /login?returnTo=/path    its login page: one button per principal of the sample backend's tokens file (a company would ask for a password here)
//   GET  /login/as?name=&returnTo= signs that principal in: a session cookie (HttpOnly), then back to returnTo, a path of this origin
//   GET  /logout                  ends the session and goes to the login page
//   /api/*, /openapi/*            passed to the backend with `Authorization: Bearer <the principal's token>`, or with no token when there is no session
//   anything else                 passed to the sample application's dev server, started in proxy mode
//
//   PROXY_PORT (5174), APP_URL (http://localhost:5175), EOLENT_API_URL (http://localhost:18080), EOLENT_SAMPLE_TOKENS_FILE (/tmp/eolent-sample-tokens.env)
//
// For tests only: the tokens are the sample backend's test tokens, the sessions live in memory, and it listens on the loopback interface.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";

const port = Number(process.env.PROXY_PORT ?? 5174);
const app = new URL(process.env.APP_URL ?? "http://localhost:5175");
const api = new URL(process.env.EOLENT_API_URL ?? "http://localhost:18080");
const tokensFile = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "/tmp/eolent-sample-tokens.env";
const cookieName = "eolent_test_session";
const sessions = new Map<string, string>();

// Read at every request: the backend issues new tokens at every start.
function tokens(): Record<string, string> {
  const found: Record<string, string> = {};
  try {
    for (const line of readFileSync(tokensFile, "utf8").split("\n")) {
      const match = /^EOLENT_TOKEN_([A-Z0-9_]+)=(.+)$/.exec(line.trim());
      if (match?.[1] !== undefined && match[2] !== undefined) {
        found[match[1].toLowerCase().replace(/_/g, " ")] = match[2];
      }
    }
  } catch {
    // No file: the login page offers nobody.
  }
  return found;
}

const sessionOf = (req: IncomingMessage): string | undefined => {
  const id = /(?:^|;\s*)eolent_test_session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
  return id === undefined ? undefined : sessions.get(id);
};

// Only a path of this origin, from an allow-list of characters: never an address on another host, a scheme-relative one (`//host`) or one with a backslash, which some browsers read as a slash.
const pathPattern = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/;
const safePath = (value: string | null): string => (value !== null && pathPattern.test(value) ? value : "/");

const escape = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);

function pass(req: IncomingMessage, res: ServerResponse, target: URL, headers: OutgoingHttpHeaders): void {
  const upstream = request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port,
      method: req.method,
      path: req.url,
      headers,
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502, { "content-type": "text/plain" });
    }
    res.end("The proxy could not reach its upstream.");
  });
  req.pipe(upstream);
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${String(port)}`);
  if (url.pathname === "/login") {
    const returnTo = safePath(url.searchParams.get("returnTo"));
    const buttons = Object.keys(tokens())
      .map(
        (name) =>
          `<li><a href="/login/as?name=${encodeURIComponent(name)}&amp;returnTo=${encodeURIComponent(returnTo)}">${escape(name)}</a></li>`,
      )
      .join("");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(`<!doctype html><title>Test proxy sign-in</title><h1>Test proxy sign-in</h1><ul>${buttons}</ul>`);
    return;
  }
  if (url.pathname === "/login/as") {
    const name = url.searchParams.get("name") ?? "";
    if (tokens()[name] === undefined) {
      res.writeHead(400, { "content-type": "text/plain" });
      res.end("Unknown principal.");
      return;
    }
    const id = randomUUID();
    sessions.set(id, name);
    res.writeHead(302, {
      location: safePath(url.searchParams.get("returnTo")),
      "set-cookie": `${cookieName}=${id}; Path=/; HttpOnly; SameSite=Lax`,
    });
    res.end();
    return;
  }
  if (url.pathname === "/logout") {
    const id = /(?:^|;\s*)eolent_test_session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
    if (id !== undefined) {
      sessions.delete(id);
    }
    res.writeHead(302, {
      location: "/login?returnTo=%2F",
      "set-cookie": `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    });
    res.end();
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/openapi/")) {
    // The browser's own credentials never reach the backend: the proxy decides who calls it.
    const headers: OutgoingHttpHeaders = { ...req.headers };
    delete headers.authorization;
    delete headers.cookie;
    const name = sessionOf(req);
    const token = name === undefined ? undefined : tokens()[name];
    pass(req, res, api, {
      ...headers,
      host: api.host,
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    });
    return;
  }
  pass(req, res, app, req.headers);
}).listen(port, "127.0.0.1", () => {
  console.log(`test proxy on http://localhost:${String(port)}, application ${app.href}, backend ${api.href}`);
});
