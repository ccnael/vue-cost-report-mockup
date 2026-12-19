import { createApp } from 'vue'
import App from './App.vue'
import BalanceSheet from './BalanceSheet.vue'
import IncomeStatement from './IncomeStatement.vue'
import vuetify from './plugins/vuetify'

// One build serves every page. A server page sets window.APP_PAGE before the app starts; in this demo the page is
// chosen with ?page=balance-sheet or ?page=income-statement (the default is the average cost review).
const page = (window as unknown as { APP_PAGE?: string }).APP_PAGE ?? new URLSearchParams(window.location.search).get('page')
const pages: Record<string, typeof App> = { 'balance-sheet': BalanceSheet, 'income-statement': IncomeStatement }
createApp(pages[page ?? ''] ?? App).use(vuetify).mount('#app')
