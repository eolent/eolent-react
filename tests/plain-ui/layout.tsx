// The layout and text parts of the plain kit. A step of the contract (a gap, a breakpoint, a text size) becomes a custom property or a class of this kit, which styles.css maps to its own
// scale; nothing here knows the default kit's sizes.
import { cloneElement, isValidElement, useId } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { cn, responsive, shows, space } from "./base.ts";
import type {
  ActionRowProps,
  AsideProps,
  CodeProps,
  ColumnsProps,
  DetailListProps,
  DetailProps,
  FieldActionProps,
  Gap,
  HeadingProps,
  InlineProps,
  PageProps,
  PropsOf,
  Responsive,
  SectionProps,
  StandaloneProps,
  StackProps,
  TextProps,
  TextSize,
  TextTone,
  TextWeight,
  TreeItemProps,
} from "./types.ts";

const alignValues = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline",
} as const;

const justifyValues = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
} as const;

interface Flow {
  readonly gap?: Responsive<Gap> | undefined;
  readonly rowGap?: Gap | undefined;
  readonly align?: Responsive<keyof typeof alignValues> | undefined;
  readonly justify?: Responsive<keyof typeof justifyValues> | undefined;
}

function flowStyle({ gap, rowGap, align, justify }: Flow, defaultGap: Gap): CSSProperties {
  return {
    ...responsive("gap", gap, space, defaultGap),
    ...(rowGap === undefined ? {} : { "--row-gap": space(rowGap) }),
    ...responsive("align", align, (step) => alignValues[step]),
    ...responsive("justify", justify, (step) => justifyValues[step]),
  };
}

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
  style,
  ...props
}: StackProps): ReactNode {
  return (
    <Element
      className={cn(
        separated === true && "plain-separated",
        "plain-flow",
        wrap === true && "plain-wrap",
        Element !== "div" && "plain-list",
        className,
      )}
      style={{
        ...responsive("dir", direction, (step) => (step === "vertical" ? "column" : "row"), "vertical"),
        ...flowStyle({ gap, rowGap, align, justify }, "lg"),
        ...style,
      }}
      {...props}
    />
  );
}

export function Inline({
  gap,
  rowGap,
  align = "center",
  justify,
  wrap,
  className,
  style,
  ...props
}: InlineProps): ReactNode {
  return (
    <span
      className={cn("plain-flow", "plain-inline", wrap === true && "plain-wrap", className)}
      style={
        {
          "--dir-base": "row",
          ...flowStyle({ gap, rowGap, align, justify }, "sm"),
          ...style,
        } as CSSProperties
      }
      {...props}
    />
  );
}

export function Toolbar({ className, ...props }: PropsOf<"Toolbar">): ReactNode {
  return <div className={cn("plain-toolbar", className)} {...props} />;
}

export function Columns({
  columns,
  aside,
  gap,
  rowGap,
  align,
  className,
  style,
  ...props
}: ColumnsProps): ReactNode {
  return (
    <div
      className={cn("plain-columns", className)}
      data-aside={aside}
      style={{
        ...responsive("cols", columns, String, 1),
        ...flowStyle({ gap, rowGap, align }, "lg"),
        ...style,
      }}
      {...props}
    />
  );
}

interface Look {
  readonly size?: TextSize | undefined;
  readonly weight?: TextWeight | undefined;
  readonly tone?: TextTone | undefined;
  readonly mono?: boolean | undefined;
  readonly truncate?: boolean | undefined;
  readonly caps?: boolean | undefined;
  readonly italic?: boolean | undefined;
}

function look({ size, weight, tone, mono, truncate, caps, italic }: Look): string {
  return cn(
    size !== undefined && `plain-size-text-${size}`,
    weight !== undefined && `plain-weight-${weight}`,
    tone !== undefined && tone !== "default" && `plain-tone-${tone}`,
    mono === true && "plain-mono",
    truncate === true && "plain-truncate",
    caps === true && "plain-caps",
    italic === true && "plain-italic",
  );
}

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
      className={cn(look({ size, weight, tone, mono, truncate, caps, italic }), className)}
      {...props}
    />
  );
}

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
      className={cn("plain-heading", look({ size, weight, tone, mono, truncate, caps, italic }), className)}
      {...props}
    />
  );
}

