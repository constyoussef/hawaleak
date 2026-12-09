import * as React from "react"
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import { cn } from "@hawaleak/utils"

/** Scrolls horizontally on narrow screens instead of squashing columns. */
const Table = React.forwardRef<HTMLTableElement, React.TableHTMLAttributes<HTMLTableElement>>(({ className, ...props }, ref) => (
  <div className="w-full overflow-x-auto rounded-md border border-separator bg-surface">
    <table ref={ref} className={cn("w-full caption-bottom text-[15px]", className)} {...props} />
  </div>
))
Table.displayName = "Table"

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("bg-surface-2/60 [&_tr]:border-b [&_tr]:border-separator", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
))
TableBody.displayName = "TableBody"

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(({ className, ...props }, ref) => (
  <tr ref={ref} className={cn("border-b border-separator transition-colors hover:bg-surface-2/50 data-[state=selected]:bg-brand-soft", className)} {...props} />
))
TableRow.displayName = "TableRow"

export type SortDirection = "asc" | "desc" | false

export interface TableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  /** Makes the header a sort button. `sort` is this column's current state. */
  sort?: SortDirection
  onSort?: () => void
}

const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(({ className, sort, onSort, children, ...props }, ref) => {
  const sortable = onSort !== undefined
  const Icon = sort === "asc" ? ArrowUp : sort === "desc" ? ArrowDown : ChevronsUpDown
  return (
    <th
      ref={ref}
      scope="col"
      aria-sort={sortable ? (sort === "asc" ? "ascending" : sort === "desc" ? "descending" : "none") : undefined}
      className={cn("h-11 whitespace-nowrap px-4 text-start align-middle text-[13px] font-semibold text-ink-2", className)}
      {...props}
    >
      {sortable ? (
        <button type="button" onClick={onSort} className="-mx-1.5 inline-flex items-center gap-1.5 rounded-xs px-1.5 py-1 hover:bg-surface-3 hover:text-ink">
          {children}
          <Icon className={cn("size-3.5", sort ? "text-ink" : "text-ink-3")} aria-hidden />
        </button>
      ) : (
        children
      )}
    </th>
  )
})
TableHead.displayName = "TableHead"

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(({ className, ...props }, ref) => (
  <td ref={ref} className={cn("px-4 py-3 align-middle text-ink", className)} {...props} />
))
TableCell.displayName = "TableCell"

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn("py-3 text-sm text-ink-2", className)} {...props} />
))
TableCaption.displayName = "TableCaption"

export { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow }
