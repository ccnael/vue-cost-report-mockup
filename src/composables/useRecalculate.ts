import { computed, onUnmounted, ref } from 'vue'
import { fetchTaskStatus, startRecalculate, type TaskStatus } from '../api/avgcost'

const POLL_MS = 5000
// Status reads that may fail in a row before polling stops.
const MAX_FAILURES = 3
const TASK_KEY = 'demo-avgcost-task'

// The task id is kept for the browser tab, so a reload goes on following the job: also a dashboard reload, which gives
// the portlet's frame a fresh address.
const rememberTask = (taskId: string) => {
  try {
    if (taskId) window.sessionStorage.setItem(TASK_KEY, taskId)
    else window.sessionStorage.removeItem(TASK_KEY)
  } catch {
    // Storage is blocked: the job is followed until the page is left.
  }
}

const rememberedTask = () => {
  try {
    return window.sessionStorage.getItem(TASK_KEY)
  } catch {
    return null
  }
}

// Starts the Map/Reduce and follows it; `onFinished` runs when the job ends.
export const useRecalculate = (onFinished: () => void) => {
  const taskId = ref('')
  const starting = ref(false)
  const status = ref<TaskStatus | null>(null)
  const error = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let failures = 0

  const running = computed(() => starting.value || Boolean(taskId.value))

  const stop = () => {
    clearTimeout(timer)
    taskId.value = ''
    rememberTask('')
  }

  const poll = async () => {
    try {
      status.value = await fetchTaskStatus(taskId.value)
      failures = 0
    } catch (e) {
      failures += 1
      if (failures >= MAX_FAILURES) {
        error.value = `The job status could not be read: ${(e as Error).message}`
        status.value = null
        stop()
        return
      }
      timer = setTimeout(poll, POLL_MS)
      return
    }
    if (status.value.status === 'COMPLETE' || status.value.status === 'FAILED') {
      stop()
      onFinished()
      return
    }
    timer = setTimeout(poll, POLL_MS)
  }

  const follow = (id: string) => {
    taskId.value = id
    failures = 0
    rememberTask(id)
    poll()
  }

  const recalculate = async () => {
    error.value = ''
    status.value = null
    starting.value = true
    try {
      const started = await startRecalculate()
      follow(started.taskId)
    } catch (e) {
      error.value = `Recalculate was not started: ${(e as Error).message}`
    } finally {
      starting.value = false
    }
  }

  const remembered = rememberedTask()
  if (remembered) follow(remembered)

  onUnmounted(() => clearTimeout(timer))

  return { recalculate, running, status, error }
}
