// The layout and text parts of the contract (plan docs/plans/design-system-seam.md, decisions 2 and 6): a screen says what it means (a gap step, a breakpoint, a text size) and the
// implementation decides how it looks. The default kit maps each step to the Tailwind class the screens used before DS1b; docs/plans/design-system-scales.md has the count and the
// rounding table. Tailwind finds classes by reading the sources, so every class below is written out in full (no class is built from pieces).
import { cloneElement, isValidElement, useId } from "react";
import type { ComponentProps, HTMLAttributes, ReactElement, ReactNode } from "react";
import { cn } from "./cn.ts";
import { CardContent, CardHeader, CardTitle, shows } from "./components.tsx";

/** A step of the spacing scale: the gap between parts, from the tightest (`xs`) to the widest (`xl`). */
export type Gap = "xs" | "sm" | "md" | "lg" | "xl";

/** A breakpoint: a layout that changes with the width of the screen changes at `sm` (a large phone and up), `md` (a tablet and up) or `lg` (a desktop and up). */
export type Breakpoint = "sm" | "md" | "lg";

/** A value that may change with the width of the screen: one value for every width, or a value from no width up (`base`) and from each breakpoint up. */
export type Responsive<T> = T | { readonly base?: T; readonly sm?: T; readonly md?: T; readonly lg?: T };

/** A text size, from small print (`sm`) to a title (`xl`). */
export type TextSize = "sm" | "base" | "lg" | "xl";

/** A text weight. */
export type TextWeight = "normal" | "medium" | "semibold";

/** The tone of a text: `default` (the text colour), `muted` (secondary text: a hint, a date, a count), `destructive` (an error). */
export type TextTone = "default" | "muted" | "destructive";

type Width = "base" | Breakpoint;

/** The same props, each of which may also be given as `undefined` (what a destructured optional prop is). */
type Loose<T> = { readonly [K in keyof T]?: T[K] | undefined };

const widths: readonly Width[] = ["base", "sm", "md", "lg"];

function responsiveClasses<T extends string | number>(
  value: T | Loose<{ base: T; sm: T; md: T; lg: T }> | undefined,
  table: Readonly<Record<Width, Readonly<Record<T, string>>>>,
): string[] {
  if (value === undefined) {
    return [];
  }
  if (typeof value !== "object") {
    return [table.base[value]];
  }
  return widths.flatMap((width) => {
    const step = value[width];
    return step === undefined ? [] : [table[width][step]];
  });
}

// The default kit's scale: xs 0.25rem, sm 0.5rem, md 0.75rem, lg 1rem, xl 1.5rem (Tailwind's 1, 2, 3, 4 and 6), the gaps the screens used.
const gapClasses: Readonly<Record<Width, Readonly<Record<Gap, string>>>> = {
  base: { xs: "gap-1", sm: "gap-2", md: "gap-3", lg: "gap-4", xl: "gap-6" },
  sm: { xs: "sm:gap-1", sm: "sm:gap-2", md: "sm:gap-3", lg: "sm:gap-4", xl: "sm:gap-6" },
  md: { xs: "md:gap-1", sm: "md:gap-2", md: "md:gap-3", lg: "md:gap-4", xl: "md:gap-6" },
  lg: { xs: "lg:gap-1", sm: "lg:gap-2", md: "lg:gap-3", lg: "lg:gap-4", xl: "lg:gap-6" },
};

const columnGapClasses: Readonly<Record<Width, Readonly<Record<Gap, string>>>> = {
  base: { xs: "gap-x-1", sm: "gap-x-2", md: "gap-x-3", lg: "gap-x-4", xl: "gap-x-6" },
  sm: { xs: "sm:gap-x-1", sm: "sm:gap-x-2", md: "sm:gap-x-3", lg: "sm:gap-x-4", xl: "sm:gap-x-6" },
  md: { xs: "md:gap-x-1", sm: "md:gap-x-2", md: "md:gap-x-3", lg: "md:gap-x-4", xl: "md:gap-x-6" },
  lg: { xs: "lg:gap-x-1", sm: "lg:gap-x-2", md: "lg:gap-x-3", lg: "lg:gap-x-4", xl: "lg:gap-x-6" },
};

