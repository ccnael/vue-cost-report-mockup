import { REQUEST_ERROR, apiUrl, request } from './avgcost'
import type { Line, Subsidiary } from './balanceSheet'

export type { Line, Subsidiary }

export interface Period {
  id: string
  name: string
  // First and last day, YYYY-MM-DD.
  start: string
  end: string
}

export interface Report {
  from: string
  to: string
  lines: Line[]
  totals: {
    income: number
    cogs: number
    grossProfit: number
    expenses: number
    netOrdinaryIncome: number
    otherIncome: number
    otherExpenses: number
    netOtherIncome: number
    netIncome: number
  }
  costFields: string[]
}

export interface ReportAnswer {
  report: Report
  subsidiaryName: string
}

export interface ReportQuery {
  from: string
  to: string
  subsidiary: string
}

export interface DetailRow {
  date: string
  tranid: string
  type: string
  account: string
  item: string
  quantity: number
  amounts: number[]
  cogs: number
}

export interface DetailPage {
  columns: string[]
  rows: DetailRow[]
  page: number
  pages: number
  count: number
}

const mockPeriods = (): Promise<Period[]> =>
  Promise.resolve([
    { id: '16', name: 'Nov 2026', start: '2026-11-01', end: '2026-11-30' },
    { id: '17', name: 'Dec 2026', start: '2026-12-01', end: '2026-12-31' },
  ])

const mockReport = (query: ReportQuery): Promise<ReportAnswer> => {
  const lines: Line[] = [
    { type: 'heading', level: 0, label: 'Income', amount: null },
    { type: 'account', level: 1, label: '401000 Sales', amount: 1000 },
    { type: 'total', level: 0, label: 'Total Income', amount: 1000 },
    { type: 'heading', level: 0, label: 'Cost of Goods Sold', amount: null },
    { type: 'account', level: 1, label: '501000 Cost of Goods Sold-Materials & Supplies', amount: 500 },
    { type: 'detail', level: 2, label: 'Purchase Price', amount: 300, kind: 'allocation' },
    { type: 'detail', level: 2, label: 'Freight', amount: 120, kind: 'allocation' },
    { type: 'detail', level: 2, label: 'Journal Entries', amount: 50, kind: 'journal' },
    { type: 'detail', level: 2, label: 'Other COGS Adj', amount: 30, kind: 'other' },
    { type: 'total', level: 0, label: 'Total Cost of Goods Sold', amount: 500 },
    { type: 'total', level: 0, label: 'Gross Profit', amount: 500, kind: 'grand' },
    { type: 'total', level: 0, label: 'Net Income', amount: 500, kind: 'grand' },
  ]
  const totals = {
    income: 1000, cogs: 500, grossProfit: 500, expenses: 0, netOrdinaryIncome: 500,
    otherIncome: 0, otherExpenses: 0, netOtherIncome: 0, netIncome: 500,
  }
  return Promise.resolve({
    report: { from: query.from, to: query.to, lines, totals, costFields: ['Purchase Price', 'Freight'] },
    subsidiaryName: 'Demo Co',
  })
}

const mockDetail = (page: number): Promise<DetailPage> =>
  Promise.resolve({
    columns: ['Purchase Price', 'Freight'],
    rows: [{ date: '2026-11-02', tranid: 'IF1001', type: 'ItemShip', account: '501000', item: '010-00082-01', quantity: 2, amounts: [4, 1], cogs: 6 }],
    page,
    pages: 3,
    count: 2100,
  })

// `npm run dev` uses mock data; the built app served by NetSuite calls the Suitelet.
export const fetchPeriods = (): Promise<Period[]> => (import.meta.env.DEV ? mockPeriods() : request({ mode: 'getPeriods' }))

export const fetchReport = (query: ReportQuery): Promise<ReportAnswer> =>
  import.meta.env.DEV ? mockReport(query) : request({ ...query, mode: 'getReport' })

export const fetchDetail = (query: ReportQuery, page: number): Promise<DetailPage> =>
  import.meta.env.DEV ? mockDetail(page) : request({ ...query, page: String(page), mode: 'getDetail' })

// The Excel file is downloaded through the page, so a failure shows in the page (the Suitelet answers plain text for an
// error) instead of replacing it. With detail, the sale lines behind the COGS accounts are in the file too.
export const downloadExcel = async (query: ReportQuery, detail: boolean): Promise<void> => {
  let blob: Blob
  let fileName = 'allocated_income_statement.xls'
  if (import.meta.env.DEV) {
    blob = new Blob(['mock'], { type: 'application/vnd.ms-excel' })
  } else {
    let response: Response
    try {
      response = await fetch(apiUrl({ ...query, mode: 'export', detail: detail ? 'T' : 'F' }))
    } catch {
      throw new Error(REQUEST_ERROR)
    }
    if (!response.ok) throw new Error(REQUEST_ERROR)
    if ((response.headers.get('Content-Type') ?? '').includes('text/plain')) throw new Error(await response.text())
    fileName = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? fileName
    blob = await response.blob()
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  URL.revokeObjectURL(link.href)
}
