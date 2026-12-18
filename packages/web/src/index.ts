// The programmatic interface of @eolent/web: what the eolent-web command line does, for a tool that writes the files itself.
export type {
  EntityDefinition,
  FieldDefinition,
  FieldType,
  OwnerDefinition,
  OwnerRule,
  ReferenceTargetDefinition,
} from "./definition.ts";
export { displayOf, parseDefinition } from "./definition.ts";
export { moduleFolder, moduleIndex, registerInModule, registerModule, screenFiles } from "./screens.ts";
export type { WebOptions } from "./template.ts";
export { addWeb, webFiles } from "./template.ts";
export { main } from "./cli.ts";
