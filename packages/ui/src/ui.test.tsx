// @vitest-environment jsdom
// The default kit's own tests: what is specific to its Tailwind classes. The behaviour every implementation must have is in the contract tests (contract.test.tsx).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  ActionRow,
  Aside,
  Badge,
  Button,
  Choice,
  Code,
  Columns,
  CornerActions,
  Detail,
  DetailList,
  Dialog,
  DialogFooter,
  FieldAction,
  Fieldset,
  Heading,
  Icon,
  Inline,
  Input,
  Link,
  Page,
  Panel,
  RowActions,
  Section,
  Select,
  Stack,
  Standalone,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Text,
  Textarea,
  Toolbar,
  TreeItem,
  cn,
} from "./index.ts";
import type { Gap, Responsive } from "./index.ts";

afterEach(cleanup);

describe("cn", () => {
  it("joins names and lets a later Tailwind class win", () => {
    expect(cn("p-2", false, "text-sm", "p-4")).toBe("text-sm p-4");
  });
});

describe("the default kit's classes", () => {
  it("a button takes variants, and a className overrides the default of the same property", () => {
    render(
      <Button variant="destructive" className="px-8">
        Delete
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.className).toContain("bg-destructive");
    expect(button.className).toContain("px-8");
    expect(button.className).not.toContain("px-4");
  });

  it("outline and ghost buttons set their own text colour, so they stay readable outside a themed wrapper", () => {
    render(
      <>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Outline" }).className).toContain("text-foreground");
    expect(screen.getByRole("button", { name: "Ghost" }).className).toContain("text-foreground");
  });

  it("a success badge uses the success token", () => {
    render(<Badge variant="success">ok</Badge>);
    expect(screen.getByText("ok").className).toContain("bg-success");
  });
});

describe("Dialog", () => {
  it("does not report a close event that arrives when the dialog is open again (a close the caller caused, delivered late)", () => {
    const closed: string[] = [];
    render(
      <Dialog open={false} onClose={() => closed.push("closed")} title="Reopened">
        x
      </Dialog>,
    );
    // The dialog is shown again (the attribute is what showModal sets) when the close event of an earlier close comes.
    const dialog = screen.getByRole<HTMLDialogElement>("dialog", { hidden: true });
    dialog.setAttribute("open", "");
    dialog.dispatchEvent(new Event("close"));
    expect(closed).toEqual([]);
  });
});

// The default kit maps each step of the contract to the Tailwind class the screens wrote before DS1b (docs/plans/design-system-scales.md), so a converted screen renders the same.
describe("the default kit's scales", () => {
  function classesOf(testId: string): string[] {
    return screen.getByTestId(testId).className.split(/\s+/);
  }

  it("maps the gap steps to Tailwind's 1, 2, 3, 4 and 6", () => {
    render(
      <>
        {(["xs", "sm", "md", "lg", "xl"] as const).map((gap) => (
          <Stack key={gap} data-testid={gap} gap={gap} />
        ))}
      </>,
    );
    expect(classesOf("xs")).toContain("gap-1");
    expect(classesOf("sm")).toContain("gap-2");
    expect(classesOf("md")).toContain("gap-3");
    expect(classesOf("lg")).toContain("gap-4");
    expect(classesOf("xl")).toContain("gap-6");
  });

  it("writes a layout that changes with the width with the breakpoint prefixes", () => {
    render(
      <>
        <Stack
          data-testid="row"
          gap={{ base: "sm", sm: "xl" }}
          direction={{ base: "vertical", sm: "horizontal" }}
          align={{ sm: "center" }}
          justify={{ sm: "between" }}
        />
        <Columns data-testid="columns" columns={{ base: 2, md: 3 }} gap="xl" rowGap="xs" />
        <Columns data-testid="aside" aside="lg" gap="xl" />
        <Inline data-testid="inline" />
        <Toolbar data-testid="toolbar" />
      </>,
    );
    expect(classesOf("row")).toEqual(
      expect.arrayContaining([
        "flex",
        "flex-col",
        "sm:flex-row",
        "gap-2",
        "sm:gap-6",
        "sm:items-center",
        "sm:justify-between",
      ]),
    );
    expect(classesOf("columns")).toEqual(
      expect.arrayContaining(["grid", "grid-cols-2", "md:grid-cols-3", "gap-x-6", "gap-y-1"]),
    );
    expect(classesOf("columns")).not.toContain("gap-6");
    expect(classesOf("aside")).toEqual(
      expect.arrayContaining(["grid", "grid-cols-1", "lg:grid-cols-[minmax(0,1fr)_17rem]", "gap-6"]),
    );
    expect(classesOf("inline")).toEqual(expect.arrayContaining(["inline-flex", "items-center", "gap-2"]));
    expect(classesOf("toolbar")).toEqual(expect.arrayContaining(["flex", "flex-wrap", "items-end", "gap-3"]));
  });

  it("keeps a row gap of its own at every width when the gap changes with the width", () => {
    render(
      <Stack data-testid="rows" wrap direction="horizontal" gap={{ base: "sm", md: "xl" }} rowGap="xs" />,
    );
    expect(classesOf("rows")).toEqual(expect.arrayContaining(["gap-x-2", "md:gap-x-6", "gap-y-1"]));
    expect(classesOf("rows")).not.toContain("md:gap-6");
  });

  it("maps the text sizes to Tailwind's xs, sm, base and lg, and leaves the size out when none is given", () => {
    render(
      <>
        <Text data-testid="sm" size="sm" tone="muted" />
        <Text data-testid="base" size="base" weight="medium" />
        <Text data-testid="lg" size="lg" tone="destructive" />
        <Text data-testid="xl" size="xl" weight="semibold" />
        <Text data-testid="plain" />
        <Heading data-testid="heading" level={3} />
      </>,
    );
    expect(classesOf("sm")).toEqual(expect.arrayContaining(["text-xs", "text-muted-foreground"]));
    expect(classesOf("base")).toEqual(expect.arrayContaining(["text-sm", "font-medium"]));
    expect(classesOf("lg")).toEqual(expect.arrayContaining(["text-base", "text-destructive"]));
    expect(classesOf("xl")).toEqual(expect.arrayContaining(["text-lg", "font-semibold"]));
    expect(screen.getByTestId("plain").className).toBe("");
    expect(classesOf("heading")).toEqual(expect.arrayContaining(["text-sm", "font-medium"]));
  });

  it("draws a boxed code as the chip the tenants screen wrote, and plain code with no class of its own", () => {
    render(
      <>
        <Code data-testid="boxed" size="base" boxed />
        <Code data-testid="plain" />
      </>,
    );
    expect(classesOf("boxed")).toEqual(
      expect.arrayContaining(["rounded", "bg-muted", "px-2", "py-1", "text-sm"]),
    );
    expect(screen.getByTestId("plain").className).toBe("");
  });

  it("draws Standalone, CornerActions, a separated Stack and a mono Textarea with the classes the samples, the template and the generated screens wrote", () => {
    render(
      <>
        <Standalone data-testid="sign-in" narrow />
        <Standalone data-testid="loading" />
        <Standalone data-testid="preferences" padding="md" />
        <Standalone data-testid="notice" narrow padding="none" />
        <CornerActions data-testid="corner" />
        <Stack data-testid="remove" separated gap="md" />
        <Textarea data-testid="token" mono />
      </>,
    );
    // The sign-in page was `mx-auto flex max-w-xl flex-col gap-4 p-8`: rounding row S3 makes p-8 the xl step, p-6; w-full keeps the width inside a flex column, where auto margins would shrink it.
    expect(classesOf("sign-in")).toEqual(
      expect.arrayContaining(["mx-auto", "flex", "w-full", "max-w-xl", "flex-col", "gap-4", "p-6"]),
    );
    expect(classesOf("loading")).toEqual(["p-6"]);
    expect(classesOf("preferences")).toEqual(["p-3"]);
    expect(classesOf("notice")).not.toEqual(expect.arrayContaining(["p-6"]));
    expect(classesOf("corner")).toEqual(
      expect.arrayContaining(["fixed", "bottom-3", "right-3", "flex", "gap-2"]),
    );
    expect(classesOf("remove")).toEqual(expect.arrayContaining(["border-t", "pt-4", "gap-3", "flex-col"]));
    // The token box of the samples: min-h-24 (no fixed height, so `rows` takes effect) p-2 font-mono text-xs over the kit's box (its px-3 py-2 and text-sm give way).
    expect(classesOf("token")).toEqual(expect.arrayContaining(["min-h-24", "p-2", "font-mono", "text-xs"]));
    expect(classesOf("token")).not.toEqual(expect.arrayContaining(["px-3"]));
    expect(classesOf("token")).not.toEqual(expect.arrayContaining(["text-sm"]));
  });

  it("maps maxWidth of Input and Select to the max-width classes the filters wrote", () => {
    render(
      <>
        <Input data-testid="w-xs" maxWidth="xs" />
        <Input data-testid="w-sm" maxWidth="sm" />
        <Select data-testid="w-md" maxWidth="md" />
        <Select data-testid="w-lg" maxWidth="lg" />
      </>,
    );
    expect(classesOf("w-xs")).toContain("max-w-40");
    expect(classesOf("w-sm")).toContain("max-w-48");
    expect(classesOf("w-md")).toContain("max-w-56");
    expect(classesOf("w-lg")).toContain("max-w-xs");
  });

  it("draws a detail list as the grid the audit record wrote, a detail as its label over its value, and caps as uppercase spaced text", () => {
    render(
      <>
        <DetailList data-testid="details" columns={{ sm: 2 }} gap="md">
          <Detail data-testid="detail" label="Trace id">
            id
          </Detail>
          <Detail data-testid="wide" label="Note" wide>
            note
          </Detail>
        </DetailList>
        <Text data-testid="caps" as="span" size="sm" tone="muted" caps />
      </>,
    );
    expect(classesOf("details")).toEqual(expect.arrayContaining(["grid", "sm:grid-cols-2", "gap-3"]));
    expect(classesOf("detail")).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-1"]));
    expect(classesOf("detail")).not.toContain("col-span-full");
    expect(classesOf("wide")).toContain("col-span-full");
    expect([...screen.getByTestId("detail").children].map((child) => child.tagName)).toEqual(["DT", "DD"]);
    expect(screen.getByText("Trace id").className.split(/\s+/)).toEqual(
      expect.arrayContaining(["text-xs", "uppercase", "tracking-wide", "text-muted-foreground"]),
    );
    expect(screen.getByText("id").className.split(/\s+/)).toEqual(
      expect.arrayContaining(["break-all", "text-sm"]),
    );
    expect(classesOf("caps")).toEqual(
      expect.arrayContaining(["text-xs", "uppercase", "tracking-wide", "text-muted-foreground"]),
    );
  });

  it("draws the invoice's parts as the classes the invoicing screens wrote", () => {
    render(
      <>
        <DetailList
          data-testid="header"
          columns={{ base: 2, md: 3 }}
          gap="xl"
          rowGap="xs"
          size="base"
          note="flag"
        >
          <Detail data-testid="plain" look="plain" label="Issue date">
            2 Mar 2026
          </Detail>
        </DetailList>
        <DetailList data-testid="totals" gap="xs" size="base">
          <Detail data-testid="row" look="row" label="Lines">
            100.00
          </Detail>
          <Detail data-testid="total" look="total" label="Total">
            121.00
          </Detail>
        </DetailList>
        <Columns data-testid="line" columns={{ md: 2, lg: 3 }} gap="md" align="start" />
        <Aside data-testid="aside" sticky="lg" />
        <Panel data-testid="panel" />
        <FieldAction data-testid="action" inRowFrom="lg" />
        <RowActions data-testid="row-actions" />
        <Text data-testid="italic" as="span" italic tone="muted" />
        <Link data-testid="link" href="/print" inline />
      </>,
    );
    expect(classesOf("header")).toEqual(
      expect.arrayContaining(["grid", "grid-cols-2", "md:grid-cols-3", "gap-x-6", "gap-y-1", "text-sm"]),
    );
    // The note follows the <dl> one row gap below it (gap-y-1 -> mt-1), in a wrapper with the list's text size.
    expect(screen.getByText("flag").className).toBe("mt-1");
    expect(screen.getByText("flag").parentElement?.className).toBe("text-sm");
    expect(screen.getByTestId("plain").hasAttribute("class")).toBe(false);
    expect(screen.getByText("Issue date").className).toBe("text-muted-foreground");
    expect(screen.getByText("2 Mar 2026").hasAttribute("class")).toBe(false);
    expect(classesOf("totals")).toEqual(expect.arrayContaining(["grid", "gap-1", "text-sm"]));
    expect(classesOf("row")).toEqual(expect.arrayContaining(["flex", "justify-between", "gap-3"]));
    expect(screen.getByText("Lines").className).toBe("text-muted-foreground");
    expect(classesOf("total")).toEqual(
      expect.arrayContaining(["mt-1", "border-t", "pt-2", "text-base", "font-semibold", "justify-between"]),
    );
    expect(screen.getByText("Total").hasAttribute("class")).toBe(false);
    expect(classesOf("line")).toEqual(
      expect.arrayContaining(["grid", "md:grid-cols-2", "lg:grid-cols-3", "gap-3", "items-start"]),
    );
    expect(classesOf("aside")).toEqual(expect.arrayContaining(["lg:sticky", "lg:top-4", "lg:self-start"]));
    expect(classesOf("panel")).toEqual(
      expect.arrayContaining(["flex", "flex-col", "gap-2", "rounded-md", "border", "bg-muted/30", "p-4"]),
    );
    expect(classesOf("action")).toEqual(expect.arrayContaining(["flex", "justify-end", "lg:pt-6"]));
    // A margin after each button but the last, as the lines' Edit button had: the buttons stay inline, so they wrap in a narrow cell.
    expect(classesOf("row-actions")).toEqual(["[&>*:not(:last-child)]:mr-2"]);
    expect(classesOf("italic")).toEqual(expect.arrayContaining(["italic", "text-muted-foreground"]));
    expect(classesOf("link")).toEqual(["underline"]);
  });

  it("draws a cell at the top, numeric or on one line as the classes the invoice's lines wrote", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell data-testid="top" valign="top" />
            <TableCell data-testid="numeric" numeric valign="top" />
            <TableCell data-testid="nowrap" nowrap valign="top" />
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(classesOf("top")).toEqual(["p-3", "align-top"]);
    expect(classesOf("numeric")).toEqual(["p-3", "text-right", "tabular-nums", "align-top"]);
    expect(classesOf("nowrap")).toEqual(["p-3", "whitespace-nowrap", "align-top"]);
  });

  it("draws a page's and a section's body gap from the scale and a section's footer as the sticky bar the invoice wrote", () => {
    render(
      <>
        <Page title="Settings" gap="xl">
          <span data-testid="page-body">body</span>
        </Page>
        <Section title="Invoice" footer={<span data-testid="footer">actions</span>}>
          <span data-testid="section-body">body</span>
        </Section>
      </>,
    );
    expect(screen.getByTestId("page-body").parentElement?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["flex", "flex-col", "gap-6"]),
    );
    expect(screen.getByTestId("section-body").parentElement?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["flex", "flex-col", "gap-4"]),
    );
    expect(screen.getByTestId("footer").parentElement?.className.split(/\s+/)).toEqual(
      expect.arrayContaining([
        "sticky",
        "bottom-0",
        "flex-col",
        "gap-3",
        "rounded-b-lg",
        "border-t",
        "bg-card",
      ]),
    );
  });

  it("draws a page as the main card the screens wrote, with the title as CardTitle h1", () => {
    render(<Page title="Tenants">body</Page>);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("text-lg");
    expect(screen.getByText("body").className).toContain("gap-4");
  });

  it("keeps a stack vertical below the first breakpoint of a direction given without base", () => {
    render(<Stack data-testid="late-row" direction={{ md: "horizontal" }} />);
    expect(classesOf("late-row")).toEqual(expect.arrayContaining(["flex-col", "md:flex-row"]));
  });

  it("keeps the default of a responsive value whose base is given as undefined", () => {
    // An application compiled without exactOptionalPropertyTypes may pass an optional prop on as `base`; it must not remove the default.
    const loose = <T,>(value: Record<string, T | undefined>) => value as Responsive<T>;
    render(
      <>
        <Stack
          data-testid="undefined-base"
          direction={loose<"vertical" | "horizontal">({ base: undefined, md: "horizontal" })}
          gap={loose<Gap>({ base: undefined, sm: "xl" })}
        />
        <Inline data-testid="undefined-inline" gap={loose<Gap>({ base: undefined, md: "xs" })} />
      </>,
    );
    expect(classesOf("undefined-base")).toEqual(
      expect.arrayContaining(["flex-col", "md:flex-row", "gap-4", "sm:gap-6"]),
    );
    expect(classesOf("undefined-inline")).toEqual(expect.arrayContaining(["gap-2", "md:gap-1"]));
  });

  it("draws a choice as the label row the screens wrote: the label is the row without a detail, a row holds label and detail with one", () => {
    const { container } = render(
      <Fieldset legend="Parties">
        <Choice label="Parties.Read" level={2} readOnly />
        <Choice label="Parties.Write" detail={null} readOnly />
      </Fieldset>,
    );
    const fieldset = container.querySelector("fieldset");
    expect(fieldset?.className).toBe("flex flex-col gap-1 rounded-md border border-border p-3");
    expect(container.querySelector("legend")?.className).toBe(
      "px-1 text-xs uppercase tracking-wide text-muted-foreground",
    );
    const [plain, withDetail] = [...(fieldset?.children ?? [])].filter((child) => child.tagName !== "LEGEND");
    expect(plain?.tagName).toBe("LABEL");
    expect(plain?.className).toBe("flex items-center gap-2");
    expect((plain as HTMLElement).style.marginLeft).toBe("3rem");
    expect(plain?.querySelector("input")?.className).toBe("");
    expect(withDetail?.tagName).toBe("DIV");
    expect(withDetail?.className).toBe("flex items-center gap-2");
    expect(withDetail?.firstElementChild?.tagName).toBe("LABEL");
    expect(withDetail?.firstElementChild?.className).toBe("flex items-center gap-2");
  });

  it("draws an action row, a tree item and a cell of actions with the classes the parties screens wrote", () => {
    const { container } = render(
      <>
        <ActionRow help="Erases the record.">
          <Button>Erase</Button>
        </ActionRow>
        <ul>
          <TreeItem data-testid="top">Ada</TreeItem>
          <TreeItem data-testid="deep" level={2}>
            Ben
          </TreeItem>
        </ul>
        <table>
          <tbody>
            <tr>
              <TableCell data-testid="cell" actions />
            </tr>
          </tbody>
        </table>
      </>,
    );
    const row = container.firstElementChild;
    expect(row?.className).toBe(
      "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6",
    );
    expect(row?.firstElementChild?.className).toBe("text-sm text-muted-foreground");
    expect(row?.lastElementChild?.className).toBe("shrink-0");
    expect(screen.getByTestId("top").className).toBe("text-sm");
    expect(screen.getByTestId("top").style.paddingLeft).toBe("");
    expect(screen.getByTestId("deep").style.paddingLeft).toBe("3rem");
    expect(screen.getByTestId("cell").className).toBe("p-3 align-middle flex gap-2");
  });

  it("draws an icon at 1rem, in the current colour", () => {
    const { container } = render(<Icon name="search" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("class")).toContain("size-4");
    expect(svg?.getAttribute("stroke")).toBe("currentColor");
  });

  it("keeps the dialog footer clear of the form above it, so the help text of the last field is not covered", () => {
    render(
      <DialogFooter data-testid="footer">
        <Button>Create</Button>
      </DialogFooter>,
    );
    const classes = screen.getByTestId("footer").className.split(/\s+/);
    // The footer reaches the dialog's edges (negative margins) and is sticky; the top margin is the space that keeps it off the content above it.
    expect(classes).toEqual(expect.arrayContaining(["sticky", "-mb-6", "mt-6"]));
  });
});
