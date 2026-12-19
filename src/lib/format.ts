import type { Export } from '../api/avgcost'

type Row = Export['rows'][number]

// Up to 4 decimals, without trailing zeros. Blank for a cost that is missing.
export const money = (value: number | null) =>
  value === null ? '' : String(Math.round((Number(value) || 0) * 10000) / 10000)

const amount = (value: number | null) => (value === null ? '' : Number(money(value)))

const COLUMNS: { title: string; value: (row: Row) => string | number }[] = [
  { title: 'Item', value: (row) => row.itemName },
  { title: 'Location', value: (row) => row.locationName },
  { title: 'Date', value: (row) => row.date },
  { title: 'On Hand', value: (row) => row.icmOnHand },
  { title: 'ICM Cost', value: (row) => amount(row.icmCost) },
  { title: 'Location Average Cost', value: (row) => amount(row.avgCost) },
  { title: 'Difference', value: (row) => amount(row.difference) },
]

// Text that a spreadsheet would read as a formula gets a leading apostrophe.
const cell = (value: string | number) => {
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

export const toCsv = (rows: Row[]) =>
  [
    COLUMNS.map((column) => cell(column.title)).join(','),
    ...rows.map((row) => COLUMNS.map((column) => cell(column.value(row))).join(',')),
  ].join('\r\n')

export const downloadCsv = (rows: Row[], fileName: string) => {
  // The BOM makes Excel read the file as UTF-8.
  const href = URL.createObjectURL(new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.click()
  URL.revokeObjectURL(href)
}
