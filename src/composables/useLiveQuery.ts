import { liveQuery, type Subscription } from 'dexie'
import { onScopeDispose, shallowRef, watch, type Ref, type WatchSource } from 'vue'

// Dexie liveQuery as a Vue ref. Pass `source` to re-subscribe when a reactive input (e.g. the date) changes
export function useLiveQuery<T>(querier: () => T | Promise<T>, initial: T, source?: WatchSource): Readonly<Ref<T>> {
  const result = shallowRef<T>(initial)
  let subscription: Subscription | undefined

  const subscribe = () => {
    subscription?.unsubscribe()
    subscription = liveQuery(querier).subscribe({
      next: (value) => (result.value = value),
      error: console.error,
    })
  }

  if (source) {
    watch(source, subscribe, { immediate: true })
  } else {
    subscribe()
  }

  onScopeDispose(() => subscription?.unsubscribe())

  return result
}
