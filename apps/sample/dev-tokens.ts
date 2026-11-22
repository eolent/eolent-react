/** Whether a request may read the development tokens: it comes straight from this machine (a loopback peer), was not forwarded by a proxy or a tunnel (which also reach the dev server from 127.0.0.1), and is addressed to a local name (`localhost`, `127.0.0.1`, `[::1]`), which a DNS-rebinding page is not. Vite's own host check may also stop rebinding; this is defence in depth. */
export function mayReadTokens(
  remoteAddress: string | undefined,
  headers: Readonly<Record<string, unknown>>,
): boolean {
  const loopback =
    remoteAddress === "127.0.0.1" || remoteAddress === "::1" || remoteAddress === "::ffff:127.0.0.1";
  const forwarded = ["x-forwarded-for", "x-forwarded-host", "forwarded", "x-real-ip"].some(
    (name) => headers[name] !== undefined,
  );
  // A page on another host name that resolves to 127.0.0.1 (DNS rebinding) reaches the dev server from a loopback peer too, but its Host header names that other host.
  const host = typeof headers.host === "string" ? headers.host.toLowerCase().replace(/:\d+$/, "") : undefined;
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  return loopback && !forwarded && local;
}

/** The `EOLENT_TOKEN_NAME=token` lines of the sample backend's tokens file, by name. */
export function parseTokens(text: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = /^EOLENT_TOKEN_([A-Z0-9_]+)=(.+)$/.exec(line.trim());
    if (match?.[1] !== undefined && match[2] !== undefined) {
      tokens[match[1]] = match[2];
    }
  }
  return tokens;
}
