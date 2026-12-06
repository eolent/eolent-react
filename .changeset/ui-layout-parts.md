---
"@eolent/ui": minor
---

`@eolent/ui` gains the layout, text and icon parts of the contract (DS1b), so a screen can say what it means instead of writing classes: `Page` (the title as the page's one `h1`, its actions, its body and what opens under it), `Section` (a framed region named by its heading), `Stack`, `Inline`, `Columns` (columns by breakpoint, or a content and a side column with `aside`), `Toolbar`, `Text` (size, weight, tone), `Heading` (a level apart from its size) and `Icon` (decorative unless labelled) with the closed type `IconName` and the list `iconNames`. They take named steps, not sizes: a gap `xs` to `xl`, a breakpoint `sm`, `md` or `lg`, a text size `sm`, `base`, `lg` or `xl` (types `Gap`, `Breakpoint`, `Responsive`, `TextSize`, `TextWeight`, `TextTone`). The default kit maps each step to the Tailwind class the screens use today. No screen uses the parts yet, so nothing changes on screen.
