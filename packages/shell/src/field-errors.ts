/** The first error of a part of a field (`/eventTypes/0`, `/attributes/colour`), with its pointer. */
export function errorWithin(
  name: string,
  errors: Readonly<Record<string, string>>,
): readonly [string, string] | undefined {
  return Object.entries(errors).find(([pointer]) => pointer.startsWith(`${name}/`));
}
