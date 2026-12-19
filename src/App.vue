<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { SERVER_SORT_KEYS, fetchExport, fetchItems, fetchLocations, fetchPairs, type ListQuery, type Pairs } from './api/avgcost'
import { useLazyList } from './composables/useLazyList'
import { sortRows, type SortItem } from './lib/sort'
import type { PairRow } from './api/avgcost'
import { useRecalculate } from './composables/useRecalculate'
import { downloadCsv, money } from './lib/format'

// The dashboard portlet frames this page and shows its own title.
const inPortlet = new URLSearchParams(window.location.search).get('portlet') === 'T'
const data = shallowRef<Pairs | null>(null)
const loading = ref(false)
const loadError = ref('')
const page = ref(1)
const pageSize = ref(25)
// The two filters, and the ids the list was last asked for.
const selectedItems = ref<string[]>([])
const selectedLocations = ref<string[]>([])
const appliedItems = ref('')
const appliedLocations = ref('')
// A change of this value makes the table ask again.
const filterKey = computed(() => `${appliedItems.value}|${appliedLocations.value}`)
const exporting = ref(false)
const exportError = ref('')

const listQuery = (): ListQuery => ({ items: appliedItems.value, locations: appliedLocations.value })

// The two filter lists are read when their box is first opened, 1,000 rows per request (see useLazyList); nothing is
// read when the page loads. They are reference data: Refresh leaves them, so chosen chips keep their names.
const itemList = useLazyList(fetchItems, 'Could not load the items. Click the field to retry.')
const locationList = useLazyList(fetchLocations, 'Could not load the locations. Click the field to retry.')

// Only the newest load may write its answer.
let latestLoad = 0

// Sorting, as the payrange query page does it: a column of the ICM search (Item, Location, Date, On Hand, ICM Cost) is
// sorted by the Suitelet, one page per request at any size. Average Cost and Difference come from the second search,
// which the Suitelet reads only for the rows of one page, so they are sorted here: a click reads every row of the
// filters, 1,000 at a time, and the table sorts and pages them.
const SORT_CHUNK = 1000
// Past this many rows that sort is refused: the filters have to narrow the list first.
const SORT_MAX_ROWS = 20000
const sortBy = ref<SortItem[]>([])
const sortOrder = (item: SortItem) => (item.order === 'desc' ? 'desc' : 'asc')
// The column being sorted by the Suitelet, or here.
const serverSort = computed(() => {
  const item = sortBy.value[0]
  return item && SERVER_SORT_KEYS.includes(item.key) ? item : undefined
})
const clientSort = computed(() => {
  const item = sortBy.value[0]
  return item && !SERVER_SORT_KEYS.includes(item.key) ? item : undefined
})
const allRows = shallowRef<PairRow[] | null>(null)
let allKey = ''
const allProgress = ref('')
// Kept apart from loadError: a page load (which a failed sort triggers by clearing the sort) wipes loadError.
const sortError = ref('')
const sorted = computed(() => (clientSort.value && allRows.value ? sortRows(allRows.value, clientSort.value) : null))
const shownRows = computed(() => {
  const rows = sorted.value
  if (!rows) return data.value?.rows ?? []
  const size = pageSize.value > 0 ? pageSize.value : rows.length || 1
  return rows.slice((page.value - 1) * size, page.value * size)
})
const shownTotal = computed(() => (sorted.value ? sorted.value.length : data.value?.total ?? 0))

const load = async () => {
  const current = ++latestLoad
  loading.value = true
  loadError.value = ''
  // A read of every row that this load replaces says no more.
  allProgress.value = ''
  try {
    const sort = serverSort.value
    const found = await fetchPairs({
      ...listQuery(),
      page: page.value,
      pageSize: pageSize.value,
      ...(sort ? { sortBy: sort.key, sortDir: sortOrder(sort) } : {}),
    })
    if (current !== latestLoad) return
    data.value = found
  } catch (e) {
    if (current !== latestLoad) return
    // The total stays, so the table does not jump back to page 1.
    data.value = data.value && { ...data.value, rows: [] }
    loadError.value = `The list could not be loaded: ${(e as Error).message}`
  } finally {
    if (current === latestLoad) loading.value = false
  }
}

