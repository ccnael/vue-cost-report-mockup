import { REQUEST_ERROR, apiUrl, request } from './avgcost'

export interface Line {
  type: 'heading' | 'account' | 'detail' | 'total'
  level: number
  label: string
  // null on a heading.
  amount: number | null
  kind?: string
}

export interface Report {
  asOf: string
  lines: Line[]
  totals: { assets: number; liabilities: number; equity: number; liabilitiesAndEquity: number; difference: number }
  balanced: boolean
}

export interface ReportAnswer {
  report: Report
  subsidiaryName: string
}

export interface Subsidiary {
  id: string
  name: string
  // The subsidiary the page opens on, run as soon as it loads.
  isDefault?: boolean
}

export interface ReportQuery {
  asOf: string
  subsidiary: string
}

const mockSubsidiaries = (): Promise<Subsidiary[]> =>
  Promise.resolve([{ id: '2', name: 'Demo Co', isDefault: true }, { id: '4', name: 'Demo Co UK' }])

// Demo numbers: two inventory accounts, each split into PP, freight, duties and other.
const mockReport = (query: ReportQuery): Promise<ReportAnswer> => {
  const lines: Line[] = [
    { type: 'heading', level: 0, label: 'Current Assets', amount: null },
    { type: 'heading', level: 1, label: 'Other Current Assets', amount: null },
    { type: 'account', level: 2, label: '3001.1 Raw Materials', amount: 1000 },
    { type: 'detail', level: 3, label: 'Purchase Price', amount: 600 },
    { type: 'detail', level: 3, label: 'Freight', amount: 200 },
    { type: 'detail', level: 3, label: 'Custom Duties', amount: 150 },
    { type: 'detail', level: 3, label: 'Other Inventory Adj', amount: 50, kind: 'other' },
    { type: 'account', level: 2, label: '3001.2 Finished Goods', amount: 1000 },
    { type: 'detail', level: 3, label: 'Purchase Price', amount: 600 },
    { type: 'detail', level: 3, label: 'Freight', amount: 200 },
    { type: 'detail', level: 3, label: 'Custom Duties', amount: 120 },
    { type: 'detail', level: 3, label: 'Other Inventory Adj', amount: 80, kind: 'other' },
    { type: 'total', level: 1, label: 'Total Other Current Assets', amount: 2000 },
    { type: 'total', level: 0, label: 'Total Current Assets', amount: 2000 },
    { type: 'total', level: 0, label: 'Total Assets', amount: 2000, kind: 'grand' },
    { type: 'heading', level: 0, label: 'Equity', amount: null },
    { type: 'account', level: 2, label: 'Retained Earnings', amount: 1500 },
    { type: 'account', level: 2, label: 'Net Income', amount: 500 },
    { type: 'total', level: 0, label: 'Total Equity', amount: 2000 },
    { type: 'total', level: 0, label: 'Total Liabilities and Equity', amount: 2000, kind: 'grand' },
  ]
  const totals = { assets: 2000, liabilities: 0, equity: 2000, liabilitiesAndEquity: 2000, difference: 0 }
  return Promise.resolve({ report: { asOf: query.asOf, lines, totals, balanced: true }, subsidiaryName: 'Demo Co' })
}

// `npm run dev` uses mock data; the built app served by NetSuite calls the Suitelet.
export const fetchSubsidiaries = (): Promise<Subsidiary[]> =>
  import.meta.env.DEV ? mockSubsidiaries() : request({ mode: 'getSubsidiaries' })

export const fetchReport = (query: ReportQuery): Promise<ReportAnswer> =>
  import.meta.env.DEV ? mockReport(query) : request({ ...query, mode: 'getReport' })

// The Excel file is downloaded through the page, so a failure shows in the page (the Suitelet answers plain text for an
// error) instead of replacing it.
export const downloadExcel = async (query: ReportQuery): Promise<void> => {
  let blob: Blob
  let fileName = 'allocated_balance_sheet.xls'
  if (import.meta.env.DEV) {
    blob = new Blob(['mock'], { type: 'application/vnd.ms-excel' })
  } else {
    let response: Response
    try {
      response = await fetch(apiUrl({ ...query, mode: 'export' }))
    } catch {
      throw new Error(REQUEST_ERROR)
    }
    if (!response.ok) throw new Error(REQUEST_ERROR)
    if ((response.headers.get('Content-Type') ?? '').includes('text/plain')) throw new Error(await response.text())
    fileName = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? fileName
    blob = await response.blob()
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  URL.revokeObjectURL(link.href)
}
