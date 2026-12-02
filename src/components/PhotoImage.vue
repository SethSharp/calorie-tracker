<script setup lang="ts">
import { shallowRef, watchEffect } from 'vue'
import { db } from '../lib/db'

const props = defineProps<{ id: string; alt: string }>()

const url = shallowRef<string>()

// Object URLs hold the image in memory until revoked, so each one is released when the photo changes
// or the component goes away
watchEffect(async (onCleanup) => {
  let created: string | undefined
  let stale = false

  onCleanup(() => {
    stale = true
    url.value = undefined
    if (created) URL.revokeObjectURL(created)
  })

  const stored = await db.photoData.get(props.id)

  if (stale || !stored) return

  created = URL.createObjectURL(new Blob([stored.data], { type: stored.type }))
  url.value = created
})
</script>

<template>
  <img v-if="url" :src="url" :alt loading="lazy" decoding="async" class="bg-bg object-cover" />
  <div v-else class="bg-bg" role="img" :aria-label="alt" />
</template>
