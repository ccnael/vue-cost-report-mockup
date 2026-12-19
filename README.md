# Inventory cost reports (Vue demo)

Three report pages for an inventory cost monitoring tool, built with **Vue 3, Vuetify 4, TypeScript and Vite**:

- **Average cost review** (`/`): a table of item and location pairs with the recorded cost next to the average cost and the difference. Server-side paging and filters, lazy filter lists that load in chunks of 1,000, sorting in the browser over every row, and a Recalculate button that polls a background task.
- **Allocated balance sheet** (`/?page=balance-sheet`): as-of date and subsidiary, inventory accounts split into purchase price and landed cost categories, collapsible groups, Export to Excel.
- **Allocated income statement** (`/?page=income-statement`): from/to periods and subsidiary, summary or detailed (paged sale lines), collapsible groups, Export to Excel.

The pages were written as the front end of NetSuite Suitelets. Here they run on **made-up demo data** (`src/mock/`, and the mock branches in `src/api/`), so no backend is needed.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-checks with vue-tsc, then builds into ./dist
```

## Notes

- One build serves every page. A server page sets `window.APP_PAGE` before the app starts; in this demo use `?page=balance-sheet` or `?page=income-statement`.
- `src/ReportTable.vue` is the shared collapsible table (Collapse all / Expand all) used by both statements.
- All names, numbers and locations are fictional.

## Project structure

```
src/
  App.vue              average cost review page
  BalanceSheet.vue     allocated balance sheet page
  IncomeStatement.vue  allocated income statement page
  ReportTable.vue      shared collapsible report table
  api/                 request helpers (real calls and demo data)
  composables/         lazy filter lists, recalculate polling
  lib/                 formatting and sorting helpers
  mock/                demo data used by `npm run dev`
```
