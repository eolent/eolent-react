import { IntlMessageFormat } from "intl-messageformat";

/** What a message can be given for its named arguments (`Hello, {name}`). */
export type MessageValues = Readonly<Record<string, string | number | boolean | Date | null | undefined>>;

/** Turns a message key into text for one culture. The kit knows only this interface; ICU MessageFormat is behind it. */
export interface Translator {
  /** The culture the messages are for, for example `cs`. */
  readonly culture: string;
  /** The text of a key with its arguments filled in; a key nobody defines gives the key itself, so a gap is visible and never blank. */
  readonly t: (key: string, values?: MessageValues) => string;
}

export interface TranslatorOptions {
  readonly culture: string;
  /** The messages of the culture: key to ICU MessageFormat text (the `messages` of the localization operation). */
  readonly messages: Readonly<Record<string, string>>;
  /** Used for a key the messages lack: the shell's own English texts, so it works before a backend knows its keys. */
  readonly fallback?: Readonly<Record<string, string>>;
  /** Called once per missing key, for logging. */
  readonly onMissing?: (key: string) => void;
  /** Called once per key whose message is not valid ICU (it is then shown as written), for logging. */
  readonly onInvalid?: (key: string) => void;
}

// Only a message's own entries count: a key such as `constructor` or `toString` must not find a function of Object.prototype.
function own(source: Readonly<Record<string, string>> | undefined, key: string): string | undefined {
  return source !== undefined && Object.hasOwn(source, key) ? source[key] : undefined;
}

/** Creates a translator. A message that is not valid ICU is shown as written rather than breaking the page. */
export function createTranslator(options: TranslatorOptions): Translator {
  // A culture that is not a language tag is a mistake of the caller or of the backend, and formatting would then fail for every message without saying why: refuse it here (RangeError).
  Intl.getCanonicalLocales(options.culture);
  const formatters = new Map<string, IntlMessageFormat | null>();
  const reported = new Set<string>();

  function formatterFor(key: string, text: string): IntlMessageFormat | null {
    const cached = formatters.get(text);
    if (cached !== undefined) {
      return cached;
    }
    let formatter: IntlMessageFormat | null;
    try {
      formatter = new IntlMessageFormat(text, options.culture);
    } catch {
      formatter = null;
      options.onInvalid?.(key);
    }
    formatters.set(text, formatter);
    return formatter;
  }

  return {
    culture: options.culture,
    t: (key, values) => {
      const text = own(options.messages, key) ?? own(options.fallback, key);
      if (text === undefined) {
        if (!reported.has(key)) {
          reported.add(key);
          options.onMissing?.(key);
        }
        return key;
      }
      const formatter = formatterFor(key, text);
      if (formatter === null) {
        return text;
      }
      try {
        const formatted = formatter.format(values === undefined ? undefined : { ...values });
        return typeof formatted === "string" ? formatted : text;
      } catch {
        // A message that needs an argument the caller did not give.
        return text;
      }
    },
  };
}

/** The shell's own texts of a language, loaded when the language is chosen. */
export type ShellMessageLoader = () => Promise<Readonly<Record<string, string>>>;

/**
 * The shell's own texts per language, one lazy file each, for the languages other than English (which is {@link shellMessages}, always there) and Czech (which is {@link shellMessagesCs}, complete, and exported so that an
 * application can wire it by hand). Each is its own file (`shell-messages.de.ts`, ...) so a person's first download carries one language and not twelve; a language whose file cannot be loaded shows English.
 */
const shellMessageLoaders: Readonly<Record<string, ShellMessageLoader>> = {
  de: () => import("./shell-messages.de.ts").then((loaded) => loaded.default),
  es: () => import("./shell-messages.es.ts").then((loaded) => loaded.default),
  fr: () => import("./shell-messages.fr.ts").then((loaded) => loaded.default),
  it: () => import("./shell-messages.it.ts").then((loaded) => loaded.default),
  "pt-BR": () => import("./shell-messages.pt-BR.ts").then((loaded) => loaded.default),
  pl: () => import("./shell-messages.pl.ts").then((loaded) => loaded.default),
  nl: () => import("./shell-messages.nl.ts").then((loaded) => loaded.default),
  sk: () => import("./shell-messages.sk.ts").then((loaded) => loaded.default),
  ja: () => import("./shell-messages.ja.ts").then((loaded) => loaded.default),
  "zh-Hans": () => import("./shell-messages.zh-Hans.ts").then((loaded) => loaded.default),
};

/**
 * The shell's own texts for a culture, ready to be the `fallback` of a translator: English, with the texts of the culture's language over them (`cs`, or `pt-BR` through `pt-BR`, then `pt`). A language the
 * kit has no texts for yet gives English alone, so a gap is English text, never a missing key.
 */
export async function loadShellMessages(culture: string): Promise<Readonly<Record<string, string>>> {
  const language = culture.split("-")[0] ?? culture;
  const own = language === "cs" ? shellMessagesCs : undefined;
  const loaded: Record<string, string> = { ...shellMessages, ...own };
  for (const key of language === culture ? [culture] : [language, culture]) {
    const loader = Object.hasOwn(shellMessageLoaders, key) ? shellMessageLoaders[key] : undefined;
    if (loader !== undefined) {
      try {
        Object.assign(loaded, await loader());
      } catch {
        // A language whose file cannot be fetched shows English, as the module catalog does.
      }
    }
  }
  return loaded;
}

/** The body of `GET /api/v1/localization/resources/{culture}` (spec/localization.md section 6). */
export interface LocalizationResources {
  readonly culture: string;
  readonly messages: Readonly<Record<string, string>>;
}

export class ResourcesFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResourcesFormatError";
  }
}

/** Reads the localization operation's body, or throws {@link ResourcesFormatError}. */
export function parseResources(body: unknown): LocalizationResources {
  if (typeof body !== "object" || body === null) {
    throw new ResourcesFormatError("The localization resources are not an object.");
  }
  const { culture, messages } = body as Record<string, unknown>;
  if (typeof culture !== "string" || culture.length === 0) {
    throw new ResourcesFormatError("The localization resources have no culture.");
  }
  try {
    Intl.getCanonicalLocales(culture);
  } catch {
    throw new ResourcesFormatError("The culture of the localization resources is not a language tag.");
  }
  if (typeof messages !== "object" || messages === null || Array.isArray(messages)) {
    throw new ResourcesFormatError("The localization resources have no messages object.");
  }
  const entries = Object.entries(messages);
  if (!entries.every(([, text]) => typeof text === "string")) {
    throw new ResourcesFormatError("A message of the localization resources is not text.");
  }
  return { culture, messages: Object.fromEntries(entries) };
}

