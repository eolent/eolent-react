/** A module name: PascalCase, as in the module manifest (spec/permissions.md section 1). */
export const moduleNamePattern = /^[A-Z][A-Za-z0-9]*$/;

/** A permission or feature name: dot-separated PascalCase segments starting with the module's name (spec/permissions.md). */
export const permissionNamePattern = /^[A-Z][A-Za-z0-9]*(\.[A-Z][A-Za-z0-9]*)+$|^[A-Z][A-Za-z0-9]*$/;

/** The module a permission or feature name belongs to: its first segment. */
export function moduleOf(name: string): string {
  const dot = name.indexOf(".");
  return dot < 0 ? name : name.slice(0, dot);
}
