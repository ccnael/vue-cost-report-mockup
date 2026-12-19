<script setup lang="ts">
import ReportTable from './ReportTable.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchSubsidiaries } from './api/balanceSheet'
import {
  downloadExcel, fetchDetail, fetchPeriods, fetchReport,
  type DetailPage, type Period, type Report, type Subsidiary,
} from './api/incomeStatement'

const periods = ref<Period[]>([])
const subsidiaries = ref<Subsidiary[]>([])
const from = ref('')
const to = ref('')
const subsidiary = ref('')
const reportType = ref<'summary' | 'detailed'>('summary')
const report = ref<Report | null>(null)
const subsidiaryName = ref('')
const detail = ref<DetailPage | null>(null)
const detailPage = ref(1)
const loading = ref(false)
const loadingDetail = ref(false)
const exporting = ref(false)
const error = ref('')
const table = ref<InstanceType<typeof ReportTable> | null>(null)

const ready = computed(() => Boolean(from.value && to.value && subsidiary.value))
const query = () => ({ from: from.value, to: to.value, subsidiary: subsidiary.value })

// Only the latest request may show its answer, so a slow older one never replaces a newer report.
let latest = 0
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

const loadDetail = async (page: number) => {
  const mine = latest
  loadingDetail.value = true
  try {
    const answer = await fetchDetail(query(), page)
    if (mine !== latest) return
    detail.value = answer
    detailPage.value = answer.page
  } catch (e) {
    if (mine === latest) error.value = message(e)
  } finally {
    if (mine === latest) loadingDetail.value = false
  }
}

// The report for the chosen periods and subsidiary, and the first page of the detail when the type is Detailed.
const run = async () => {
  const mine = ++latest
  error.value = ''
  loading.value = true
  report.value = null
  detail.value = null
  try {
    const answer = await fetchReport(query())
    if (mine !== latest) return
    report.value = answer.report
    subsidiaryName.value = answer.subsidiaryName
    if (reportType.value === 'detailed') await loadDetail(1)
  } catch (e) {
    if (mine === latest) error.value = message(e)
  } finally {
    if (mine === latest) loading.value = false
  }
}

// Every change of a filter refreshes the report. The short wait keeps quick changes from sending a request each.
let timer: ReturnType<typeof setTimeout> | undefined
watch([from, to, subsidiary, reportType], () => {
  clearTimeout(timer)
  if (!ready.value) {
    latest++
    loading.value = false
    report.value = null
    detail.value = null
    return
  }
  timer = setTimeout(run, 400)
})
onBeforeUnmount(() => clearTimeout(timer))

const exportExcel = async () => {
  error.value = ''
  exporting.value = true
  try {
    await downloadExcel(query(), reportType.value === 'detailed')
  } catch (e) {
    error.value = message(e)
  } finally {
    exporting.value = false
  }
}

const today = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// The page opens on the default subsidiary (or the only one) and the current period; choosing them refreshes the report.
onMounted(async () => {
  try {
    ;[periods.value, subsidiaries.value] = await Promise.all([fetchPeriods(), fetchSubsidiaries()])
    const now = today()
    const current = periods.value.find((p) => p.start <= now && now <= p.end) ?? periods.value[periods.value.length - 1]
    if (current) from.value = to.value = current.id
    const first = subsidiaries.value.find((s) => s.isDefault) ?? (subsidiaries.value.length === 1 ? subsidiaries.value[0] : undefined)
    if (first) subsidiary.value = first.id
  } catch (e) {
    error.value = message(e)
  }
})

const money = (value: number | null) =>
  value === null ? '' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
</script>

<template>
  <v-app>
    <v-main>
      <v-container fluid class="pa-4">
        <h2 class="mb-3">Allocated Income Statement</h2>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3" :text="error" />

        <div class="d-flex flex-wrap align-center ga-3 mb-3">
          <v-select v-model="from" :items="periods" item-title="name" item-value="id" label="From period" density="compact" variant="outlined" hide-details class="filter" />
          <v-select v-model="to" :items="periods" item-title="name" item-value="id" label="To period" density="compact" variant="outlined" hide-details class="filter" />
          <v-select v-model="subsidiary" :items="subsidiaries" item-title="name" item-value="id" label="Subsidiary" density="compact" variant="outlined" hide-details class="filter" />
          <v-btn-toggle v-model="reportType" mandatory density="compact" divided variant="outlined">
            <v-btn value="summary">Summary</v-btn>
            <v-btn value="detailed">Detailed</v-btn>
          </v-btn-toggle>
          <v-btn :disabled="!ready" :loading="exporting" prepend-icon="mdi-microsoft-excel" @click="exportExcel">Export to Excel</v-btn>
        </div>

        <v-progress-linear v-if="loading" indeterminate class="mb-3" />

        <template v-if="report">
          <div class="head d-flex align-center justify-space-between mb-2">
            <div class="text-subtitle-1">{{ subsidiaryName }}, {{ report.from }} to {{ report.to }}</div>
            <div class="d-flex ga-2">
              <v-btn prepend-icon="mdi-unfold-less-horizontal" @click="table?.collapseAll()">Collapse all</v-btn>
              <v-btn prepend-icon="mdi-unfold-more-horizontal" @click="table?.expandAll()">Expand all</v-btn>
            </div>
          </div>
          <ReportTable ref="table" :lines="report.lines" />
        </template>

        <template v-if="reportType === 'detailed' && report">
          <div class="text-subtitle-1 mt-6 mb-2">
            Sales behind the COGS accounts
            <span v-if="detail">({{ detail.count.toLocaleString('en-US') }} lines)</span>
          </div>
          <v-progress-linear v-if="loadingDetail" indeterminate class="mb-2" />
          <v-table v-if="detail" density="compact">
            <thead>
              <tr>
                <th>Date</th><th>Transaction</th><th>Type</th><th>Account</th><th>Item</th><th class="amount">Quantity</th>
                <th v-for="name in detail.columns" :key="name" class="amount">{{ name }}</th>
                <th class="amount">COGS</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(d, index) in detail.rows" :key="index">
                <td>{{ d.date }}</td><td>{{ d.tranid }}</td><td>{{ d.type }}</td><td>{{ d.account }}</td><td>{{ d.item }}</td>
                <td class="amount">{{ d.quantity }}</td>
                <td v-for="(a, i) in d.amounts" :key="i" class="amount">{{ money(a) }}</td>
                <td class="amount">{{ money(d.cogs) }}</td>
              </tr>
            </tbody>
          </v-table>
          <v-pagination
            v-if="detail && detail.pages > 1"
            :model-value="detailPage"
            :length="detail.pages"
            :total-visible="7"
            density="comfortable"
            @update:model-value="loadDetail"
          />
        </template>
      </v-container>
    </v-main>
  </v-app>
</template>

<style scoped>
.head {
  max-width: 640px;
}
.filter {
  max-width: 200px;
}
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