const rowGapClasses: Readonly<Record<Gap, string>> = {
  xs: "gap-y-1",
  sm: "gap-y-2",
  md: "gap-y-3",
  lg: "gap-y-4",
  xl: "gap-y-6",
};

type Direction = "vertical" | "horizontal";

const directionClasses: Readonly<Record<Width, Readonly<Record<Direction, string>>>> = {
  base: { vertical: "flex-col", horizontal: "flex-row" },
  sm: { vertical: "sm:flex-col", horizontal: "sm:flex-row" },
  md: { vertical: "md:flex-col", horizontal: "md:flex-row" },
  lg: { vertical: "lg:flex-col", horizontal: "lg:flex-row" },
};

type Align = "start" | "center" | "end" | "stretch" | "baseline";

const alignClasses: Readonly<Record<Width, Readonly<Record<Align, string>>>> = {
  base: {
    start: "items-start",
    center: "items-center",
    end: "items-end",
    stretch: "items-stretch",
    baseline: "items-baseline",
  },
  sm: {
    start: "sm:items-start",
    center: "sm:items-center",
    end: "sm:items-end",
    stretch: "sm:items-stretch",
    baseline: "sm:items-baseline",
  },
  md: {
    start: "md:items-start",
    center: "md:items-center",
    end: "md:items-end",
    stretch: "md:items-stretch",
    baseline: "md:items-baseline",
  },
  lg: {
    start: "lg:items-start",
    center: "lg:items-center",
    end: "lg:items-end",
    stretch: "lg:items-stretch",
    baseline: "lg:items-baseline",
  },
};

type Justify = "start" | "center" | "end" | "between";

const justifyClasses: Readonly<Record<Width, Readonly<Record<Justify, string>>>> = {
  base: { start: "justify-start", center: "justify-center", end: "justify-end", between: "justify-between" },
  sm: {
    start: "sm:justify-start",
    center: "sm:justify-center",
    end: "sm:justify-end",
    between: "sm:justify-between",
  },
  md: {
    start: "md:justify-start",
    center: "md:justify-center",
    end: "md:justify-end",
    between: "md:justify-between",
  },
  lg: {
    start: "lg:justify-start",
    center: "lg:justify-center",
    end: "lg:justify-end",
    between: "lg:justify-between",
  },
};

interface FlowProps {
  /** The gap between the children; `rowGap` sets the gap between wrapped rows apart from it. */
  readonly gap?: Responsive<Gap>;
  readonly rowGap?: Gap;
  readonly align?: Responsive<Align>;
  readonly justify?: Responsive<Justify>;
  /** Whether the children wrap onto a new row when they do not fit. */
  readonly wrap?: boolean;
}

function flowClasses({ gap, rowGap, align, justify, wrap }: Loose<FlowProps>, defaultGap: Gap): string[] {
  const gapValue = gap ?? defaultGap;
  // A `base` given as `undefined` (an optional prop passed on) keeps the default, like a `base` left out.
  const withBase =
    typeof gapValue === "object" ? { ...gapValue, base: gapValue.base ?? defaultGap } : gapValue;
  return [
    // A row gap of its own: the gap given is then the gap between the children of a row only, at every width.
    ...(rowGap === undefined
      ? responsiveClasses(withBase, gapClasses)
      : [...responsiveClasses(withBase, columnGapClasses), rowGapClasses[rowGap]]),
    ...responsiveClasses(align, alignClasses),
    ...responsiveClasses(justify, justifyClasses),
    wrap === true ? "flex-wrap" : "",
  ];
}

// The props every element has (no `ref` and no props of one element type), because the element may also be a list.
export type StackProps = HTMLAttributes<HTMLElement> &
  FlowProps & {
    /** `vertical` (the default) puts the children under each other, `horizontal` beside each other; it may change with the width (`{ base: "vertical", sm: "horizontal" }`). */
    readonly direction?: Responsive<Direction>;
    /** The element: `div` (the default), or `ul` or `ol` for a list, whose children are `<li>`s. */
    readonly as?: "div" | "ul" | "ol";
    /** Set apart from what is above it by a line, with the `lg` space between the line and the children (the part of a record that removes it, under its form). */
    readonly separated?: boolean;
  };

