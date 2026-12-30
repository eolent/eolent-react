// _Import from Excel_ of an entity that declares `import` (hub spec/import.md): the hook that describes the columns and calls the operation, and its test. An entity that does not declare it gets
// neither, and its page is written exactly as before.
import type { EntityDefinition, FieldDefinition } from "./definition.ts";

/** The line of one column; a linked record is written by its name, in the property without `Id` (spec/import.md). */
export function importColumn(
  e: EntityDefinition,
  field: FieldDefinition,
  key: string,
  options: string | undefined,
): string {
  const byName = field.reference !== undefined && e.references[field.name]?.display !== "id";
  const textName = field.name.slice(0, -2);
  const named =
    (byName || field.name === "departmentId") &&
    field.name.endsWith("Id") &&
    !e.fields.some((other) => other.name === textName);
  const parts = [
    `name: "${field.name}"`,
    `label: t("${key}.field.${field.name}")`,
    `type: "${field.type}"`,
    ...(field.required ? ["required: true"] : []),
    ...(options === undefined ? [] : [`options: [${options}]`]),
    ...(named ? [`textName: "${textName}"`] : []),
  ];
  return `        { ${parts.join(", ")} },`;
}
