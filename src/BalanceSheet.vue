<script setup lang="ts">
import ReportTable from './ReportTable.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { downloadExcel, fetchReport, fetchSubsidiaries, type Report, type Subsidiary } from './api/balanceSheet'

const today = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const asOf = ref(today())
const subsidiaries = ref<Subsidiary[]>([])
const subsidiary = ref('')
const report = ref<Report | null>(null)
const subsidiaryName = ref('')
const loading = ref(false)
const exporting = ref(false)
const error = ref('')
const table = ref<InstanceType<typeof ReportTable> | null>(null)

const ready = computed(() => Boolean(asOf.value && subsidiary.value))

// The report for the chosen date and subsidiary. Only the latest request may show its answer,
// so a slow older one never replaces a newer report.
let latest = 0
const run = async () => {
  const mine = ++latest
  error.value = ''
  loading.value = true
  report.value = null
  try {
    const answer = await fetchReport({ asOf: asOf.value, subsidiary: subsidiary.value })
    if (mine !== latest) return
    report.value = answer.report
    subsidiaryName.value = answer.subsidiaryName
  } catch (e) {
    if (mine !== latest) return
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (mine === latest) loading.value = false
  }
}

// Every change of the date or the subsidiary refreshes the report. The short wait keeps a date typed
// digit by digit from sending a request for each partial value.
let timer: ReturnType<typeof setTimeout> | undefined
watch([asOf, subsidiary], () => {
  clearTimeout(timer)
  if (!ready.value) {
    latest++
    loading.value = false
    report.value = null
    return
  }
  timer = setTimeout(run, 400)
})
onBeforeUnmount(() => clearTimeout(timer))

// The Excel workbook of the same filters (the report and the posted inventory journals).
const exportExcel = async () => {
  error.value = ''
  exporting.value = true
  try {
    await downloadExcel({ asOf: asOf.value, subsidiary: subsidiary.value })
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    exporting.value = false
  }
}

// The page opens on the default subsidiary (or the only one); choosing it refreshes the report.
onMounted(async () => {
  try {
    subsidiaries.value = await fetchSubsidiaries()
    const first = subsidiaries.value.find((s) => s.isDefault) ?? (subsidiaries.value.length === 1 ? subsidiaries.value[0] : undefined)
    if (!first) return
    subsidiary.value = first.id
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
})

const money = (value: number | null) =>
  value === null ? '' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

</script>

<template>
  <v-app>
    <v-main>
      <v-container fluid class="pa-4">
        <h2 class="mb-3">Allocated Balance Sheet</h2>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3" :text="error" />

        <div class="d-flex flex-wrap align-center ga-3 mb-3">
          <v-text-field v-model="asOf" type="date" label="As of date" density="compact" variant="outlined" hide-details class="filter" />
          <v-select
            v-model="subsidiary"
            :items="subsidiaries"
            item-title="name"
            item-value="id"
            label="Subsidiary"
            density="compact"
            variant="outlined"
            hide-details
            class="filter"
          />
          <v-btn :disabled="!ready" :loading="exporting" prepend-icon="mdi-microsoft-excel" @click="exportExcel">Export to Excel</v-btn>
        </div>

        <v-progress-linear v-if="loading" indeterminate class="mb-3" />

        <template v-if="report">
          <v-alert
            :type="report.balanced ? 'success' : 'error'"
            variant="tonal"
            density="compact"
            class="mb-3"
            :text="report.balanced ? `Balanced: assets equal liabilities and equity.` : `Does not balance: difference ${money(report.totals.difference)}.`"
          />
          <div class="head d-flex align-center justify-space-between mb-2">
            <div class="text-subtitle-1">{{ subsidiaryName }} as of {{ report.asOf }}</div>
            <div class="d-flex ga-2">
              <v-btn prepend-icon="mdi-unfold-less-horizontal" @click="table?.collapseAll()">Collapse all</v-btn>
              <v-btn prepend-icon="mdi-unfold-more-horizontal" @click="table?.expandAll()">Expand all</v-btn>
            </div>
          </div>
          <ReportTable ref="table" :lines="report.lines" />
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
  max-width: 220px;
}
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