/** Loads the messages of a culture with a function that gets the operation's JSON body (the API client's `get`, a test double). */
export async function loadTranslator(
  getBody: (culture: string) => Promise<unknown>,
  culture: string,
  fallback: Readonly<Record<string, string>> = shellMessages,
): Promise<Translator> {
  const resources = parseResources(await getBody(culture));
  return createTranslator({
    culture: resources.culture,
    messages: resources.messages,
    fallback,
  });
}

/** The shell's own English texts, used for a key the loaded messages lack. They use the frontend's `shell.` prefix; a backend can override any of them by shipping the same key. */
export const shellMessages: Readonly<Record<string, string>> = {
  "shell.loading": "Loading…",
  "shell.grid.filterBy": "Filter by {header}",
  "shell.grid.from": "{header}: from",
  "shell.grid.to": "{header}: to",
  "shell.grid.any": "Any",
  "shell.grid.more": "Type more to narrow the list.",
  "shell.grid.columns": "Columns",
  "shell.grid.created": "Created",
  "shell.grid.clear": "Clear filters",
  "shell.grid.noMatch": "Nothing matches these filters.",
  "shell.history.title": "History",
  "shell.history.note":
    "The newest change can be some seconds late. The history goes back only as far as the audit log is kept.",
  "shell.history.reload": "Reload",
  "shell.history.empty": "No changes are in the history.",
  "shell.history.kind.create": "Created",
  "shell.history.kind.update": "Changed",
  "shell.history.kind.delete": "Deleted",
  "shell.history.kind.restore": "Restored",
  "shell.history.kind.action": "Action: {action}",
  "shell.history.kind.line.create": "Added",
  "shell.history.kind.line.delete": "Removed",
  "shell.history.unnamed.user": "A user ({id})",
  "shell.history.unnamed.agent": "An agent ({id})",
  "shell.history.unnamed.system": "The system ({id})",
  "shell.history.unnamed.record": "A record ({id})",
  "shell.history.onBehalfOf": "for {name}",
  "shell.history.noValue": "empty",
  "shell.history.changedTo": "changed to",
  "shell.history.hidden": "Value hidden",
  "shell.history.truncated": "Not all changes of this entry are listed.",
  "shell.files.title": "Files",
  "shell.files.add": "Add files",
  "shell.files.empty": "No files yet.",
  "shell.files.name": "Name",
  "shell.files.size": "Size",
  "shell.files.addedOn": "Added",
  "shell.files.by": "By",
  "shell.files.downloadLabel": "Download {name}",
  "shell.files.remove": "Remove",
  "shell.files.removeLabel": "Remove {name}",
  "shell.files.removeTitle": "Remove {name}?",
  "shell.files.removeDetail": "The file is removed from this record.",
  "shell.files.publish": "Publish",
  "shell.files.publishLabel": "Publish {name}",
  "shell.files.publishTitle": "Publish {name}?",
  "shell.files.publishDetail":
    "Anyone who has the address can see this picture, without signing in. A copy without the camera's data, such as the place, is published.",
  "shell.files.published": "{name} is published",
  "shell.files.publicAddress": "Public address",
  "shell.files.publicAddressLabel": "Public address of {name}",
  "shell.files.unpublish": "Take back",
  "shell.files.unpublishLabel": "Take back the public address of {name}",
  "shell.files.unpublishTitle": "Take back the public address of {name}?",
  "shell.files.unpublishDetail":
    "The address stops working. A browser or a proxy may keep the picture for a while, one hour unless the application sets another time.",
  "shell.files.unpublished": "The public address of {name} is taken back",
  "shell.files.public": "Public",
  "shell.files.removed": "{name} removed",
  "shell.files.added": "{name} added",
  "shell.files.sending": "Sending {name}: {percent} %",
  "shell.files.cancel": "Cancel",
  "shell.files.failed": "{name} was not added",
  "shell.files.dismiss": "Dismiss",
  "shell.translations.language": "Language",
  "shell.translations.missing": "{language} (missing)",
  "shell.translations.main": "The fields above are in {language}, the main language.",
  "shell.files.atCreation": "Files to add once the record is saved (optional)",
  "shell.files.sendingAtCreation": "Adding the files to the new record…",
  "shell.files.removeChosenLabel": "Do not add {name}",
  "shell.files.createdWithout":
    "The record was created, but these files were not added: {names}. Open the record to add them again.",
  "shell.record.empty": "Not set",
  "shell.record.yes": "Yes",
  "shell.record.no": "No",
  "shell.record.set": "Set",
  "shell.record.notSet": "Not set",
  "shell.record.copy": "Copy",
  "shell.record.copied": "Copied",
  "shell.record.copyLabel": "Copy {label}",
  "shell.record.copiedLabel": "{label} copied",
  "shell.lines.cell": "{field}, line {line}",
  "shell.lines.line": "Line {line}",
  "shell.lines.remove": "Remove",
  "shell.lines.removeLine": "Remove line {line}",
  "shell.lines.removed": "Removed: {line}",
  "shell.lines.undo": "Undo",
  "shell.lines.undoRemove": "Undo removing {line}",
  "shell.lines.none": "No lines yet.",
  "shell.lines.add": "Add line",
  "shell.lines.keys": "Enter: one line down. {remove}: remove the line. {save}: save.",
  "shell.lines.keys.remove": "Ctrl+Shift+Backspace",
  "shell.lines.keys.save": "Ctrl+Enter",
  "shell.lines.updating": "The amounts are being updated…",
  "shell.lines.previewFailed": "The amounts cannot be computed right now. Saving computes them.",
  "shell.record.edit": "Edit",
  "shell.record.save": "Save",
  "shell.record.cancel": "Cancel",
  "shell.warnings.title": "Check before you continue",
  "shell.warnings.confirm": "Continue anyway",
  "shell.warnings.unnamed": "A rule asks you to confirm this.",
  "shell.record.close": "Close",
  "shell.record.stale.title": "This record changed meanwhile",
  "shell.record.stale.detail":
    "Someone saved it after you opened it. What you typed is still in the form: copy what you need, then load the current version.",
  "shell.record.stale.reload": "Load the current version",
  "shell.record.discard.title": "Discard your changes?",
  "shell.record.discard.detail": "Loading the current version replaces what you typed in the form.",
  "shell.record.discard.confirm": "Discard and load",
  "shell.list.search": "Search",
  "shell.list.more": "Load more",
  "shell.list.externalChanges":
    "Changes made in the other application are not shown until the list is loaded again.",
  "shell.record.externalChanges":
    "Changes made in the other application are not shown until the record is loaded again.",
  "shell.owner.scope": "Records",
  "shell.owner.all": "All",
  "shell.owner.mine": "Mine",
  "shell.deleted.scope": "Records",
  "shell.deleted.live": "Active",
  "shell.deleted.deleted": "Deleted",
  "shell.deleted.at": "Deleted",
  "shell.deleted.actions": "Actions",
  "shell.deleted.restore": "Restore",
  "shell.deleted.restored": "Restored",
  "shell.deleted.purge": "Purge",
  "shell.deleted.purged": "Purged for good",
  "shell.deleted.purge.title": "Purge this record for good?",
  "shell.deleted.purge.detail": "The record is removed for good, with its files. It cannot be brought back.",
  "shell.deleted.purge.confirm": "Purge for good",
  "shell.bulk.select": "Select",
  "shell.bulk.selectRow": "Select {name}",
  "shell.bulk.selectAll": "Select all",
  "shell.bulk.group": "Selected records",
  "shell.bulk.selected": "{count, plural, one {# selected} other {# selected}}",
  "shell.bulk.clear": "Clear selection",
  "shell.bulk.delete": "Delete",
  "shell.bulk.change": "Change…",
  "shell.bulk.tooMany": "At most {limit} records at once.",
  "shell.bulk.delete.title": "{count, plural, one {Delete # record?} other {Delete # records?}}",
  "shell.bulk.delete.soft":
    "They are deleted together: if one cannot be, none is. They can be restored from the Deleted view.",
  "shell.bulk.delete.hard": "They are deleted together for good: if one cannot be, none is.",
  "shell.bulk.delete.done": "{count, plural, one {# record deleted} other {# records deleted}}",
  "shell.bulk.restore.title": "{count, plural, one {Restore # record?} other {Restore # records?}}",
  "shell.bulk.restore.done": "{count, plural, one {# record restored} other {# records restored}}",
  "shell.bulk.allOrNone": "All of them or none.",
  "shell.bulk.change.title": "{count, plural, one {Change # record} other {Change # records}}",
  "shell.bulk.change.field": "Field",
  "shell.bulk.change.apply": "{count, plural, one {Change # record} other {Change # records}}",
  "shell.bulk.change.ask": "{count, plural, one {Change # record?} other {Change # records?}}",
  "shell.bulk.change.set": "“{field}” gets the same value in each. If one cannot be changed, none is.",
  "shell.bulk.change.clear": "“{field}” is cleared in each. If one cannot be changed, none is.",
  "shell.bulk.change.done": "{count, plural, one {# record changed} other {# records changed}}",
  "shell.bulk.refused.title": "Nothing was changed",
  "shell.bulk.refused.detail": "Not done: {count, plural, one {# record} other {# records}} of {total}.",
  "shell.bulk.refused.more": "More records have errors than are listed.",
  "shell.bulk.refused.ownPage":
    "A warning cannot be confirmed for several records at once. Open such a record and do it on its own page.",
  "shell.bulk.refused.deselect": "Unselect these",
  "shell.bulk.refused.dismiss": "Dismiss",
  "shell.bulk.error.notFound": "It is no longer there, or you may not change it.",
  "shell.bulk.error.stale": "Someone else has changed it since you saw it.",
  "shell.bulk.error.refused": "It was refused ({code}).",
  "shell.deleted.undo": "Undo",
  "shell.deleted.none": "No deleted records.",
  "shell.deleted.banner.title": "This record was deleted",
  "shell.deleted.banner.detail": "It is deleted.",
  "shell.deleted.banner.detailAt": "It was deleted on {date}.",
  "shell.deleted.banner.hint": "Restore it to bring it back.",
  "shell.export.button": "Export to Excel",
  "shell.export.progress": "Exporting… {count} rows",
  "shell.export.progressOf": "Exporting… {count} of {total} rows",
  "shell.export.cancel": "Cancel export",
  "shell.export.done": "Exported rows: {count}",
  "shell.export.ids": "Linked records left as an id, without their name: {count}",
  "shell.export.leftOut": "Not in the file: {fields}",
  "shell.export.limit.title": "This list is too long for one export",
  "shell.export.limit.total":
    "It has {total} rows and an export holds at most {limit}. Filter the list to export less, or export the first {limit} in the order shown.",
  "shell.export.limit.more":
    "It has more than {limit} rows, the most an export holds. Filter the list to export less, or export the first {limit} in the order shown.",
  "shell.export.limit.confirm": "Export the first {limit}",
  "shell.export.limit.cancel": "Cancel",
  "shell.signOut": "Sign out",
  "shell.signedInAs": "Signed in as {name}",
  "shell.user.menu": "Account menu: {name}",
  "shell.user.tenant": "Tenant: {name}",
  "shell.menu": "Main menu",
  "shell.menu.toggle": "Menu",
  "shell.toast.saved": "Saved",
  "shell.toast.created": "Created",
  "shell.toast.dismiss": "Close",
  "shell.unsaved.title": "Leave without saving?",
  "shell.unsaved.detail": "What you changed on this page is not saved and will be lost.",
  "shell.unsaved.leave": "Leave",
  "shell.unsaved.stay": "Stay",
  "shell.session.ended.title": "Your session has ended",
  "shell.session.ended.detail":
    "You were signed out because the session expired or could not be renewed. Sign in again to continue where you were.",
  "shell.session.signIn": "Sign in",
  "shell.language.label": "Language",
  "shell.validation.required": "This field is required.",
  "shell.validation.maxLength": "Use at most {max} characters.",
  "shell.validation.integer": "Enter a whole number, for example 12.",
  "shell.validation.decimal": "Enter a number, for example 12.50.",
  "shell.validation.email": "Enter an e-mail address, for example name@example.com.",
  "shell.validation.guid": "Enter an identifier of the form 0198c4a2-6f1e-7b3a-9c52-3d5e8f1a2b4c.",
  "shell.validation.json": "This is not valid JSON. Check the braces, quotes and commas.",
  "shell.validation.jsonObject": "Enter a JSON object: names and values between curly braces.",
  "shell.validation.jsonDepth": "Use at most {max} levels of nesting.",
  "shell.validation.jsonCharacter": "Remove the character U+0000.",
  "shell.validation.jsonLength": "Use at most {max} characters, not counting spaces and line breaks.",
  "shell.code.expand": "Expand",
  "shell.code.copy": "Copy",
  "shell.code.copied": "Copied",
  "shell.code.done": "Done",
  "shell.palette.open": "Go to…",
  "shell.palette.shortcut": "Ctrl K",
  "shell.palette.shortcutMac": "⌘ K",
  "shell.palette.title": "Go to",
  "shell.palette.placeholder": "Type the name of a page",
  "shell.palette.placeholderRecords": "Type the name of a page or a record",
  "shell.palette.empty": "No page matches.",
  "shell.palette.emptyRecords": "Nothing matches.",
  "shell.palette.searching": "Searching…",
  "shell.palette.failed": "Some records could not be searched.",
  "shell.create.open": "+ Create",
  "shell.create.title": "Create",
  "shell.create.placeholder": "Type what to create",
  "shell.create.empty": "Nothing to create matches.",
  "shell.group.sales": "Sales",
  "shell.group.directory": "Directory",
  "shell.group.catalog": "Catalogue",
  "shell.group.settings": "Settings",
  "shell.group.administration": "Administration",
  "shell.group.host": "Host",
  "shell.skipToContent": "Skip to content",
  "shell.version.available": "A new version of this application is available.",
  "shell.version.reload": "Reload",
  "shell.version.dismiss": "Not now",
  "shell.notFound.title": "Page not found",
  "shell.notFound.detail": "There is nothing at {path}.",
  "shell.forbidden.title": "No access",
  "shell.forbidden.detail": "Your account may not open this page.",
  "shell.error.title": "Something went wrong",
  "shell.error.reference": "Reference: {traceId}",
  "shell.error.retry": "Try again",
  "shell.error.copy": "Copy reference",
  "shell.error.copied": "Copied",
  "shell.import.button": "Import from Excel",
  "shell.import.title": "Import from Excel: {title}",
  "shell.import.intro":
    "Download the template, write one record in each row, and choose the file. It is checked first: nothing is saved until you confirm. At most {limit} rows in one file.",
  "shell.import.keyed": "A row whose {key} already exists is skipped.",
  "shell.import.keyedTogether": "A row is skipped when a record with the same {key} already exists.",
  "shell.import.template": "Download the template",
  "shell.import.templateName": "template",
  "shell.import.file": "Choose an Excel file (.xlsx)",
  "shell.import.chosen": "File: {name}",
  "shell.import.reading": "Checking the file…",
  "shell.import.importing": "Importing…",
  "shell.import.yes": "Yes",
  "shell.import.no": "No",
  "shell.import.willCreate":
    "{count, plural, one {# record will be created.} other {# records will be created.}}",
  "shell.import.skipped":
    "{count, plural, one {# row is skipped: its record is already there.} other {# rows are skipped: their records are already there.}}",
  "shell.import.nothing": "There is nothing to create.",
  "shell.import.again":
    "Sending the same file again creates the rows again: nothing here tells records apart.",
  "shell.import.wrong":
    "{count, plural, one {# row is wrong.} other {# rows are wrong.}} Nothing is imported until every row is right.",
  "shell.import.confirm": "{count, plural, one {Import # record} other {Import # records}}",
  "shell.import.recheck": "Check again",
  "shell.import.done": "{count, plural, one {# record was created.} other {# records were created.}}",
  "shell.import.close": "Close",
  "shell.import.cancel": "Cancel",
  "shell.import.sheets": "Only the first sheet, {sheet}, is read.",
  "shell.import.missing": "Columns not in the file, left empty: {names}.",
  "shell.import.problem.noHeader": "The first sheet is empty: it has no header row.",
  "shell.import.problem.noRows": "The file has no rows under the header.",
  "shell.import.problem.unknownColumns":
    "Columns that are not in the template: {names}. Remove them or rename them.",
  "shell.import.problem.repeatedColumns": "Columns that are there twice: {names}.",
  "shell.import.problem.noHeaderText": "Columns with values but no header: {names}.",
  "shell.import.problem.missingColumns": "Required columns that are missing: {names}.",
  "shell.import.problem.tooMany":
    "The file has {count} rows and the limit is {limit}. Split it into smaller files.",
  "shell.import.problem.tooLarge": "The file is too large. Split it into smaller files.",
  "shell.import.problem.unreadable":
    "The file could not be read. Save it as an Excel workbook (.xlsx) and choose it again.",
  "shell.import.problem.csv":
    "A .csv file cannot be imported. Save it as an Excel workbook (.xlsx) and choose it again.",
  "shell.import.problem.notXlsx":
    "This is not an Excel workbook (.xlsx). Save it as an Excel workbook (.xlsx) and choose it again.",
  "shell.import.problem.forbidden": "You are not allowed to import into this list.",
  "shell.import.problem.serverLimit":
    "The server takes fewer rows at once than this file has. Split it into smaller files.",
  "shell.import.errors.caption": "Errors",
  "shell.import.errors.row": "Row",
  "shell.import.errors.column": "Column",
  "shell.import.errors.value": "In the file",
  "shell.import.errors.message": "What is wrong",
  "shell.import.errors.download": "Download the errors",
  "shell.import.errors.shown": "The first {count} errors are shown here; the download has all of them.",
  "shell.import.errors.truncated": "There are more errors than the server listed.",
  "shell.import.cell.formula": "The formula has no value.",
  "shell.import.cell.dateAsText": "The cell holds a date where text belongs. Format the column as text.",
  "shell.import.cell.option": "Use one of: {options}.",
  "shell.import.cell.guid": "Not an identifier.",
  "shell.import.cell.json": "This is not a JSON object.",
  "shell.import.cell.bool": "Write {yes} or {no}.",
  "shell.import.cell.integer": "Not a whole number. Write it like {example}.",
  "shell.import.cell.decimal": "Not a number that can be read in one way. Write it like {example}.",
  "shell.import.cell.date": "Not a date, or it can be read two ways. Write it like {example} or 2026-03-25.",
  "shell.import.cell.datetime": "Not a date and time. Write it like {example}.",
  "shell.import.code.required": "This value is required.",
  "shell.import.code.invalid": "The value is not valid.",
  "shell.import.code.duplicate": "This record is already there, or twice in the file.",
  "shell.import.code.duplicateRows": "Rows {rows} of the file are the same record. Keep at most one of them.",
  "shell.import.code.exists": "A record with this value is already there.",
  "shell.import.code.ambiguous": "More than one record matches. Write its key instead.",
  "shell.import.code.unknown": "No record or value matches.",
};