export function Code({ size, boxed, className, ...props }: CodeProps): ReactNode {
  return <code className={cn(boxed === true && "plain-boxed", look({ size }), className)} {...props} />;
}

export function DetailList({
  columns,
  gap,
  rowGap,
  size,
  note,
  className,
  style,
  ...props
}: DetailListProps): ReactNode {
  const list = (
    <dl
      className={cn(
        "plain-columns",
        "plain-details",
        size !== undefined && `plain-size-text-${size}`,
        className,
      )}
      style={{ ...responsive("cols", columns, String, 1), ...flowStyle({ gap, rowGap }, "lg"), ...style }}
      {...props}
    />
  );
  // A <dl> holds only terms and definitions: a note follows it, in a wrapper.
  return shows(note) ? (
    <div className={cn("plain-details-with-note", size !== undefined && `plain-size-text-${size}`)}>
      {list}
      <div>{note}</div>
    </div>
  ) : (
    list
  );
}

export function Detail({
  label,
  children,
  look: detailLook = "field",
  wide,
  className,
  ...props
}: DetailProps): ReactNode {
  return (
    <div
      className={cn("plain-detail", `plain-detail-${detailLook}`, wide === true && "plain-wide", className)}
      {...props}
    >
      <dt className={cn("plain-muted", detailLook === "field" && "plain-small plain-caps")}>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Aside({ sticky, className, ...props }: AsideProps): ReactNode {
  return <aside className={cn("plain-aside", className)} data-sticky={sticky} {...props} />;
}

export function Panel({ className, ...props }: PropsOf<"Panel">): ReactNode {
  return <section className={cn("plain-panel", className)} {...props} />;
}

export function RowActions({ className, ...props }: PropsOf<"RowActions">): ReactNode {
  return <span className={cn("plain-row-actions", className)} {...props} />;
}

export function FieldAction({ inRowFrom, className, ...props }: FieldActionProps): ReactNode {
  return <div className={cn("plain-field-action", className)} data-in-row-from={inRowFrom} {...props} />;
}

export function Page({ title, actions, detail, gap, children, className, ...props }: PageProps): ReactNode {
  return (
    <div className={cn("plain-page", className)} {...props}>
      <div className="plain-box">
        <div className="plain-box-head">
          <h1 className="plain-title">{title}</h1>
          {actions}
        </div>
        <div className="plain-box-body" style={gap === undefined ? undefined : { gap: space(gap) }}>
          {children}
        </div>
      </div>
      {detail}
    </div>
  );
}

export function Section({
  title,
  level = 2,
  actions,
  gap,
  footer,
  children,
  className,
  ...props
}: SectionProps): ReactNode {
  const headingId = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={headingId} className={cn("plain-box", className)} {...props}>
      <div className="plain-box-head">
        <Heading id={headingId} className="plain-title">
          {title}
        </Heading>
        {actions}
      </div>
      <div className="plain-box-body" style={gap === undefined ? undefined : { gap: space(gap) }}>
        {children}
      </div>
      {shows(footer) ? <div className="plain-box-footer">{footer}</div> : null}
    </section>
  );
}

export function Standalone({
  narrow,
  padding = "xl",
  className,
  style,
  ...props
}: StandaloneProps): ReactNode {
  return (
    <div
      className={cn("plain-standalone", narrow === true && "plain-narrow", className)}
      style={{ padding: padding === "none" ? 0 : space(padding), ...style }}
      {...props}
    />
  );
}

export function ActionRow({ help, children, className, ...props }: ActionRowProps): ReactNode {
  const helpId = useId();
  return (
    <div className={cn("plain-action-row", className)} {...props}>
      <p id={helpId} className="plain-muted">
        {help}
      </p>
      <div>
        {isValidElement(children)
          ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, {
              "aria-describedby": helpId,
            })
          : children}
      </div>
    </div>
  );
}

export function TreeItem({ level = 0, style, ...props }: TreeItemProps): ReactNode {
  return (
    <li style={level === 0 ? style : { ...style, paddingInlineStart: `${String(level * 2)}em` }} {...props} />
  );
}
