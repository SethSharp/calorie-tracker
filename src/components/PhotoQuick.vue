<script setup lang="ts">
import { Camera, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { daysBetween, formatAgo, formatDay } from '../lib/date'
import { db, isLive } from '../lib/db'
import { addPhoto, removePhoto } from '../lib/photos'
import PhotoImage from './PhotoImage.vue'

const props = defineProps<{ date: string }>()

const photos = useLiveQuery(() => db.photos.where('date').equals(props.date).filter(isLive).sortBy('updatedAt'), [], () => props.date)

// How long it's been, for the days it's overdue
const last = useLiveQuery(() => db.photos.where('date').below(props.date).reverse().filter(isLive).first(), undefined, () => props.date)
const hint = computed(() => {
  if (photos.value.length) return ''

  return last.value ? `last ${formatAgo(daysBetween(last.value.date, props.date))}` : 'none yet'
})

const saving = ref(false)
const failed = ref(false)

async function add(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  saving.value = true
  failed.value = false

  try {
    await addPhoto(props.date, file)
  } catch (error) {
    console.error(error)
    failed.value = true
  } finally {
    saving.value = false
    // Otherwise picking the same file again fires no change event
    input.value = ''
  }
}

function remove(id: string) {
  if (confirm('Delete this photo? It only exists on this device.')) removePhoto(id)
}
</script>

<template>
  <section class="rounded-2xl bg-surface p-4">
    <div class="flex items-center gap-3">
      <Camera class="size-5 shrink-0 text-accent" />
      <span class="flex-1 text-sm">Progress photo <span v-if="hint" class="text-muted">{{ hint }}</span></span>
      <!-- No `capture`, so iOS offers both the camera and the photo library -->
      <label class="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-bg" :class="{ 'opacity-40': saving }">
        {{ saving ? 'Saving' : 'Add' }}
        <input type="file" accept="image/*" class="sr-only" :disabled="saving" @change="add" />
      </label>
    </div>

    <p v-if="failed" class="mt-2 text-sm text-danger" role="alert">That photo couldn't be saved. Try again, or pick a different one.</p>

    <ul v-if="photos.length" class="mt-3 grid grid-cols-3 gap-2">
      <li v-for="photo in photos" :key="photo.id" class="relative">
        <PhotoImage :id="photo.id" :alt="`Progress photo, ${formatDay(date)}`" class="aspect-[3/4] w-full rounded-lg" />
        <button class="absolute top-1 right-1 rounded-full bg-bg/80 p-1.5" aria-label="Delete photo" @click="remove(photo.id)">
          <X class="size-4" />
        </button>
      </li>
    </ul>
  </section>
</template>
