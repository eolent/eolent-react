// `eolent-web collection-action`: a button on the list page of an entity for an action on the whole collection
// (`POST /api/v1/<plural>/actions/<verb>`, hub plan collection-actions-and-failure-kinds, decision 3). The page was made by
// `screens`, so it has the marker in its `actions`; the button is `CollectionAction` of @eolent/shell, which reloads the list
// after a success and shows a refusal. The generated texts are the verb's words: edit them.
import type { EntityDefinition } from "./definition.ts";
import { Names } from "./screens.ts";

export const collectionActionsMarker = "{/* eolent:collection-actions */}";

/** What the button needs to know about the action. */
export interface CollectionActionOptions {
  /** The verb in PascalCase (`RefreshAll`): the permission `<Module>.<Plural>.<Verb>`. */
  readonly verb: string;
  /** The verb in the route, as the backend serves it (`refresh-all`). */
  readonly route: string;
  /** Whether the request has a body: `{}` is sent (every property of it is optional), else no body. */
  readonly body: boolean;
}

const words = (verb: string): string =>
  verb
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/-/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

const camelOf = (verb: string): string => verb.charAt(0).toLowerCase() + verb.slice(1);

/** The page of the entity with the button added (unchanged when the button is already there). */
export function addToPage(
  page: string,
  definition: EntityDefinition,
  action: CollectionActionOptions,
): string {
  const names = new Names(definition);
  const key = `${names.moduleKey}.${names.camel}.${camelOf(action.verb)}`;
  const path = `/api/v1/${definition.apiPath}/actions/${action.route}`;
  if (page.includes(`"${path}"`)) return page;
  const body = action.body ? ", { body: {} }" : "";
  // Not insertBefore: its repeat guard looks at the first line, which every button shares; this action's own route was checked above.
  const at = page.indexOf(collectionActionsMarker);
  if (at < 0)
    throw new Error(
      `the marker "${collectionActionsMarker}" is not there: this file was not made from the Eolent web template (or the line was removed); add the registration by hand`,
    );
  const lineStart = page.lastIndexOf("\n", at) + 1;
  const indent = page.slice(lineStart, at);
  const button = [
    "<CollectionAction",
    `  label={t("${key}")}`,
    `  permission="${definition.module}.${definition.plural}.${action.verb}"`,
    `  run={() => client.post("${path}"${body})}`,
    "  onDone={controls.reload}",
    `  success={t("${key}.done")}`,
    "/>",
  ];
  let text = page.slice(0, lineStart) + button.map((l) => indent + l + "\n").join("") + page.slice(lineStart);
  // The button needs the page's controls: `actions: () =>` becomes `actions: (controls) =>`.
  text = text.replace(/^(\s*)actions: \(\) => \(/m, "$1actions: (controls) => (");
  const shell = /^import \{ ([^}]*) \} from "@eolent\/shell";$/m.exec(text);
  if (shell === null)
    throw new Error(
      'the import of "@eolent/shell" is not there: this page was not made from the Eolent web template; add the button by hand',
    );
  const imported = (shell[1] ?? "").split(", ");
  if (!imported.includes("CollectionAction")) {
    imported.push("CollectionAction");
    imported.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    text = text.replace(shell[0], `import { ${imported.join(", ")} } from "@eolent/shell";`);
  }
  return text;
}

/** The texts file with the two texts of the button added, in English and in Czech (the Czech one is the English words until someone translates it). */
export function addToMessages(
  messages: string,
  definition: EntityDefinition,
  action: CollectionActionOptions,
): string {
  const names = new Names(definition);
  const key = `${names.moduleKey}.${names.camel}.${camelOf(action.verb)}`;
  if (messages.includes(`"${key}":`)) return messages;
  const label = words(action.verb);
  const lines = [`    "${key}": ${JSON.stringify(label)},`, `    "${key}.done": ${JSON.stringify("Done")},`];
  const csLines = [
    `    "${key}": ${JSON.stringify(label)},`,
    `    "${key}.done": ${JSON.stringify("Hotovo")},`,
  ];
  const cs = messages.indexOf("\n  cs: {");
  if (cs < 0) throw new Error("the texts file has no cs block: add the two texts by hand");
  const enEnd = messages.lastIndexOf("\n  },", cs);
  const csEnd = messages.indexOf("\n  },\n} as const;", cs);
  if (enEnd < 0 || csEnd < 0)
    throw new Error("the texts file is not in the template's shape: add the two texts by hand");
  return (
    messages.slice(0, enEnd) +
    "\n" +
    lines.join("\n") +
    messages.slice(enEnd, csEnd) +
    "\n" +
    csLines.join("\n") +
    messages.slice(csEnd)
  );
}
