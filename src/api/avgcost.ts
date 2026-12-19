import { mockExport, mockItems, mockLocations, mockPairs, mockStartRecalculate, mockTaskStatus } from '../mock/data'

export interface PairRow {
  item: string
  location: string
  itemName: string
  locationName: string
  date: string
  icmCost: number
  icmOnHand: number
  // null when the average cost search has no row for the pair.
  avgCost: number | null
  // ICM cost minus the location average cost.
  difference: number | null
  url: string
}

export interface Pairs {
  date: string
  mappedLocations: number
  // ICM rows the filters show, on every page.
  total: number
  page: number
  pageSize: number
  // The rows of this page only.
  rows: PairRow[]
}

export interface Option {
  id: string
  name: string
}

export interface ListQuery {
  // Comma separated ids; empty for all.
  items: string
  locations: string
}

export interface PageQuery extends ListQuery {
  page: number
  pageSize: number
  // A column of the ICM search to sort by on the server (see SERVER_SORT_KEYS), and its direction.
  sortBy?: string
  sortDir?: 'asc' | 'desc'
}

// The columns the Suitelet can sort (they come from the ICM search). Average Cost and Difference are sorted here.
export const SERVER_SORT_KEYS = ['itemName', 'locationName', 'date', 'icmOnHand', 'icmCost']

export interface Export {
  matched: number
  rows: Omit<PairRow, 'url'>[]
}

export interface TaskStatus {
  status: 'PENDING' | 'PROCESSING' | 'COMPLETE' | 'FAILED'
  stage: string
  percent: number | null
}

export const REQUEST_ERROR = 'Request to the Suitelet failed. Reload the page (your session may have ended).'

// The page is served by the Suitelet itself, so its own URL (which already
// carries ?script=...&deploy=...) is also the API endpoint.
export const apiUrl = (parameters: Record<string, string>) => {
  const url = new URL(window.location.href)
  url.hash = ''
  for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value)
  return url.toString()
}

// A Suitelet can't set an HTTP error status, so server-side failures come back
// as { error } with a 200.
export const request = async <T>(parameters: Record<string, string>, init?: RequestInit): Promise<T> => {
  let body: (T & { error?: string }) | null = null
  try {
    const response = await fetch(apiUrl(parameters), init)
    if (response.ok) body = await response.json()
  } catch {
    body = null
  }
  if (!body) throw new Error(REQUEST_ERROR)
  if (body.error) throw new Error(body.error)
  return body
}

// `npm run dev` uses mock data; the built app served by NetSuite calls the Suitelet.
export const fetchPairs = (query: PageQuery): Promise<Pairs> =>
  import.meta.env.DEV
    ? mockPairs(query)
    : request({
        ...query,
        page: String(query.page),
        pageSize: String(query.pageSize),
        sortBy: query.sortBy ?? '',
        sortDir: query.sortDir ?? '',
        mode: 'getPairs',
      })

// One chunk (rows start + 1 to end) of a filter list, as the Suitelet answers it: a plain array.
export const fetchItems = (start: number, end: number): Promise<Option[]> =>
  import.meta.env.DEV ? mockItems(start, end) : request({ mode: 'getItems', start: String(start), end: String(end) })

export const fetchLocations = (start: number, end: number): Promise<Option[]> =>
  import.meta.env.DEV ? mockLocations(start, end) : request({ mode: 'getLocations', start: String(start), end: String(end) })

export const fetchExport = (query: ListQuery): Promise<Export> =>
  import.meta.env.DEV ? mockExport(query) : request({ ...query, mode: 'export' })

export const startRecalculate = (): Promise<{ taskId: string }> =>
  import.meta.env.DEV ? mockStartRecalculate() : request({ mode: 'recalculate' }, { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } })

export const fetchTaskStatus = (taskId: string): Promise<TaskStatus> =>
  import.meta.env.DEV ? mockTaskStatus(taskId) : request({ mode: 'taskStatus', taskId })
