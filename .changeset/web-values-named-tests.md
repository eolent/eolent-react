---
"@eolent/web": patch
---

The screen tests `eolent-web screens` writes for an entity whose only text field has fixed values (a `status`) now pass: they look for the value the sample row holds (not `Sample status`), pick a value instead of typing words, and change it to another one. Run `eolent-web screens` again for such an entity.
