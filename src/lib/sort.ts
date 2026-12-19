import type { PairRow } from '../api/avgcost'

export interface SortItem {
  key: string
  order?: boolean | 'asc' | 'desc'
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// The rows by one column. Text is compared by name with numbers read as numbers ("sku - 9" before "sku - 10"); a cost
// that is missing (no average cost row) comes last whichever way the column is sorted. Equal rows keep their order.
export const sortRows = <T extends Partial<PairRow>>(rows: T[], sort: SortItem | undefined): T[] => {
  if (!sort) return rows
  const key = sort.key as keyof PairRow
  const direction = sort.order === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const left = a[key] as string | number | null | undefined
    const right = b[key] as string | number | null | undefined
    const leftBlank = left === null || left === undefined
    const rightBlank = right === null || right === undefined
    if (leftBlank || rightBlank) return Number(leftBlank) - Number(rightBlank)
    const result = typeof left === 'number' && typeof right === 'number' ? left - right : collator.compare(String(left), String(right))
    return result * direction
  })
}
