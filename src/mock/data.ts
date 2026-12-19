import { sortRows } from '../lib/sort'
import type { Export, ListQuery, PageQuery, Option, PairRow, Pairs, TaskStatus } from '../api/avgcost'

// Stands in for the Suitelet under `npm run dev`: after a mock Recalculate
// finishes, no cost differs.
let rebuilt = false
let polls = 0

// Every 17th pair has no average cost row, and every third one already agrees.
const row = (n: number): PairRow => {
  const icmCost = 100 + n * 7.5
  const gap = rebuilt || n % 3 === 0 ? 0 : (n % 2 ? 1 : -1) * (0.02 + n * 0.13)
  const avgCost = n % 17 === 0 ? null : icmCost - gap
  return {
    item: String(8000 + n),
    location: n % 3 ? '1' : '2',
    itemName: `test sku - ${String(n).padStart(3, '0')}`,
    locationName: n % 3 ? 'Warehouse A' : 'Warehouse B',
    date: '2026-12-14',
    icmCost,
    icmOnHand: n * 5,
    avgCost,
    difference: avgCost === null ? null : gap,
    url: '#',
  }
}

const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 400))

const chosen = (ids: string, id: string) => !ids || ids.split(',').includes(id)

const all = () => Array.from({ length: 137 }, (_, i) => row(i + 1))

const select = ({ items, locations }: ListQuery) =>
  all().filter((r) => chosen(items, r.item) && chosen(locations, r.location))

export const mockPairs = (query: PageQuery): Promise<Pairs> => {
  // The Suitelet sorts the ICM columns itself, so the mock does too.
  const rows = sortRows(select(query), query.sortBy ? { key: query.sortBy, order: query.sortDir } : undefined)
  const { page, pageSize } = query
  return later({
    date: '2026-12-14',
    mappedLocations: 2,
    total: rows.length,
    page,
    pageSize,
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
  })
}

// The filter lists: 2,300 items (three chunks of the Suitelet's 1,000, the first 137 are the table's) and two locations.
const MOCK_ITEMS = 2300
const MOCK_LOCATIONS: Option[] = [{ id: '1', name: 'Warehouse A' }, { id: '2', name: 'Warehouse B' }]
let failedOnce = false

export const mockItems = (start: number, end: number): Promise<Option[]> => {
  // The second chunk fails once, so `npm run dev` shows the retry resuming from it.
  if (start === 1000 && !failedOnce) {
    failedOnce = true
    return new Promise((_, reject) => setTimeout(() => reject(new Error('mock failure')), 400))
  }
  const rows = Array.from({ length: Math.max(0, Math.min(end, MOCK_ITEMS) - start) }, (_, i) => {
    const n = start + i + 1
    return { id: String(8000 + n), name: `test sku - ${String(n).padStart(3, '0')}` }
  })
  return later(rows)
}

export const mockLocations = (start: number, end: number): Promise<Option[]> => later(MOCK_LOCATIONS.slice(start, end))

export const mockExport = (query: ListQuery): Promise<Export> => {
  const rows = select(query)
  return later({ matched: rows.length, rows })
}

export const mockStartRecalculate = () => {
  polls = 0
  return later({ taskId: 'MOCKTASK_1' })
}

export const mockTaskStatus = (_taskId: string): Promise<TaskStatus> => {
  polls += 1
  if (polls < 3) return later({ status: 'PROCESSING', stage: 'REDUCE', percent: polls * 40 })
  rebuilt = true
  return later({ status: 'COMPLETE', stage: 'SUMMARIZE', percent: 100 })
}
