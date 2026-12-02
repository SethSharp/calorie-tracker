<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { formatDay } from '../lib/date'
import { db, isLive, type Photo } from '../lib/db'
import PhotoImage from './PhotoImage.vue'

const photos = useLiveQuery(async () => (await db.photos.orderBy('date').filter(isLive).toArray()).sort(byTaken), [])

const latest = computed(() => photos.value.at(-1))

// The photo the latest one is held against: the first ever, until another is tapped
const pickedId = ref<string>()
const earlier = computed(() => photos.value.slice(0, -1))
const before = computed(() => earlier.value.find((photo) => photo.id === pickedId.value) ?? earlier.value[0])

function byTaken(a: Photo, b: Photo) {
  return a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt
}

const alt = (photo: Photo) => `Progress photo, ${formatDay(photo.date)}`
</script>

<template>
  <section v-if="latest" class="rounded-2xl bg-surface p-4">
    <div class="grid grid-cols-2 gap-2">
      <figure v-for="photo in before ? [before, latest] : [latest]" :key="photo.id">
        <PhotoImage :id="photo.id" :alt="alt(photo)" class="aspect-[3/4] w-full rounded-lg" />
        <figcaption class="mt-1 text-center text-xs text-muted">{{ formatDay(photo.date) }}</figcaption>
      </figure>
      <p v-if="!before" class="self-center text-sm text-muted">The next photo goes here, side by side with this one.</p>
    </div>

    <template v-if="earlier.length > 1">
      <p class="mt-4 mb-2 text-xs text-muted">Compare the latest with</p>
      <ul class="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <li v-for="photo in earlier" :key="photo.id" class="shrink-0">
          <button
            class="block rounded-lg border-2 p-0.5"
            :class="photo.id === before?.id ? 'border-accent' : 'border-transparent'"
            :aria-pressed="photo.id === before?.id"
            :aria-label="`Compare with ${formatDay(photo.date)}`"
            @click="pickedId = photo.id"
          >
            <PhotoImage :id="photo.id" :alt="alt(photo)" class="h-20 w-15 rounded-md" />
          </button>
        </li>
      </ul>
    </template>
  </section>

  <p v-else class="rounded-2xl bg-surface p-6 text-center text-sm text-muted">
    Add a photo on the Today tab on your measure day. Same light and same pose each time, so the only thing that changes is you.
  </p>
</template>