// A row of an ICM record, once: the address of its record is unique.
const rowKey = (row: PairRow) => row.url || `${row.item}_${row.location}_${row.date}`

const loadAll = async () => {
  const current = ++latestLoad
  loading.value = true
  loadError.value = ''
  sortError.value = ''
  const key = filterKey.value
  try {
    const rows = new Map<string, PairRow>()
    let last: Pairs | null = null
    let batch = 1
    let pages = 1
    do {
      allProgress.value = pages > 1 ? `Reading every row to sort: ${batch} of ${pages}...` : 'Reading every row to sort...'
      const found = await fetchPairs({ ...listQuery(), page: batch, pageSize: SORT_CHUNK })
      if (current !== latestLoad) return
      if (found.total > SORT_MAX_ROWS) {
        throw new Error(`${found.total.toLocaleString()} rows are too many to sort by this column: choose items or locations first`)
      }
      // The pages are read one request at a time, so rows can move between them: a row is kept once.
      for (const row of found.rows) rows.set(rowKey(row), row)
      last = found
      pages = Math.ceil(found.total / SORT_CHUNK)
      batch += 1
    } while (batch <= pages)
    // The rows of the page itself are not shown while sorted (shownRows), so the chunk is not kept in data.
    if (last) data.value = { ...last, rows: [] }
    allRows.value = [...rows.values()]
    allKey = key
    if (last && rows.size !== last.total) {
      sortError.value = `The list changed while it was read (${rows.size.toLocaleString()} of ${last.total.toLocaleString()} rows): press Refresh.`
    }
  } catch (e) {
    if (current !== latestLoad) return
    allRows.value = null
    sortError.value = `The rows could not be sorted: ${(e as Error).message}`
    sortBy.value = []
  } finally {
    if (current === latestLoad) {
      loading.value = false
      allProgress.value = ''
    }
  }
}

// The table asks on its first draw and on every page, page size, filter or sort change: one page from the Suitelet
// (sorted by it for the ICM columns) unless Average Cost or Difference is sorted, else the rows are read once for the current filters and the page is cut here. The rows read
// stay while the filters are the same, so sorting again costs no read.
const onOptions = () => {
  if (!clientSort.value) {
    load()
  } else if (!allRows.value || allKey !== filterKey.value) {
    allRows.value = null
    loadAll()
  }
}

// A new sort starts from the first page.
watch(sortBy, () => {
  page.value = 1
  // A new sort drops the message of the last one; a failed sort sets it after clearing the sort (an empty sort keeps it).
  if (sortBy.value.length) sortError.value = ''
})

// The rows read for a sort are dropped: Refresh and Recalculate want the current ones.
const reload = () => {
  allRows.value = null
  sortError.value = ''
  return clientSort.value ? loadAll() : load()
}

const refresh = () => {
  reload()
}

const { recalculate, running, status, error: jobError } = useRecalculate(() => reload())

// The list is asked for again once choosing stops, from the first page.
let filterTimer: ReturnType<typeof setTimeout> | undefined
watch([selectedItems, selectedLocations], () => {
  clearTimeout(filterTimer)
  filterTimer = setTimeout(() => {
    const items = (selectedItems.value ?? []).join(',')
    const locations = (selectedLocations.value ?? []).join(',')
    if (items === appliedItems.value && locations === appliedLocations.value) return
    page.value = 1
    appliedItems.value = items
    appliedLocations.value = locations
  }, 400)
})
onUnmounted(() => clearTimeout(filterTimer))

