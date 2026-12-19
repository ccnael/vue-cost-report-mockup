<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Line } from './api/balanceSheet'

const props = defineProps<{ lines: Line[] }>()

// A line can be collapsed when the line after it is deeper: a heading hides its accounts, an account its split. A total
// is at the level of its heading, so it stays visible after a collapse.
const collapsed = ref(new Set<number>())
const hasChildren = (index: number) => index + 1 < props.lines.length && props.lines[index + 1].level > props.lines[index].level

// A new report opens expanded.
watch(
  () => props.lines,
  () => (collapsed.value = new Set()),
)

const visible = computed(() => {
  const out: { line: Line; index: number }[] = []
  let hiddenBelow: number | null = null
  props.lines.forEach((line, index) => {
    if (hiddenBelow !== null) {
      if (line.level > hiddenBelow) return
      hiddenBelow = null
    }
    out.push({ line, index })
    if (collapsed.value.has(index) && hasChildren(index)) hiddenBelow = line.level
  })
  return out
})

const toggle = (index: number) => {
  const next = new Set(collapsed.value)
  if (!next.delete(index)) next.add(index)
  collapsed.value = next
}
const collapseAll = () => {
  collapsed.value = new Set(props.lines.map((_, i) => i).filter(hasChildren))
}
const expandAll = () => (collapsed.value = new Set())
// The buttons are in the page, on the row of the report title.
defineExpose({ collapseAll, expandAll })

const money = (value: number | null) =>
  value === null ? '' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rowClass = (line: Line) => [`level-${line.level}`, line.type, line.kind ?? '']
</script>

<template>
  <div>
    <v-table density="compact" class="sheet">
      <tbody>
        <tr v-for="{ line, index } in visible" :key="index" :class="rowClass(line)">
          <td class="label">
            <v-icon
              v-if="hasChildren(index)"
              size="small"
              class="toggle"
              :icon="collapsed.has(index) ? 'mdi-chevron-right' : 'mdi-chevron-down'"
              @click="toggle(index)"
            />
            <span v-else class="toggle-space" />
            <span :class="{ clickable: hasChildren(index) }" @click="hasChildren(index) && toggle(index)">{{ line.label }}</span>
          </td>
          <td class="amount">{{ money(line.amount) }}</td>
        </tr>
      </tbody>
    </v-table>
  </div>
</template>

<style scoped>
.sheet {
  max-width: 640px;
}
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.heading,
.total {
  font-weight: 600;
}
.toggle {
  cursor: pointer;
  margin-right: 4px;
}
.toggle-space {
  display: inline-block;
  width: 24px;
}
.clickable {
  cursor: pointer;
}
.level-1 .label {
  padding-left: 24px;
}
.level-2 .label {
  padding-left: 48px;
}
.level-3 .label {
  padding-left: 72px;
}
/* The split lines are dimmer than the account, but readable (the theme colour is rgb channels, so it needs rgba). */
.detail {
  color: rgba(var(--v-theme-on-surface), 0.75);
}
.detail.other .label {
  font-style: italic;
}
.grand {
  border-top: 2px solid currentcolor;
}
</style>
