// The icons of the contract (plan docs/plans/design-system-seam.md, decision 2): a screen names an icon and the implementation draws it, so a company maps the names to its own icon set.
// The list is closed; adding a name is a change of the contract with a changeset. The default kit draws each one as inline SVG on a 24 by 24 grid with a stroke in the current colour.
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";

/** The names of the icons, in the order of the README. */
export const iconNames = [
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
] as const;

/** The name of an icon of the contract. */
export type IconName = (typeof iconNames)[number];

// The drawings: path data on a 24 by 24 grid, drawn with a round 2-unit stroke and no fill.
const drawings: Readonly<Record<IconName, readonly string[]>> = {
  add: ["M12 5v14", "M5 12h14"],
  edit: ["M4 20h4L19 9l-4-4L4 16z", "M13 7l4 4"],
  delete: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 13h10l1-13", "M9 7V4h6v3"],
  search: ["M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z", "M20 20l-4-4"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  "chevron-left": ["M15 6l-6 6l6 6"],
  "chevron-right": ["M9 6l6 6l-6 6"],
  "chevron-down": ["M6 9l6 6l6-6"],
  check: ["M5 12l5 5L20 7"],
  warning: ["M12 3L2 20h20z", "M12 10v4", "M12 17h.01"],
  info: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", "M12 11v5", "M12 8h.01"],
  user: ["M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z", "M4 20c0-4 4-6 8-6s8 2 8 6"],
  "sign-out": ["M10 4H5v16h5", "M14 8l4 4l-4 4", "M18 12H9"],
  sun: [
    "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
    "M12 2v2",
    "M12 20v2",
    "M2 12h2",
    "M20 12h2",
    "M4.9 4.9l1.4 1.4",
    "M17.7 17.7l1.4 1.4",
    "M4.9 19.1l1.4-1.4",
    "M17.7 6.3l1.4-1.4",
  ],
  moon: ["M20 14.5A8 8 0 0 1 9.5 4A8 8 0 1 0 20 14.5z"],
};

export type IconProps = Omit<ComponentProps<"svg">, "children"> & {
  /** Which icon. */
  readonly name: IconName;
  /** What the icon says, already localized, when it is the only content of a control or says something the text beside it does not. Left out, the icon is decorative and hidden from assistive technology. */
  readonly label?: string;
};

/** An icon of the contract, drawn in the current text colour, sized to sit in a line of text (1rem in the default kit). Decorative unless it has a `label`. */
export function Icon({ name, label, className, ...props }: IconProps): ReactNode {
  const named = label !== undefined && label !== "";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      data-icon={name}
      {...(named ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {drawings[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
