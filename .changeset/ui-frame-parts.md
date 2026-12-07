---
"@eolent/ui": minor
---

New contract parts for the frame of an application and what floats over a page (DS1c-1 of `docs/plans/design-system-seam.md`): `AppFrame`, `SkipLink`, `AppHeader`, `AppNavToggle`, `AppBody`, `AppNav`, `AppNavNote`, `AppNavGroup`, `AppNavLink`, `AppMain`, `Kbd`, `UserButton`, `Popover`, `PopoverPanel`, `PopoverSection`, `Listbox`, `ListboxOption`, `ToastRegion`, `Toast`, `Checkbox`, `DialogFooter`, `Link` and `AlertActions`. New props: `Button size="xs"`, `Input numeric`, `FormField wide`, and `action` and `actionGap` of `AlertDescription`. The default kit draws them as the shell draws its frame today, so a screen that moves to them looks the same; another implementation draws them with its own components.
