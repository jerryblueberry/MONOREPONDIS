import { cn } from "../../../lib/cn";
import { type VariantProps, cva } from "class-variance-authority";
import * as React from "react";

export type TableVariant = "default" | "striped" | "bordered";

const TableVariantContext = React.createContext<TableVariant>("default");
/** True inside `TableHeader`, so header rows keep the thead's `bg-secondary` fill. */
const TableHeaderContext = React.createContext(false);

// The frame clips to the radius. Column titles sit above the scroller, so both
// scrollbars start at the first row. The titles follow the sideways scroll.
// The footer stays pinned under the scroller.
const wrapperVariants = cva(
  "flex w-full min-h-0 flex-col overflow-hidden rounded-sm border bg-bg-elevated",
  {
    variants: {
      variant: {
        default: "border-border-default",
        striped: "border-border-default",
        bordered: "border-border-strong",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface TableProps
  extends React.ComponentPropsWithRef<"table">,
    VariantProps<typeof wrapperVariants> {
  /** Classes for the bordered frame (height, flex). Row scrolling lives inside it. */
  containerClassName?: string;
  /** Pinned under the rows. Stays visible while the body scrolls. */
  footer?: React.ReactNode;
}

/**
 * Native table semantics · TableHead renders th scope="col" · keyboard navigation is the
 * browser's native table/cell tabbing, no custom handling needed for a static table ·
 * name the table via aria-label or TableCaption · interactive cell content (buttons,
 * links) carries its own glow-focus ring
 */
function isHeaderElement(child: React.ReactNode) {
  return React.isValidElement(child) && (child.type === TableHeader || child.type === "thead");
}

export function Table({
  ref,
  className,
  containerClassName,
  footer,
  variant = "default",
  children,
  ...props
}: TableProps) {
  const headerPane = React.useRef<HTMLDivElement>(null);
  const bodyPane = React.useRef<HTMLDivElement>(null);
  const headerTable = React.useRef<HTMLTableElement>(null);
  const bodyTable = React.useRef<HTMLTableElement>(null);
  const headerNodes: React.ReactNode[] = [];
  const bodyNodes: React.ReactNode[] = [];

  React.Children.forEach(children, (child) => {
    if (isHeaderElement(child)) headerNodes.push(child);
    else bodyNodes.push(child);
  });

  const tableClass = cn("border-separate border-spacing-0 text-left", className);

  React.useLayoutEffect(() => {
    const header = headerPane.current;
    const body = bodyPane.current;
    const headerEl = headerTable.current;
    const bodyEl = bodyTable.current;
    const frame = header?.parentElement;
    if (!header || !body || !headerEl || !bodyEl || !frame) return;

    let raf = 0;
    let measuring = false;

    const placeHeader = () => {
      headerEl.style.transform = `translate3d(${-body.scrollLeft}px, 0, 0)`;
    };

    const measure = () => {
      if (measuring) return;
      const heads = [...headerEl.querySelectorAll("thead th")] as HTMLElement[];
      if (!heads.length) return;
      measuring = true;
      const saved = body.scrollLeft;

      const rows = [...bodyEl.querySelectorAll("tbody tr")];
      const clear = (el: HTMLElement) => {
        el.style.width = "";
        el.style.minWidth = "";
      };

      heads.forEach(clear);
      headerEl.style.width = "max-content";
      bodyEl.style.width = "max-content";
      rows.forEach((row) => {
        [...row.children].forEach((cell) => clear(cell as HTMLElement));
      });

      const widths = heads.map((head, index) => {
        let width = Math.ceil(head.getBoundingClientRect().width);
        rows.forEach((row) => {
          const cells = [...row.children] as HTMLTableCellElement[];
          if (cells.length === 1 && cells[0].colSpan > 1) return;
          const cell = cells[index];
          if (!cell) return;
          width = Math.max(width, Math.ceil(cell.getBoundingClientRect().width));
        });
        return width;
      });

      // Prefer a readable middle column width: only the leading content
      // column grows or shrinks to fit. Do not proportionally crush Worker/etc.
      const avail = body.clientWidth;
      const content = widths.reduce((sum, width) => sum + width, 0);
      if (widths.length) {
        const delta = avail - content;
        if (delta !== 0) {
          widths[0] = Math.max(160, widths[0] + delta);
        }
      }

      const hiddenHeads = [...bodyEl.querySelectorAll("thead th")] as HTMLElement[];
      heads.forEach((head, index) => {
        head.style.width = `${widths[index]}px`;
        head.style.minWidth = `${widths[index]}px`;
      });
      hiddenHeads.forEach((head, index) => {
        if (widths[index] == null) return;
        head.style.width = `${widths[index]}px`;
        head.style.minWidth = `${widths[index]}px`;
      });
      rows.forEach((row) => {
        const cells = [...row.children] as HTMLTableCellElement[];
        if (cells.length === 1 && cells[0].colSpan > 1) return;
        cells.forEach((cell, index) => {
          if (widths[index] == null) return;
          cell.style.width = `${widths[index]}px`;
          cell.style.minWidth = `${widths[index]}px`;
        });
      });

      const total = widths.reduce((sum, width) => sum + width, 0);
      headerEl.style.width = `${total}px`;
      bodyEl.style.width = `${total}px`;
      header.style.paddingRight = `${body.offsetWidth - body.clientWidth}px`;
      body.scrollLeft = saved;
      placeHeader();
      measuring = false;
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };

    const onWheel = (event: WheelEvent) => {
      if (body.scrollWidth <= body.clientWidth && body.scrollHeight <= body.clientHeight) return;
      body.scrollLeft += event.deltaX;
      body.scrollTop += event.deltaY;
      event.preventDefault();
    };

    schedule();
    body.addEventListener("scroll", placeHeader, { passive: true });
    header.addEventListener("wheel", onWheel, { passive: false });
    const observer = new ResizeObserver(schedule);
    observer.observe(frame);
    return () => {
      cancelAnimationFrame(raf);
      body.removeEventListener("scroll", placeHeader);
      header.removeEventListener("wheel", onWheel);
      observer.disconnect();
    };
  }, [children]);

  const setBodyTable = (node: HTMLTableElement | null) => {
    bodyTable.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <TableVariantContext.Provider value={variant ?? "default"}>
      <div className={cn(wrapperVariants({ variant }), containerClassName)}>
        <div ref={headerPane} className="shrink-0 overflow-hidden bg-bg-secondary">
          <table aria-hidden="true" ref={headerTable} className={cn(tableClass, "will-change-transform")}>
            {headerNodes}
          </table>
        </div>
        <div ref={bodyPane} className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <table ref={setBodyTable} className={tableClass} {...props}>
            {headerNodes.map((node, index) =>
              React.isValidElement(node)
                ? React.cloneElement(node as React.ReactElement<{ className?: string }>, {
                    key: `column-names-${index}`,
                    className: "sr-only",
                  })
                : node,
            )}
            {bodyNodes}
          </table>
        </div>
        {footer ? (
          <div className="shrink-0 border-t border-border-default bg-bg-elevated">
            {footer}
          </div>
        ) : null}
      </div>
    </TableVariantContext.Provider>
  );
}

Table.displayName = "Table";

export function TableHeader({
  className,
  ...props
}: React.ComponentPropsWithRef<"thead">) {
  return (
    <TableHeaderContext.Provider value={true}>
      <thead
        className={cn("bg-bg-secondary", className)}
        {...props}
      />
    </TableHeaderContext.Provider>
  );
}

TableHeader.displayName = "TableHeader";

export function TableBody({
  className,
  ...props
}: React.ComponentPropsWithRef<"tbody">) {
  return (
    <tbody
      className={cn("[&>tr:last-child]:border-b-0", className)}
      {...props}
    />
  );
}

TableBody.displayName = "TableBody";

export interface TableRowProps extends React.ComponentPropsWithRef<"tr"> {}

export function TableRow({ ref, className, ...props }: TableRowProps) {
  const variant = React.useContext(TableVariantContext);
  const inHeader = React.useContext(TableHeaderContext);

  return (
    <tr
      ref={ref}
      className={cn(
        "border-b",
        variant === "bordered"
          ? "border-border-strong"
          : "border-border-default",
        !inHeader && "bg-bg-primary",
        // Figma's striped variant fills the 1st, 3rd, … body rows.
        !inHeader && variant === "striped" && "odd:bg-bg-secondary",
        className,
      )}
      {...props}
    />
  );
}

TableRow.displayName = "TableRow";

/** Bordered variant draws a vertical divider after every column except the last. */
const columnDivider = "border-r border-border-strong last:border-r-0";

export function TableHead({
  className,
  ...props
}: React.ComponentPropsWithRef<"th">) {
  const variant = React.useContext(TableVariantContext);

  return (
    <th
      scope="col"
      className={cn(
        "h-11 bg-bg-secondary px-5 text-ui-sm font-medium whitespace-nowrap text-fg-tertiary shadow-[inset_0_-1px_0_var(--border-default)]",
        variant === "bordered" && columnDivider,
        className,
      )}
      {...props}
    />
  );
}

TableHead.displayName = "TableHead";

export function TableCell({
  className,
  ...props
}: React.ComponentPropsWithRef<"td">) {
  const variant = React.useContext(TableVariantContext);

  return (
    <td
      className={cn(
        "h-16 px-5 text-body-md text-fg-primary",
        variant === "bordered" && columnDivider,
        className,
      )}
      {...props}
    />
  );
}

TableCell.displayName = "TableCell";

export function TableCaption({
  className,
  ...props
}: React.ComponentPropsWithRef<"caption">) {
  return (
    <caption
      className={cn("mt-3 text-body-sm text-fg-secondary", className)}
      {...props}
    />
  );
}

TableCaption.displayName = "TableCaption";