/**
 * The Czech texts of the shell, one for every English one. {@link loadShellMessages} gives them for a Czech culture; an application that builds its translator by hand adds them to the
 * fallback of its translator for the culture `cs` (`{ ...shellMessages, ...shellMessagesCs, ...modules }`). Every key is a key of {@link shellMessages}.
 */
export const shellMessagesCs: Readonly<Record<string, string>> = {
  "shell.loading": "Načítám…",
  "shell.signOut": "Odhlásit",
  "shell.signedInAs": "Přihlášen jako {name}",
  "shell.menu": "Hlavní nabídka",
  "shell.menu.toggle": "Nabídka",
  "shell.toast.saved": "Uloženo",
  "shell.toast.created": "Vytvořeno",
  "shell.toast.dismiss": "Zavřít",
  "shell.unsaved.title": "Odejít bez uložení?",
  "shell.unsaved.detail": "Co jste na této stránce změnili, není uložené a ztratí se.",
  "shell.unsaved.leave": "Odejít",
  "shell.unsaved.stay": "Zůstat",
  "shell.palette.open": "Přejít na…",
  "shell.palette.shortcut": "Ctrl K",
  "shell.palette.shortcutMac": "⌘ K",
  "shell.palette.title": "Přejít na",
  "shell.palette.placeholder": "Napište název stránky",
  "shell.palette.placeholderRecords": "Napište název stránky nebo záznamu",
  "shell.palette.empty": "Neodpovídá žádná stránka.",
  "shell.palette.emptyRecords": "Nic neodpovídá.",
  "shell.palette.searching": "Hledám…",
  "shell.palette.failed": "Některé záznamy se nepodařilo prohledat.",
  "shell.create.open": "+ Vytvořit",
  "shell.create.title": "Vytvořit",
  "shell.create.placeholder": "Napište, co chcete vytvořit",
  "shell.create.empty": "Nic takového vytvořit nelze.",
  "shell.skipToContent": "Přejít na obsah",
  "shell.notFound.title": "Stránka nenalezena",
  "shell.notFound.detail": "Na adrese {path} nic není.",
  "shell.forbidden.title": "Bez přístupu",
  "shell.forbidden.detail": "Váš účet nemůže tuto stránku otevřít.",
  "shell.error.title": "Něco se pokazilo",
  "shell.error.reference": "Odkaz: {traceId}",
  "shell.error.retry": "Zkusit znovu",
  "shell.error.copy": "Kopírovat odkaz",
  "shell.error.copied": "Zkopírováno",
  "shell.version.available": "Je k dispozici nová verze aplikace.",
  "shell.version.reload": "Načíst znovu",
  "shell.version.dismiss": "Teď ne",
  "shell.grid.filterBy": "Filtrovat podle: {header}",
  "shell.grid.from": "{header}: od",
  "shell.grid.to": "{header}: do",
  "shell.grid.any": "Libovolný",
  "shell.grid.more": "Pište dál a seznam se zúží.",
  "shell.grid.columns": "Sloupce",
  "shell.grid.created": "Vytvořeno",
  "shell.grid.clear": "Zrušit filtry",
  "shell.grid.noMatch": "Žádný záznam neodpovídá filtrům.",
  "shell.history.title": "Historie",
  "shell.history.note":
    "Nejnovější změna se může objevit o několik sekund později. Historie sahá jen tak daleko, jak se uchovává auditní záznam.",
  "shell.history.reload": "Načíst znovu",
  "shell.history.empty": "V historii nejsou žádné změny.",
  "shell.history.kind.create": "Vytvořeno",
  "shell.history.kind.update": "Změněno",
  "shell.history.kind.delete": "Smazáno",
  "shell.history.kind.restore": "Obnoveno",
  "shell.history.kind.action": "Akce: {action}",
  "shell.history.kind.line.create": "Přidáno",
  "shell.history.kind.line.delete": "Odebráno",
  "shell.history.unnamed.user": "Uživatel ({id})",
  "shell.history.unnamed.agent": "Agent ({id})",
  "shell.history.unnamed.system": "Systém ({id})",
  "shell.history.unnamed.record": "Záznam ({id})",
  "shell.history.onBehalfOf": "za uživatele: {name}",
  "shell.history.noValue": "prázdné",
  "shell.history.changedTo": "změněno na",
  "shell.history.hidden": "Hodnota je skrytá",
  "shell.history.truncated": "Nejsou uvedeny všechny změny této položky.",
  "shell.files.title": "Soubory",
  "shell.files.add": "Přidat soubory",
  "shell.files.empty": "Zatím tu nejsou žádné soubory.",
  "shell.files.name": "Název",
  "shell.files.size": "Velikost",
  "shell.files.addedOn": "Přidáno",
  "shell.files.by": "Kým",
  "shell.files.downloadLabel": "Stáhnout {name}",
  "shell.files.remove": "Odebrat",
  "shell.files.removeLabel": "Odebrat {name}",
  "shell.files.removeTitle": "Odebrat {name}?",
  "shell.files.removeDetail": "Soubor se z tohoto záznamu odebere.",
  "shell.files.publish": "Zveřejnit",
  "shell.files.publishLabel": "Zveřejnit {name}",
  "shell.files.publishTitle": "Zveřejnit {name}?",
  "shell.files.publishDetail":
    "Kdo zná adresu, uvidí tento obrázek bez přihlášení. Zveřejní se kopie bez údajů z fotoaparátu, například o místě.",
  "shell.files.published": "Soubor {name} je zveřejněn",
  "shell.files.publicAddress": "Veřejná adresa",
  "shell.files.publicAddressLabel": "Veřejná adresa souboru {name}",
  "shell.files.unpublish": "Stáhnout zveřejnění",
  "shell.files.unpublishLabel": "Zrušit veřejnou adresu souboru {name}",
  "shell.files.unpublishTitle": "Zrušit veřejnou adresu souboru {name}?",
  "shell.files.unpublishDetail":
    "Adresa přestane fungovat. Prohlížeč nebo proxy si mohou obrázek chvíli ponechat, hodinu, pokud aplikace nenastaví jinak.",
  "shell.files.unpublished": "Veřejná adresa souboru {name} je zrušena",
  "shell.files.public": "Veřejně",
  "shell.files.removed": "{name}: odebráno",
  "shell.files.added": "{name}: přidáno",
  "shell.files.sending": "Odesílá se {name}: {percent} %",
  "shell.files.cancel": "Zrušit",
  "shell.files.failed": "{name} se nepodařilo přidat",
  "shell.files.dismiss": "Zavřít",
  "shell.translations.language": "Jazyk",
  "shell.translations.missing": "{language} (chybí)",
  "shell.translations.main": "Pole výše jsou v hlavním jazyce ({language}).",
  "shell.files.atCreation": "Soubory, které se přidají po uložení záznamu (nepovinné)",
  "shell.files.sendingAtCreation": "Přidávají se soubory k novému záznamu…",
  "shell.files.removeChosenLabel": "Nepřidávat {name}",
  "shell.files.createdWithout":
    "Záznam byl vytvořen, ale tyto soubory se nepřidaly: {names}. Otevřete záznam a přidejte je znovu.",
  "shell.record.empty": "Nevyplněno",
  "shell.record.yes": "Ano",
  "shell.record.no": "Ne",
  "shell.record.set": "Nastaveno",
  "shell.record.notSet": "Nenastaveno",
  "shell.record.copy": "Kopírovat",
  "shell.record.copied": "Zkopírováno",
  "shell.record.copyLabel": "Kopírovat: {label}",
  "shell.record.copiedLabel": "Zkopírováno: {label}",
  "shell.lines.cell": "{field}, řádek {line}",
  "shell.lines.line": "Řádek {line}",
  "shell.lines.remove": "Odebrat",
  "shell.lines.removeLine": "Odebrat řádek {line}",
  "shell.lines.removed": "Odebráno: {line}",
  "shell.lines.undo": "Zpět",
  "shell.lines.undoRemove": "Vrátit odebrané: {line}",
  "shell.lines.none": "Zatím žádné řádky.",
  "shell.lines.add": "Přidat řádek",
  "shell.lines.keys": "Enter: o řádek níž. {remove}: odebrat řádek. {save}: uložit.",
  "shell.lines.keys.remove": "Ctrl+Shift+Backspace",
  "shell.lines.keys.save": "Ctrl+Enter",
  "shell.lines.updating": "Částky se přepočítávají…",
  "shell.lines.previewFailed": "Částky teď nelze spočítat. Spočítají se při uložení.",
  "shell.record.edit": "Upravit",
  "shell.record.save": "Uložit",
  "shell.record.cancel": "Zrušit",
  "shell.warnings.title": "Před pokračováním zkontrolujte",
  "shell.warnings.confirm": "Přesto pokračovat",
  "shell.warnings.unnamed": "Pravidlo žádá o potvrzení.",
  "shell.record.close": "Zavřít",
  "shell.record.stale.title": "Záznam se mezitím změnil",
  "shell.record.stale.detail":
    "Někdo ho uložil po tom, co jste ho otevřeli. Co jste napsali, zůstává ve formuláři: zkopírujte si, co potřebujete, a pak načtěte aktuální verzi.",
  "shell.record.stale.reload": "Načíst aktuální verzi",
  "shell.record.discard.title": "Zahodit vaše změny?",
  "shell.record.discard.detail": "Načtení aktuální verze nahradí, co jste ve formuláři napsali.",
  "shell.record.discard.confirm": "Zahodit a načíst",
  "shell.list.search": "Hledat",
  "shell.list.more": "Načíst další",
  "shell.list.externalChanges": "Změny provedené v druhé aplikaci se zobrazí až po novém načtení seznamu.",
  "shell.record.externalChanges": "Změny provedené v druhé aplikaci se zobrazí až po novém načtení záznamu.",
  "shell.owner.scope": "Záznamy",
  "shell.owner.all": "Všechny",
  "shell.owner.mine": "Moje",
  "shell.deleted.scope": "Záznamy",
  "shell.deleted.live": "Aktivní",
  "shell.deleted.deleted": "Smazané",
  "shell.deleted.at": "Smazáno",
  "shell.deleted.actions": "Akce",
  "shell.deleted.restore": "Obnovit",
  "shell.deleted.restored": "Obnoveno",
  "shell.deleted.purge": "Trvale smazat",
  "shell.deleted.purged": "Trvale smazáno",
  "shell.deleted.purge.title": "Smazat tento záznam natrvalo?",
  "shell.deleted.purge.detail": "Záznam se i s jeho soubory odstraní natrvalo a nelze ho vrátit.",
  "shell.deleted.purge.confirm": "Smazat natrvalo",
  "shell.bulk.select": "Výběr",
  "shell.bulk.selectRow": "Vybrat {name}",
  "shell.bulk.selectAll": "Vybrat vše",
  "shell.bulk.group": "Vybrané záznamy",
  "shell.bulk.selected":
    "{count, plural, one {# vybraný} few {# vybrané} many {# vybraného} other {# vybraných}}",
  "shell.bulk.clear": "Zrušit výběr",
  "shell.bulk.delete": "Odstranit",
  "shell.bulk.change": "Změnit…",
  "shell.bulk.tooMany": "Najednou nejvýše {limit} záznamů.",
  "shell.bulk.delete.title":
    "{count, plural, one {Odstranit # záznam?} few {Odstranit # záznamy?} many {Odstranit # záznamu?} other {Odstranit # záznamů?}}",
  "shell.bulk.delete.soft":
    "Odstraní se společně: pokud to u jednoho nejde, neodstraní se žádný. Lze je obnovit v zobrazení Odstraněné.",
  "shell.bulk.delete.hard": "Odstraní se společně a natrvalo: pokud to u jednoho nejde, neodstraní se žádný.",
  "shell.bulk.delete.done":
    "{count, plural, one {# záznam odstraněn} few {# záznamy odstraněny} many {# záznamu odstraněno} other {# záznamů odstraněno}}",
  "shell.bulk.restore.title":
    "{count, plural, one {Obnovit # záznam?} few {Obnovit # záznamy?} many {Obnovit # záznamu?} other {Obnovit # záznamů?}}",
  "shell.bulk.restore.done":
    "{count, plural, one {# záznam obnoven} few {# záznamy obnoveny} many {# záznamu obnoveno} other {# záznamů obnoveno}}",
  "shell.bulk.allOrNone": "Všechny, nebo žádný.",
  "shell.bulk.change.title":
    "{count, plural, one {Změnit # záznam} few {Změnit # záznamy} many {Změnit # záznamu} other {Změnit # záznamů}}",
  "shell.bulk.change.field": "Pole",
  "shell.bulk.change.apply":
    "{count, plural, one {Změnit # záznam} few {Změnit # záznamy} many {Změnit # záznamu} other {Změnit # záznamů}}",
  "shell.bulk.change.ask":
    "{count, plural, one {Změnit # záznam?} few {Změnit # záznamy?} many {Změnit # záznamu?} other {Změnit # záznamů?}}",
  "shell.bulk.change.set":
    "Pole „{field}“ dostane v každém stejnou hodnotu. Pokud to u jednoho nejde, nezmění se žádný.",
  "shell.bulk.change.clear": "Pole „{field}“ se v každém vymaže. Pokud to u jednoho nejde, nezmění se žádný.",
  "shell.bulk.change.done":
    "{count, plural, one {# záznam změněn} few {# záznamy změněny} many {# záznamu změněno} other {# záznamů změněno}}",
  "shell.bulk.refused.title": "Nic se nezměnilo",
  "shell.bulk.refused.detail":
    "Nešlo zpracovat: {count, plural, one {# záznam} few {# záznamy} many {# záznamu} other {# záznamů}} z {total}.",
  "shell.bulk.refused.more": "Chyby má víc záznamů, než je uvedeno.",
  "shell.bulk.refused.ownPage":
    "Varování nelze potvrdit pro více záznamů najednou. Takový záznam otevřete a udělejte to na jeho stránce.",
  "shell.bulk.refused.deselect": "Zrušit jejich výběr",
  "shell.bulk.refused.dismiss": "Zavřít",
  "shell.bulk.error.notFound": "Záznam už neexistuje, nebo ho nesmíte měnit.",
  "shell.bulk.error.stale": "Mezitím ho změnil někdo jiný.",
  "shell.bulk.error.refused": "Odmítnuto ({code}).",
  "shell.deleted.undo": "Zpět",
  "shell.deleted.none": "Žádné smazané záznamy.",
  "shell.deleted.banner.title": "Tento záznam byl smazán",
  "shell.deleted.banner.detail": "Je smazaný.",
  "shell.deleted.banner.detailAt": "Byl smazán {date}.",
  "shell.deleted.banner.hint": "Obnovením ho vrátíte.",
  "shell.export.button": "Exportovat do Excelu",
  "shell.export.progress": "Exportuje se… řádků: {count}",
  "shell.export.progressOf": "Exportuje se… řádků: {count} z {total}",
  "shell.export.cancel": "Zrušit export",
  "shell.export.done": "Exportováno řádků: {count}",
  "shell.export.ids": "Propojené záznamy, u kterých zůstalo id místo názvu: {count}",
  "shell.export.leftOut": "V souboru nejsou: {fields}",
  "shell.export.limit.title": "Seznam je pro jeden export příliš dlouhý",
  "shell.export.limit.total":
    "Řádků je {total} a do exportu se jich vejde nejvýše {limit}. Seznam můžete zúžit filtrem, nebo exportovat prvních {limit} v zobrazeném pořadí.",
  "shell.export.limit.more":
    "Řádků je víc než {limit}, což je nejvíc, kolik se do exportu vejde. Seznam můžete zúžit filtrem, nebo exportovat prvních {limit} v zobrazeném pořadí.",
  "shell.export.limit.confirm": "Exportovat prvních {limit}",
  "shell.export.limit.cancel": "Zrušit",
  "shell.session.ended.title": "Vaše přihlášení skončilo",
  "shell.session.ended.detail":
    "Byli jste odhlášeni, protože přihlášení vypršelo a nešlo obnovit. Přihlaste se znovu a budete pokračovat tam, kde jste skončili.",
  "shell.session.signIn": "Přihlásit se",
  "shell.language.label": "Jazyk",
  "shell.group.sales": "Prodej",
  "shell.group.directory": "Adresář",
  "shell.group.catalog": "Katalog",
  "shell.group.settings": "Nastavení",
  "shell.group.administration": "Správa",
  "shell.group.host": "Hostitel",
  "shell.user.menu": "Nabídka účtu: {name}",
  "shell.user.tenant": "Tenant: {name}",
  "shell.validation.required": "Toto pole je povinné.",
  "shell.validation.maxLength": "Použijte nejvýše {max} znaků.",
  "shell.validation.integer": "Zadejte celé číslo, například 12.",
  "shell.validation.decimal": "Zadejte číslo, například 12,50.",
  "shell.validation.email": "Zadejte e-mailovou adresu, například jmeno@example.com.",
  "shell.validation.guid": "Zadejte identifikátor ve tvaru 0198c4a2-6f1e-7b3a-9c52-3d5e8f1a2b4c.",
  "shell.validation.json": "Toto není platný JSON. Zkontrolujte závorky, uvozovky a čárky.",
  "shell.validation.jsonObject": "Zadejte objekt JSON: názvy a hodnoty ve složených závorkách.",
  "shell.validation.jsonDepth": "Použijte nejvýše {max} úrovní vnoření.",
  "shell.validation.jsonCharacter": "Odstraňte znak U+0000.",
  "shell.validation.jsonLength": "Použijte nejvýše {max} znaků, mezery a konce řádků se nepočítají.",
  "shell.code.expand": "Rozbalit",
  "shell.code.copy": "Kopírovat",
  "shell.code.copied": "Zkopírováno",
  "shell.code.done": "Hotovo",
  "shell.import.button": "Import z Excelu",
  "shell.import.title": "Import z Excelu: {title}",
  "shell.import.intro":
    "Stáhněte šablonu, do každého řádku napište jeden záznam a vyberte soubor. Nejprve se zkontroluje: dokud import nepotvrdíte, nic se neuloží. V jednom souboru nejvýše {limit} řádků.",
  "shell.import.keyed": "Řádek, jehož {key} už existuje, se přeskočí.",
  "shell.import.keyedTogether": "Řádek se přeskočí, když už existuje záznam se stejnými údaji: {key}.",
  "shell.import.template": "Stáhnout šablonu",
  "shell.import.templateName": "šablona",
  "shell.import.file": "Vybrat soubor Excelu (.xlsx)",
  "shell.import.chosen": "Soubor: {name}",
  "shell.import.reading": "Kontroluje se soubor…",
  "shell.import.importing": "Importuje se…",
  "shell.import.yes": "Ano",
  "shell.import.no": "Ne",
  "shell.import.willCreate":
    "{count, plural, one {Vytvoří se # záznam.} few {Vytvoří se # záznamy.} many {Vytvoří se # záznamu.} other {Vytvoří se # záznamů.}}",
  "shell.import.skipped":
    "{count, plural, one {# řádek se přeskočí: jeho záznam už existuje.} few {# řádky se přeskočí: jejich záznamy už existují.} many {# řádku se přeskočí: jejich záznamy už existují.} other {# řádků se přeskočí: jejich záznamy už existují.}}",
  "shell.import.nothing": "Není co vytvořit.",
  "shell.import.again":
    "Opětovné odeslání stejného souboru vytvoří řádky znovu: nic zde záznamy od sebe nerozliší.",
  "shell.import.wrong":
    "{count, plural, one {# řádek je chybný.} few {# řádky jsou chybné.} many {# řádku je chybných.} other {# řádků je chybných.}} Dokud nejsou všechny řádky správně, nic se nenaimportuje.",
  "shell.import.confirm":
    "{count, plural, one {Importovat # záznam} few {Importovat # záznamy} many {Importovat # záznamu} other {Importovat # záznamů}}",
  "shell.import.recheck": "Zkontrolovat znovu",
  "shell.import.done":
    "{count, plural, one {Byl vytvořen # záznam.} few {Byly vytvořeny # záznamy.} many {Bylo vytvořeno # záznamu.} other {Bylo vytvořeno # záznamů.}}",
  "shell.import.close": "Zavřít",
  "shell.import.cancel": "Zrušit",
  "shell.import.sheets": "Čte se jen první list, {sheet}.",
  "shell.import.missing": "Sloupce, které v souboru nejsou a zůstanou prázdné: {names}.",
  "shell.import.problem.noHeader": "První list je prázdný: nemá řádek záhlaví.",
  "shell.import.problem.noRows": "Soubor nemá pod záhlavím žádné řádky.",
  "shell.import.problem.unknownColumns":
    "Sloupce, které v šabloně nejsou: {names}. Odstraňte je nebo přejmenujte.",
  "shell.import.problem.repeatedColumns": "Sloupce uvedené dvakrát: {names}.",
  "shell.import.problem.noHeaderText": "Sloupce s hodnotami bez záhlaví: {names}.",
  "shell.import.problem.missingColumns": "Chybějící povinné sloupce: {names}.",
  "shell.import.problem.tooMany": "Soubor má {count} řádků a limit je {limit}. Rozdělte ho na menší soubory.",
  "shell.import.problem.tooLarge": "Soubor je příliš velký. Rozdělte ho na menší soubory.",
  "shell.import.problem.unreadable":
    "Soubor nelze přečíst. Uložte ho jako sešit Excelu (.xlsx) a vyberte znovu.",
  "shell.import.problem.csv":
    "Soubor .csv nelze importovat. Uložte ho jako sešit Excelu (.xlsx) a vyberte znovu.",
  "shell.import.problem.notXlsx":
    "Toto není sešit Excelu (.xlsx). Uložte soubor jako sešit Excelu (.xlsx) a vyberte ho znovu.",
  "shell.import.problem.forbidden": "Do tohoto seznamu nesmíte importovat.",
  "shell.import.problem.serverLimit":
    "Server přijímá najednou méně řádků, než má tento soubor. Rozdělte ho na menší soubory.",
  "shell.import.errors.caption": "Chyby",
  "shell.import.errors.row": "Řádek",
  "shell.import.errors.column": "Sloupec",
  "shell.import.errors.value": "V souboru",
  "shell.import.errors.message": "Co je špatně",
  "shell.import.errors.download": "Stáhnout chyby",
  "shell.import.errors.shown": "Zde je prvních {count} chyb; stažený soubor obsahuje všechny.",
  "shell.import.errors.truncated": "Chyb je víc, než server uvedl.",
  "shell.import.cell.formula": "Vzorec nemá hodnotu.",
  "shell.import.cell.dateAsText": "Buňka obsahuje datum tam, kde patří text. Naformátujte sloupec jako text.",
  "shell.import.cell.option": "Použijte jednu z hodnot: {options}.",
  "shell.import.cell.guid": "Toto není identifikátor.",
  "shell.import.cell.json": "Toto není objekt JSON.",
  "shell.import.cell.bool": "Napište {yes} nebo {no}.",
  "shell.import.cell.integer": "Toto není celé číslo. Napište ho například jako {example}.",
  "shell.import.cell.decimal":
    "Toto není číslo, které lze číst jediným způsobem. Napište ho například jako {example}.",
  "shell.import.cell.date":
    "Toto není datum, nebo ho lze číst dvěma způsoby. Napište ho například jako {example} nebo 2026-03-25.",
  "shell.import.cell.datetime": "Toto není datum a čas. Napište je například jako {example}.",
  "shell.import.code.required": "Tato hodnota je povinná.",
  "shell.import.code.invalid": "Hodnota není platná.",
  "shell.import.code.duplicate": "Tento záznam už existuje, nebo je v souboru dvakrát.",
  "shell.import.code.duplicateRows": "Řádky {rows} souboru jsou tentýž záznam. Ponechte nejvýše jeden.",
  "shell.import.code.exists": "Záznam s touto hodnotou už existuje.",
  "shell.import.code.ambiguous": "Odpovídá více záznamů. Napište jeho klíč.",
  "shell.import.code.unknown": "Žádný záznam ani hodnota neodpovídá.",
};