// A header click sorts every row (see loadAll); without a sort the rows follow the ICM search.
const headers = [
  { key: 'itemName', title: 'Item' },
  { key: 'locationName', title: 'Location' },
  { key: 'date', title: 'Date' },
  { key: 'icmOnHand', title: 'On Hand', align: 'end' as const },
  { key: 'icmCost', title: 'ICM Cost', align: 'end' as const },
  { key: 'avgCost', title: 'Location Average Cost', align: 'end' as const },
  { key: 'difference', title: 'Difference', align: 'end' as const },
  { key: 'url', title: 'ICM Record' },
].map((header) => ({ ...header, sortable: header.key !== 'url' }))

const summary = computed(() => {
  const found = data.value
  if (!found) return []
  return [
    { label: 'Date', value: found.date },
    { label: 'Rows', value: found.total.toLocaleString() },
  ]
})

const statusText = computed(() => {
  const job = status.value
  if (!job) return running.value ? 'Recalculate is starting...' : ''
  if (job.status === 'COMPLETE') {
    if (loading.value) return 'Recalculate finished. Reloading the list...'
    if (loadError.value) return 'Recalculate finished, but the list could not be reloaded.'
    return 'Recalculate finished and the list was reloaded. If a difference remains, see the Map/Reduce log.'
  }
  if (job.status === 'FAILED') return 'Recalculate failed. See the Map/Reduce execution log.'
  if (job.status === 'PENDING') return 'Recalculate is waiting to start...'
  return `Recalculating (${job.stage}${job.percent === null ? '' : `, ${job.percent}%`})...`
})

const statusType = computed(() => {
  if (status.value?.status === 'COMPLETE') return 'success'
  return status.value?.status === 'FAILED' ? 'error' : 'info'
})

const noDataText = computed(() => {
  if (loadError.value) return 'The list could not be loaded.'
  if (data.value && !data.value.mappedLocations) return 'Nothing is listed.'
  if (appliedItems.value || appliedLocations.value) return 'No row matches the filters.'
  return 'No ICM record today.'
})