/** Children under each other (or beside each other) with a gap of the scale between them (`<div>`). */
export function Stack({
  as: Element = "div",
  direction = "vertical",
  gap,
  rowGap,
  align,
  justify,
  wrap,
  separated,
  className,
  ...props
}: StackProps): ReactNode {
  return (
    <Element
      className={cn(
        "flex",
        separated === true ? "border-t pt-4" : "",
        // A direction given only from a breakpoint up is vertical below it (a plain flex container would be a row).
        ...responsiveClasses(
          typeof direction === "object" ? { ...direction, base: direction.base ?? "vertical" } : direction,
          directionClasses,
        ),
        ...flowClasses({ gap, rowGap, align, justify, wrap }, "lg"),
        className,
      )}
      {...props}
    />
  );
}

export type InlineProps = ComponentProps<"span"> & FlowProps;

/** Short content in a line, such as a badge beside a name or a count beside a label (`<span>`, so it may sit inside a paragraph or a cell). The children are centred on the line. */
export function Inline({
  gap,
  rowGap,
  align = "center",
  justify,
  wrap,
  className,
  ...props
}: InlineProps): ReactNode {
  return (
    <span
      className={cn("inline-flex", ...flowClasses({ gap, rowGap, align, justify, wrap }, "sm"), className)}
      {...props}
    />
  );
}

/**
 * A row of controls above a list, such as its search box and filters, or the buttons of a form: they wrap onto a new row on a narrow screen and line up at their bottom edge (`<div>`). When the row holds a `FormField`, the
 * controls line up by the control instead: every field's label sits on the same line, every control (and every button or bare control beside them) on the next, and a field's help or error text hangs below its control without
 * lifting its label.
 */
