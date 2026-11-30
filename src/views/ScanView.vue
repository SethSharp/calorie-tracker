<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toDateKey } from '../lib/date'
import { db, isLive, type Slot } from '../lib/db'
import { logFood, slotForNow } from '../lib/log'
import { detector } from '../lib/scanner'

const SCAN_INTERVAL_MS = 150

const route = useRoute()
const router = useRouter()

const video = ref<HTMLVideoElement>()
const error = ref('')
let stream: MediaStream | undefined
let timer: number | undefined

function stop() {
  window.clearTimeout(timer)
  stream?.getTracks().forEach((track) => track.stop())
  stream = undefined
}

async function onDetected(barcode: string) {
  stop()
  navigator.vibrate?.(50)

  // Opened from the tab bar there's no day or slot in the URL, so it's now
  const date = (route.query.date as string | undefined) ?? toDateKey()
  const slot = (route.query.slot as Slot | undefined) ?? slotForNow()
  const known = await db.foods.where('barcode').equals(barcode).filter(isLive).first()

  // Seen it before: one serving goes straight in, no network, and Add shows it ready to adjust
  if (known) {
    await logFood(known, date, slot)

    return router.replace({ name: 'add', query: { date, slot } })
  }

  // New: the food form looks it up on Open Food Facts for review before saving
  router.replace({ name: 'food-new', query: { return: 'add', date, slot, barcode } })
}

async function scan() {
  if (!video.value || !stream) return

  try {
    const [barcode] = await detector.detect(video.value)

    if (barcode) return onDetected(barcode.rawValue)
  } catch {
    // Frames before the video has data throw; keep going
  }

  timer = window.setTimeout(scan, SCAN_INTERVAL_MS)
}

onMounted(async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    })

    video.value!.srcObject = stream
    await video.value!.play()
    scan()
  } catch (e) {
    error.value =
      e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow it in Settings > Safari > Camera, then try again.'
        : 'No camera available.'
  }
})

onBeforeUnmount(stop)
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">Scan barcode</h1>
  </header>

  <p v-if="error" class="rounded-2xl bg-surface p-4 text-sm text-danger">{{ error }}</p>

  <div v-else class="relative overflow-hidden rounded-2xl bg-black">
    <video ref="video" class="aspect-[3/4] w-full object-cover" playsinline muted />
    <div class="pointer-events-none absolute inset-x-8 top-1/2 h-28 -translate-y-1/2 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" />
  </div>

  <p class="mt-3 text-center text-sm text-muted">Line the barcode up inside the frame.</p>

  <RouterLink
    :to="{ name: 'food-new', query: { return: 'add', date: route.query.date, slot: route.query.slot } }"
    class="mt-4 block text-center text-sm text-accent"
  >
    No barcode? Enter it manually
  </RouterLink>
</template>