// The export asks for every row the filters show, not only this page.
const exportCsv = async () => {
  exporting.value = true
  exportError.value = ''
  try {
    // Rows already read for this sort are exported as the table shows them, with no request and no row cap.
    if (sorted.value && allKey === filterKey.value) {
      downloadCsv(sorted.value, `icm-vs-average-cost-${data.value?.date ?? ''}.csv`)
      return
    }
    const found = await fetchExport(listQuery())
    downloadCsv(sortRows(found.rows, sortBy.value[0]), `icm-vs-average-cost-${data.value?.date ?? ''}.csv`)
    if (found.matched > found.rows.length) {
      exportError.value = `The CSV holds the first ${found.rows.length.toLocaleString()} of ${found.matched.toLocaleString()} rows.`
    }
  } catch (e) {
    exportError.value = `The export failed: ${(e as Error).message}`
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <v-app>
    <v-main>
      <v-container fluid class="pa-4">
        <h2 v-if="!inPortlet" class="mb-3">ICM vs Location Average Cost</h2>

        <v-alert v-if="loadError" type="error" variant="tonal" density="compact" class="mb-3" :text="loadError" />
        <v-alert v-if="sortError" type="warning" variant="tonal" density="compact" class="mb-3" :text="sortError" />
        <v-alert v-if="jobError" type="error" variant="tonal" density="compact" class="mb-3" :text="jobError" />
        <v-alert v-if="statusText" :type="statusType" variant="tonal" density="compact" class="mb-3" :text="statusText" />
        <v-alert
          v-if="data && !data.mappedLocations"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-3"
          text="No active location in the item field mapping: nothing is listed."
        />
        <v-alert v-if="exportError" type="warning" variant="tonal" density="compact" class="mb-3" :text="exportError" />

        <div class="d-flex flex-wrap ga-2 mb-3">
          <v-chip v-for="entry in summary" :key="entry.label" variant="tonal">
            {{ entry.label }}: <strong class="ms-1">{{ entry.value }}</strong>
          </v-chip>
        </div>

        <div class="d-flex flex-wrap align-center ga-3 mb-2">
          <v-autocomplete
            v-model="selectedItems"
            :items="itemList.items.value"
            item-title="name"
            item-value="id"
            label="Items"
            :loading="itemList.loading.value"
            :error-messages="itemList.error.value"
            :no-data-text="itemList.loading.value ? 'Loading items...' : 'No items found'"
            @update:focused="(focused: boolean) => focused && itemList.load()"
            density="compact"
            variant="outlined"
            multiple
            clearable
            hide-details
            class="filter-field"
          >
            <!-- Two names, then a count, so the box keeps its height. -->
            <template #selection="{ internalItem, index }">
              <v-chip v-if="index < 2" size="small" :text="internalItem.title" />
              <span v-else-if="index === 2" class="text-caption">+{{ selectedItems.length - 2 }} more</span>
            </template>
          </v-autocomplete>
          <v-autocomplete
            v-model="selectedLocations"
            :items="locationList.items.value"
            item-title="name"
            item-value="id"
            label="Locations"
            :loading="locationList.loading.value"
            :error-messages="locationList.error.value"
            :no-data-text="locationList.loading.value ? 'Loading locations...' : 'No locations found'"
            @update:focused="(focused: boolean) => focused && locationList.load()"
            density="compact"
            variant="outlined"
            multiple
            clearable
            hide-details
            class="filter-field"
          >
            <template #selection="{ internalItem, index }">
              <v-chip v-if="index < 2" size="small" :text="internalItem.title" />
              <span v-else-if="index === 2" class="text-caption">+{{ selectedLocations.length - 2 }} more</span>
            </template>
          </v-autocomplete>
          <!-- The filter watch reloads the list once both are empty. -->
          <v-btn
            v-if="selectedItems?.length || selectedLocations?.length"
            variant="text"
            prepend-icon="mdi-filter-remove"
            @click="selectedItems = []; selectedLocations = []"
          >
            Clear filters
          </v-btn>
          <v-spacer />
          <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="refresh">Refresh</v-btn>
          <v-btn
            variant="outlined"
            prepend-icon="mdi-download"
            :loading="exporting"
            :disabled="!data?.total"
            @click="exportCsv"
          >
            Export CSV
          </v-btn>
          <v-btn
            color="primary"
            prepend-icon="mdi-calculator"
            :loading="running"
            :disabled="loading || !data?.mappedLocations"
            @click="recalculate"
          >
            Recalculate
          </v-btn>
        </div>
        <div v-if="allProgress" class="text-caption mb-2">{{ allProgress }}</div>
        <!-- update:options fires once at the start and on every page, page size or search change. -->
        <v-data-table-server
          v-model:page="page"
          v-model:items-per-page="pageSize"
          v-model:sort-by="sortBy"
          :search="filterKey"
          :headers="headers"
          :items="shownRows"
          :items-length="shownTotal"
          :items-per-page-options="[10, 25, 50, 100]"
          :loading="loading"
          hide-default-footer
          @update:options="onOptions"
          :no-data-text="noDataText"
          fixed-header
        >
          <!-- The page controls sit above the table, on the row of the Recalculate note. -->
          <template #top>
            <div class="d-flex flex-wrap align-center justify-space-between ga-2">
              <p class="text-body-2 text-medium-emphasis">
                Recalculate rebuilds every pair whose two costs differ, not only the rows shown here.
              </p>
              <v-data-table-footer :items-per-page-options="[10, 25, 50, 100]" />
            </div>
          </template>
          <template #[`item.icmCost`]="{ item }">{{ money(item.icmCost) }}</template>
          <template #[`item.avgCost`]="{ item }">{{ money(item.avgCost) }}</template>
          <template #[`item.difference`]="{ item }">{{ money(item.difference) }}</template>
          <template #[`item.url`]="{ item }">
            <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer">Open</a>
          </template>
        </v-data-table-server>
      </v-container>
    </v-main>
  </v-app>
</template>

<style scoped>
.filter-field {
  max-width: 360px;
  min-width: 240px;
}

/* Opaque header colour, as in the previous project: it floats over the rows. */
:deep(.v-data-table th) {
  background-color: rgb(221, 225, 227) !important;
  font-weight: 600 !important;
}
</style>
