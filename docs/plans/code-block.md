# Plan: a code block for long texts (C1)

Status: proposed. Adds `CodeBlock` to `@eolent/ui`: a long text (a compose file, a payload, a log) shown the way a chat shows a snippet, as a read-only preview of its first lines with **Expand** (the whole text in a large dialog, edited there when the screen allows it) and **Copy**. It also fixes the `mono` `Textarea`, which cannot be made taller. Builds on `design-system-seam.md` (the `@eolent/ui` contract) and `ui-gaps.md`.

## Why

An application built on the kit shows the template of an environment, a compose file of 100 to 200 lines (eolent-branchyard, `web/src/modules/templates/`). The screen put it in a `Textarea` with `mono`, and the box was five lines high. Two things in the kit cause that:

- `Textarea` with `mono` sets `h-24` (a fixed height of 6rem). A fixed height wins over the `rows` attribute, so a screen cannot ask for more lines, and `check-screens.mjs` forbids the `className` and `style` it would need instead.
- Nothing in the kit shows a long text for reading. Every screen that has one (a webhook payload, a job's result, an audit entry's before and after, a template) would build its own box, and each would get the size wrong the same way.

Branchyard wrote a local `CodeBlock` (`code-block.tsx`, labels passed in, written to move here). This plan moves it into the kit.

## Decisions (proposed here, change by editing this file)

1. **`CodeBlock` is a part of `@eolent/ui`, so it is a contract change** under `design-system-seam.md`: the contract file lists it, the conformance tests of a design system cover it, and the default kit implements it. A design system that replaces `@eolent/ui` draws its own.
2. **Props:** `id`, `label` (the field label), `title` (the dialog's title), `value`, `labels` (`expand`, `copy`, `copied`, `done`, already localized, because `@eolent/ui` holds no texts), optional `onChange` (left out: read-only, also in the dialog), optional `previewLines` (default 12). No `language` and no syntax colours in C1: that needs a highlighter, which is a dependency and a bundle cost; it can come later behind the same props.
3. **The preview is read-only and the dialog is where a text is edited.** A page then never holds a half-edited long text, and the screen's own Save button keeps saving what the screen holds. `Done` closes the dialog; Escape and the backdrop do the same.
4. **`Copy` uses the clipboard API and says "Copied"** until the text changes. Where the API is missing (an insecure context), the button is left out rather than failing.
5. **The preview shows `min(previewLines, number of lines)` lines, at least 3.** The box scrolls for the rest. The dialog's box is 20 to 40 rows, again by the number of lines.
6. **The `mono` `Textarea` honours `rows`.** `h-24` becomes `min-h-24`, so the box starts at six lines as today and a screen that passes `rows` gets it. This is a bug fix to an existing part; screens that pass no `rows` look the same.
7. **Agents are told.** AGENTS.md of this repository and the web template's README say: a text longer than a few lines is a `CodeBlock`, not a `Textarea`. The `eolent` plugin's skills that add a screen say the same.

## Steps

**C1a, `@eolent/ui`: the `mono` `Textarea` honours `rows`.** The class change, a test that a `rows` of 20 gives a box taller than the default (the DOM has no layout, so the test checks that no fixed height class is present), changeset (patch).

**C1b, `@eolent/ui`: `CodeBlock`.** The component from Branchyard, its entry in the contract file and the conformance tests, README `## API` bullet, a story in the sample, tests (preview line count, Expand opens the dialog, edit in the dialog calls `onChange`, read-only without `onChange`, Copy). Changeset (minor).

**C1c, the kit's own screens.** The ones with a long text move to it: the webhook delivery payloads and the audit entry's changes, where they use a plain box today. Listed in the pull request; a screen that cannot move says why here.

_Result (2026-12-17):_ nothing to move. The webhook screens show the secret and the event id as short `Code`, and the audit screen shows each change as one short value per path (`Code`); neither draws a long text in a plain box. The first screen that shows one is Branchyard's template version, which is C1e.

**C1d, agents.** Decision 7.

**C1e, release and consumption.** Cut the next alpha. eolent-branchyard raises its pin, deletes its local `code-block.tsx` and imports the kit's; the pin of eolent-dotnet and eolent-kotlin's web templates follows with the usual release.

## Open questions

- **Q1.** Is `Copy` enough, or should the dialog also offer a download? Proposal: Copy only; a download is a screen's own action.
- **Q2.** Syntax colours later: one highlighter for YAML and JSON only, loaded on demand? Proposal: decide when a second screen asks.
