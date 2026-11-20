// Pure helpers of the licence scan, kept apart from the script so tests can cover them.

export interface LicensedPackage {
  name: string;
  versions: string[];
}
export type ByLicence = Record<string, LicensedPackage[]>;

const NO_PACKAGES = "No licenses in packages found";

/** Parses the output of `pnpm licenses list --json`. Anything unexpected is an error: the scan never fails open. */
export function parsePnpmLicences(output: string): ByLicence {
  const text = output.trim();
  if (text === NO_PACKAGES) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Cannot read the output of pnpm licenses: ${text.slice(0, 200)}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Unexpected output of pnpm licenses: not an object");
  }
  return parsed as ByLicence;
}

export function mergeLicences(into: ByLicence, from: ByLicence): void {
  for (const [licence, list] of Object.entries(from)) {
    (into[licence] ??= []).push(...list);
  }
}

/** The packages whose licence is not in the allowed set, as "name@versions (licence)". */
export function outsideAllowed(byLicence: ByLicence, allowed: ReadonlySet<string>): string[] {
  const outside: string[] = [];
  for (const [licence, list] of Object.entries(byLicence)) {
    if (allowed.has(licence)) continue;
    for (const pkg of list) outside.push(`${pkg.name}@${pkg.versions.join(",")} (${licence})`);
  }
  return outside;
}
