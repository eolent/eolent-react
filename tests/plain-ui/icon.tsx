// The plain kit's icon set: one character per name of the contract, drawn as SVG text in the current colour. A company maps the same names to its own icon set.
import type { ReactNode } from "react";
import { cn } from "./base.ts";
import type { IconName, IconProps, Ui } from "./types.ts";

export const iconNames: Ui["iconNames"] = [
  "add",
  "edit",
  "delete",
  "search",
  "close",
  "menu",
  "chevron-left",
  "chevron-right",
  "chevron-down",
  "check",
  "warning",
  "info",
  "user",
  "sign-out",
  "sun",
  "moon",
];

const glyphs: Readonly<Record<IconName, string>> = {
  add: "+",
  edit: "✎",
  delete: "✕",
  search: "⌕",
  close: "×",
  menu: "≡",
  "chevron-left": "‹",
  "chevron-right": "›",
  "chevron-down": "⌄",
  check: "✓",
  warning: "!",
  info: "i",
  user: "☺",
  "sign-out": "⇥",
  sun: "☼",
  moon: "☾",
};

export function Icon({ name, label, className, ...props }: IconProps): ReactNode {
  const named = label !== undefined && label !== "";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      focusable="false"
      data-icon={name}
      {...(named ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn("plain-icon", className)}
      {...props}
    >
      <text x="8" y="12.5" textAnchor="middle" fontSize="13" fill="currentColor">
        {glyphs[name]}
      </text>
    </svg>
  );
}
