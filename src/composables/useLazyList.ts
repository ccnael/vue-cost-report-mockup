import { ref, type Ref } from 'vue'

// A filter list that stays empty until its box is first opened, then loads once, a chunk at a time: the list grows
// as each chunk arrives. A failed load keeps what was read, and opening the box again resumes from the failed chunk.
// `fetchChunk(start, end)` answers the rows start + 1 to end (at most CHUNK_SIZE); a shorter chunk is the last one.
export const CHUNK_SIZE = 1000
// A hard stop (200,000 rows), so a server that keeps answering full chunks cannot loop forever.
const MAX_CHUNKS = 200

export const useLazyList = <T extends { id: string }>(
  fetchChunk: (start: number, end: number) => Promise<T[]>,
  errorText: string
) => {
  const items = ref([]) as Ref<T[]>
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref('')
  // Rows read so far (also the repeated ones), where the next chunk starts and a retry resumes.
  let read = 0

  const load = async () => {
    if (loaded.value || loading.value) return
    loading.value = true
    error.value = ''
    try {
      for (let count = 0; ; count += 1) {
        if (count >= MAX_CHUNKS) throw new Error(`more than ${MAX_CHUNKS} chunks`)
        const chunk = await fetchChunk(read, read + CHUNK_SIZE)
        if (chunk.length > CHUNK_SIZE) throw new Error(`a chunk of ${chunk.length} rows`)
        // The rows may move between two requests (an item added meanwhile), so a row seen twice is kept once.
        const known = new Set(items.value.map((item) => item.id))
        const fresh = chunk.filter((item) => !known.has(item.id))
        // A full chunk with nothing new: the server is not moving on (it ignores start).
        if (chunk.length === CHUNK_SIZE && !fresh.length) throw new Error('the chunk repeats the list')
        read += chunk.length
        // A new array, so the list updates after every chunk.
        items.value = [...items.value, ...fresh]
        if (chunk.length < CHUNK_SIZE) break
      }
      loaded.value = true
    } catch (e) {
      console.warn(`${errorText} (${(e as Error).message})`)
      error.value = errorText
    } finally {
      loading.value = false
    }
  }

  return { items, loading, error, load }
}