export function Toolbar({ className, ...props }: ComponentProps<"div">): ReactNode {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end gap-3",
        // With a field in the row: tops aligned, and what is not a field starts one label below the top (the label's line, leading-none text-sm, plus the field's gap-1.5), where the fields' controls start. A label stays on one line, so the offset holds.
        "has-[>[data-form-field]]:items-start [&:has(>[data-form-field])>:not([data-form-field])]:mt-5 [&>[data-form-field]>label]:whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

type ColumnCount = 1 | 2 | 3 | 4 | 5 | 6;

const columnClasses: Readonly<Record<Width, Readonly<Record<ColumnCount, string>>>> = {
  base: {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-3",
    4: "grid-cols-4",
    5: "grid-cols-5",
    6: "grid-cols-6",
  },
  sm: {
    1: "sm:grid-cols-1",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-4",
    5: "sm:grid-cols-5",
    6: "sm:grid-cols-6",
  },
  md: {
    1: "md:grid-cols-1",
    2: "md:grid-cols-2",
    3: "md:grid-cols-3",
    4: "md:grid-cols-4",
    5: "md:grid-cols-5",
    6: "md:grid-cols-6",
  },
  lg: {
    1: "lg:grid-cols-1",
    2: "lg:grid-cols-2",
    3: "lg:grid-cols-3",
    4: "lg:grid-cols-4",
    5: "lg:grid-cols-5",
    6: "lg:grid-cols-6",
  },
};

const asideClasses: Readonly<Record<Breakpoint, string>> = {
  sm: "sm:grid-cols-[minmax(0,1fr)_17rem]",
  md: "md:grid-cols-[minmax(0,1fr)_17rem]",
  lg: "lg:grid-cols-[minmax(0,1fr)_17rem]",
};

export type ColumnsProps = ComponentProps<"div"> & {
  /** The gap between the columns and the rows. */
  readonly gap?: Responsive<Gap>;
  /** The gap between the rows, when it differs from `gap`. */
  readonly rowGap?: Gap;
  /** How the cells of a row line up when they differ in height: `stretch` (the default: each as tall as the row), `start` (each at the top, as tall as its content), `center`, `end` or `baseline`. */
  readonly align?: Responsive<Align>;
} & (
    | {
        /** How many columns of equal width, by width of the screen (1 to 6); one column below the first breakpoint given. `{ sm: 2 }` is the long form of a record. */
        readonly columns?: Responsive<ColumnCount>;
        readonly aside?: never;
      }
    | {
        readonly columns?: never;
        /** From this breakpoint up, two columns: the content and a narrow side column (a summary beside a record). Below it, one column. Not given with `columns` (a type error). */
        readonly aside: Breakpoint;
      }
  );

/** Children in columns that change with the width of the screen (`<div>`), filled row by row. Each child is one cell. */
export function Columns({
  columns,
  aside,
  gap,
  rowGap,
  align,
  className,
  ...props
}: ColumnsProps): ReactNode {
  return (
    <div
      className={cn(
        "grid",
        ...responsiveClasses(columns, columnClasses),
        // Below the breakpoint, one column that a wide child (a table that scrolls in its own frame) cannot widen beyond the page.
        aside === undefined ? "" : `grid-cols-1 ${asideClasses[aside]}`,
        ...flowClasses({ gap, rowGap, align }, "lg"),
        className,
      )}
      {...props}
    />
  );
}

const stickyClasses: Readonly<Record<Breakpoint, string>> = {
  sm: "sm:sticky sm:top-4 sm:self-start",
  md: "md:sticky md:top-4 md:self-start",
  lg: "lg:sticky lg:top-4 lg:self-start",
};

export type AsideProps = ComponentProps<"aside"> & {
  /** From this breakpoint up (the one of its `Columns aside`), it stays in view at the top of the window while the content beside it scrolls; below it, it follows the content. */
  readonly sticky?: Breakpoint;
};

/** The narrow side column of a `Columns aside`, such as the totals beside an invoice (`<aside>`, a `complementary` region). */
export function Aside({ sticky, className, ...props }: AsideProps): ReactNode {
  return <aside className={cn(sticky === undefined ? "" : stickyClasses[sticky], className)} {...props} />;
}

/** The buttons of a row of a table, such as Edit and Remove (`<span>`): beside each other with the `sm` gap in the flow of the cell's text, so in a narrow cell they wrap onto lines of their own. */
export function RowActions({ className, ...props }: ComponentProps<"span">): ReactNode {
  return <span className={cn("[&>*:not(:last-child)]:mr-2", className)} {...props} />;
}

/** A quiet framed box inside a section that sums something up, such as the totals of an invoice (`<section>`; name it with `aria-label` or a heading through `aria-labelledby`). Its children are under each other with the `sm` gap. */
export function Panel({ className, ...props }: ComponentProps<"section">): ReactNode {
  return (
    <section
      className={cn("flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-4", className)}
      {...props}
    />
  );
}

const fieldActionClasses: Readonly<Record<Breakpoint, string>> = {
  sm: "sm:pt-6",
  md: "md:pt-6",
  lg: "lg:pt-6",
};

export type FieldActionProps = ComponentProps<"div"> & {
  /** The breakpoint from which the fields stand in one row with the button: from there up the button moves down to the line of their controls, under their labels. */
  readonly inRowFrom?: Breakpoint;
};

/** The button of a form whose fields stand in columns, such as the entry row of a list (`<div>`, one cell of the `Columns`): at the end of its cell, and on the line of the fields' controls where they stand in one row (`inRowFrom`). */
export function FieldAction({ inRowFrom, className, ...props }: FieldActionProps): ReactNode {
  return (
    <div
      className={cn(
        "flex justify-end",
        inRowFrom === undefined ? "" : fieldActionClasses[inRowFrom],
        className,
      )}
      {...props}
    />
  );
}

export type DetailListProps = ComponentProps<"dl"> & {
  /** How many columns of equal width, by width of the screen (1 to 6), as for `Columns`; one column below the first breakpoint given. */
  readonly columns?: Responsive<ColumnCount>;
  /** The gap between the columns and the rows. */
  readonly gap?: Responsive<Gap>;
  /** The gap between the rows, when it differs from `gap`. */
  readonly rowGap?: Gap;
  /** The text size of the whole list (a `TextSize`), for `Detail`s whose `look` takes the size of what surrounds them; left out, the size of what surrounds the list. */
  readonly size?: TextSize;
  /** A line under the fields, such as a badge for a flag of the record: it follows the list (a `<dl>` holds only terms and definitions), one row gap below it, and the list and the note are then wrapped in a `<div>`. */
  readonly note?: ReactNode;
};

/** The read-only fields of a record, each a `Detail` (`<dl>`), in columns that change with the width of the screen, filled row by row. */
// The space above a DetailList's note: the list's row gap, so the note sits where one more row of the grid would.
const noteGapClasses: Readonly<Record<Gap, string>> = {
  xs: "mt-1",
  sm: "mt-2",
  md: "mt-3",
  lg: "mt-4",
  xl: "mt-6",
};

export function DetailList({
  columns,
  gap,
  rowGap,
  size,
  note,
  className,
  children,
  ...props
}: DetailListProps): ReactNode {
  const list = (
    <dl
      className={cn(
        "grid",
        ...responsiveClasses(columns, columnClasses),
        ...flowClasses({ gap, rowGap }, "lg"),
        size === undefined ? "" : sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </dl>
  );
  if (!shows(note)) {
    return list;
  }
  // A <dl> holds only its terms and definitions, so the note follows it, one row gap below, in the list's text size.
  const noteGap = rowGap ?? (typeof gap === "object" ? (gap.base ?? "lg") : (gap ?? "lg"));
  return (
    <div className={size === undefined ? undefined : sizeClasses[size]}>
      {list}
      <div className={noteGapClasses[noteGap]}>{note}</div>
    </div>
  );
}

/** How a `Detail` looks: `field` (a small label in capitals above the value), `plain` (a quiet label above the value, in the size of the list), `row` (the label at the start of a line and the value at its end, a line of a summary) or `total` (a `row` set apart by a line above it and in bold, the sum of a summary). */
export type DetailLook = "field" | "plain" | "row" | "total";

export type DetailProps = ComponentProps<"div"> & {
  /** The name of the field (its `<dt>`). */
  readonly label: ReactNode;
  /** The value (its `<dd>`). */
  readonly children?: ReactNode;
  /** How it looks; `field` unless given. */
  readonly look?: DetailLook;
  /** Takes the whole row of its `DetailList` (a long text, a note), as a `wide` `FormField` does in `Columns`. */
  readonly wide?: boolean | undefined;
};

const detailClasses: Readonly<Record<DetailLook, { wrapper: string; label: string; value: string }>> = {
  field: {
    wrapper: "flex flex-col gap-1",
    label: "text-xs uppercase tracking-wide text-muted-foreground",
    value: "break-all text-sm",
  },
  plain: { wrapper: "", label: "text-muted-foreground", value: "" },
  row: { wrapper: "flex justify-between gap-3", label: "text-muted-foreground", value: "" },
  total: {
    wrapper: "mt-1 flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold",
    label: "",
    value: "",
  },
};

/** One field of a `DetailList`: its name and its value (`<div>` holding `<dt>` and `<dd>`), as `look` says. A `field`'s long value without spaces (an id) breaks anywhere rather than widen the page. */
export function Detail({
  label,
  children,
  look = "field",
  wide,
  className,
  ...props
}: DetailProps): ReactNode {
  const classes = detailClasses[look];
  return (
    <div className={cn(classes.wrapper, wide === true && "col-span-full", className) || undefined} {...props}>
      <dt className={classes.label || undefined}>{label}</dt>
      <dd className={classes.value || undefined}>{children}</dd>
    </div>
  );
}

// The default kit's text sizes: sm 0.75rem, base 0.875rem, lg 1rem, xl 1.125rem (Tailwind's xs, sm, base and lg), the sizes the screens used; base is the text of a page.
const sizeClasses: Readonly<Record<TextSize, string>> = {
  sm: "text-xs",
  base: "text-sm",
  lg: "text-base",
  xl: "text-lg",
};

const weightClasses: Readonly<Record<TextWeight, string>> = {
  normal: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
};

const toneClasses: Readonly<Record<TextTone, string>> = {
  default: "",
  muted: "text-muted-foreground",
  destructive: "text-destructive",
};

interface TextStyle {
  /** The size; left out, the text has the size of what surrounds it. */
  readonly size?: TextSize;
  /** The weight; left out, the weight of what surrounds it. */
  readonly weight?: TextWeight;
  /** The tone; left out, the colour of what surrounds it. */
  readonly tone?: TextTone;
  /** A fixed-width font, for an identifier or a code. */
  readonly mono?: boolean;
  /** One line, cut with an ellipsis when it does not fit. */
  readonly truncate?: boolean;
  /** Capitals, spaced a little: a small label above or before a value (the name of a field, a kind). */
  readonly caps?: boolean;
  /** Slanted: a stand-in for a value that is not there yet (a draft that has no number). */
  readonly italic?: boolean;
}

function textClasses({ size, weight, tone, mono, truncate, caps, italic }: Loose<TextStyle>): string[] {
  return [
    italic === true ? "italic" : "",
    size === undefined ? "" : sizeClasses[size],
    caps === true ? "uppercase tracking-wide" : "",
    weight === undefined ? "" : weightClasses[weight],
    tone === undefined ? "" : toneClasses[tone],
    mono === true ? "font-mono" : "",
    truncate === true ? "truncate" : "",
  ];
}

export type TextProps = ComponentProps<"p"> &
  TextStyle & {
    /** The element: `p` (a paragraph, the default), `span` (text inside a line) or `div`. */
    readonly as?: "p" | "span" | "div";
  };

/** Text in a size, a weight and a tone of the contract (`<p>` unless `as` says otherwise). */
export function Text({
  as: Element = "p",
  size,
  weight,
  tone,
  mono,
  truncate,
  caps,
  italic,
  className,
  ...props
}: TextProps): ReactNode {
  return (
    <Element
      className={cn(...textClasses({ size, weight, tone, mono, truncate, caps, italic }), className)}
      {...props}
    />
  );
}

export type HeadingProps = ComponentProps<"h2"> &
  Omit<TextStyle, "size" | "weight"> & {
    /** The level of the heading (`h1` to `h6`): the place in the outline of the page, not its size. A page has one `h1`, its `Page` title. */
    readonly level: 1 | 2 | 3 | 4 | 5 | 6;
    /** The size; `base` unless given. */
    readonly size?: TextSize;
    /** The weight; `medium` unless given. */
    readonly weight?: TextWeight;
  };

/** A heading of a part of a page (`<h1>` to `<h6>` by `level`); its size and weight are separate from its level, so a small heading deep in a form can still be `h3`. */
export function Heading({
  level,
  size = "base",
  weight = "medium",
  tone,
  mono,
  truncate,
  caps,
  italic,
  className,
  ...props
}: HeadingProps): ReactNode {
  const Element = `h${String(level)}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  return (
    <Element
      className={cn(...textClasses({ size, weight, tone, mono, truncate, caps, italic }), className)}
      {...props}
    />
  );
}

export type CodeProps = ComponentProps<"code"> & {
  /** The size; left out, the size of what surrounds it. */
  readonly size?: TextSize;
  /** Set apart on a quiet background, for a value a person reads out or copies (an id); left out, plain code in the line. */
  readonly boxed?: boolean;
};

/** An identifier, a code or a path in a fixed-width font (`<code>`), plain in the line or `boxed`. */
export function Code({ size, boxed, className, ...props }: CodeProps): ReactNode {
  return (
    <code
      className={cn(boxed === true ? "rounded bg-muted px-2 py-1" : "", ...textClasses({ size }), className)}
      {...props}
    />
  );
}

export type PageProps = Omit<ComponentProps<"div">, "title"> & {
  /** The title of the page, its one `h1`. */
  readonly title: ReactNode;
  /** The page's own actions, beside the title (the button that creates a record). */
  readonly actions?: ReactNode;
  /** What opens under the page's main area, usually the `Section` of the open record. */
  readonly detail?: ReactNode;
  /** The body of the page: its toolbar, list or form. */
  readonly children?: ReactNode;
  /** The gap between the parts of the body; `lg` unless given. */
  readonly gap?: Gap;
};

/** A page of a module: the title as the page's one `h1`, the page's actions beside it, the body, and what opens under it (`detail`). */
export function Page({
  title,
  actions,
  detail,
  children,
  gap = "lg",
  className,
  ...props
}: PageProps): ReactNode {
  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div className="rounded-lg border border-border bg-card text-card-foreground shadow-sm">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{title}</CardTitle>
          {actions}
        </CardHeader>
        <CardContent className={cn("flex flex-col", gapClasses.base[gap])}>{children}</CardContent>
      </div>
      {detail}
    </div>
  );
}

// The room around a `Standalone`: the steps of the gap scale (the default kit's padding of the same size) or none.
const paddingClasses: Readonly<Record<Gap | "none", string>> = {
  none: "",
  xs: "p-1",
  sm: "p-2",
  md: "p-3",
  lg: "p-4",
  xl: "p-6",
};

export type StandaloneProps = ComponentProps<"div"> & {
  /** As wide as a form at most and centred in the window, the children under each other with the `lg` gap (the sign-in page); left out, the whole width. */
  readonly narrow?: boolean;
  /** The room around it on every side: a `Gap` step, or `none`; `xl` unless given. */
  readonly padding?: Gap | "none";
};

/**
 * Content shown alone in the window, outside the `AppFrame` of the application: the sign-in page, the spinner while the application starts, the controls above them (`<div>`). `narrow` is the column of a
 * form, centred; `padding` the room around it.
 */
export function Standalone({ narrow, padding = "xl", className, ...props }: StandaloneProps): ReactNode {
  return (
    <div
      className={cn(
        narrow === true ? "mx-auto flex w-full max-w-xl flex-col gap-4" : "",
        paddingClasses[padding],
        className,
      )}
      {...props}
    />
  );
}

export type SectionProps = Omit<ComponentProps<"section">, "title"> & {
  /** The title of the section, a heading that also names the section. */
  readonly title: ReactNode;
  /** The level of its heading: 2 (the default, a section of a page, such as the open record) or 3 (a section inside one). */
  readonly level?: 2 | 3;
  /** The section's own actions, beside the title. */
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
  /** The gap between the parts of the body; `lg` unless given. */
  readonly gap?: Gap;
  /** A row under the body, across the whole section and set apart by a line, that stays at the bottom of the window while a long section scrolls above it: the actions on the whole record (confirm, delete, print). */
  readonly footer?: ReactNode;
};

/** A framed part of a page with its own title (`<section>`, named by its heading), such as the record that opens under a list. */
export function Section({
  title,
  level = 2,
  actions,
  children,
  gap = "lg",
  footer,
  className,
  ...props
}: SectionProps): ReactNode {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn("rounded-lg border border-border bg-card text-card-foreground shadow-sm", className)}
      {...props}
    >
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as={level === 2 ? "h2" : "h3"} id={headingId}>
          {title}
        </CardTitle>
        {actions}
      </CardHeader>
      <CardContent className={cn("flex flex-col", gapClasses.base[gap])}>{children}</CardContent>
      {shows(footer) ? (
        <div className="sticky bottom-0 flex flex-col gap-3 rounded-b-lg border-t border-border bg-card px-6 pb-4 pt-3">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

export type ActionRowProps = Omit<ComponentProps<"div">, "children"> & {
  /** The sentence that says what the action does; it also describes the control for assistive technology. */
  readonly help: ReactNode;
  /** The one control of the row (a button or a link), which gets `aria-describedby` pointing to the sentence. */
  readonly children: ReactNode;
};

/**
 * An action with a sentence that says what it does, so that two actions under each other are not mistaken for each other (deactivate, erase): the sentence and the control under each other on a
 * phone, side by side from the `sm` breakpoint up, the control at the end and never squeezed by a long sentence (`<div>`).
 */
export function ActionRow({ help, children, className, ...props }: ActionRowProps): ReactNode {
  const helpId = useId();
  return (
    <div
      className={cn("flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6", className)}
      {...props}
    >
      <p id={helpId} className="text-sm text-muted-foreground">
        {help}
      </p>
      <div className="shrink-0">
        {isValidElement(children)
          ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, {
              "aria-describedby": helpId,
            })
          : children}
      </div>
    </div>
  );
}

export type TreeItemProps = ComponentProps<"li"> & {
  /** How deep the entry is in the tree: 0 (the default) is the top level, each level is indented under the one above. */
  readonly level?: number;
};

/**
 * An entry of a tree shown as an indented list, such as who reports to whom (`<li>`, a child of a `Stack as="ul"`): `level` indents it under the entry it belongs to. Its text is the text of a page
 * (`base`). It is a plain list item, not an ARIA tree: it has no keyboard of its own.
 */
export function TreeItem({ level = 0, className, style, ...props }: TreeItemProps): ReactNode {
  // An indent is a level of the tree, not a step of the spacing scale: 1.5rem per level in the default kit, as for a Choice.
  const indent = level === 0 ? style : { ...style, paddingLeft: `${String(level * 1.5)}rem` };
  return <li className={cn("text-sm", className)} style={indent} {...props} />;
}
