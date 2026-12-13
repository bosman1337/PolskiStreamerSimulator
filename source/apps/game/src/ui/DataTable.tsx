import type { ReactNode } from 'react';
import { cx } from './cx';

export type Column<Row> = {
  key: string;
  header: string;
  /** What the cell shows. */
  cell: (row: Row) => ReactNode;
  /** The cell names its row (the position or the nick), for screen readers. */
  rowHeader?: boolean;
  align?: 'start' | 'end';
};

export type DataTableProps<Row> = {
  /** The name of the table; it is read out and may be hidden from the eye. */
  caption: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** The row of the player, marked in words as well as by its frame. */
  isOwn?: (row: Row) => boolean;
  /** Written instead of the table when there are no rows. */
  emptyText: string;
};

/** A real table: a caption, column headers and one row per entry. */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  isOwn,
  emptyText,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return <p className="pss-empty">{emptyText}</p>;
  }

  return (
    <table className="pss-table">
      <caption className="pss-sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              className={cx(column.align === 'end' && 'pss-table--end')}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const own = isOwn?.(row) ?? false;
          return (
            <tr
              key={rowKey(row)}
              className={cx(own && 'pss-table-own')}
              aria-current={own ? 'true' : undefined}
            >
              {columns.map((column, index) => {
                const Cell = column.rowHeader ? 'th' : 'td';
                return (
                  <Cell
                    key={column.key}
                    scope={column.rowHeader ? 'row' : undefined}
                    className={cx(column.align === 'end' && 'pss-table--end')}
                  >
                    {own && index === 0 && (
                      <span className="pss-sr-only">Twój wynik: </span>
                    )}
                    {column.cell(row)}
                  </Cell>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
