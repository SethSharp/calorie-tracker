<script setup lang="ts">
import { ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Plus } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { computed } from 'vue'
import { useToday } from '../composables/useToday'
import { useTrain } from '../composables/useTrain'
import { db, isLive } from '../lib/db'
import { byOrder, toggleTrainDay, trainDaysOn } from '../lib/train'

// Monday first. The numbers are JavaScript weekdays, Sunday being 0
const WEEK = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
]

const router = useRouter()
const today = useToday()
const { routines, schedule } = useTrain()

const trainDays = computed(() => trainDaysOn(schedule.value, today.value))

// Moves a session one place, then renumbers the lot so the order has no gaps or ties. Read inside the
// transaction, so a second quick tap works from where the first left it
function move(id: string, by: number) {
  return db.transaction('rw', db.routines, async () => {
    const order = (await db.routines.filter(isLive).toArray()).sort(byOrder)
    const index = order.findIndex((routine) => routine.id === id)
    const target = index + by

    if (index < 0 || target < 0 || target >= order.length) return

    order.splice(target, 0, ...order.splice(index, 1))

    const now = Date.now()

    await Promise.all(order.map((routine, position) => (routine.order === position ? undefined : db.routines.update(routine.id, { order: position, updatedAt: now }))))
  })
}
</script>

<template>
  <header class="mb-4 flex items-center gap-2">
    <button class="-ml-2 p-2" aria-label="Back" @click="router.back()">
      <ArrowLeft class="size-5" />
    </button>
    <h1 class="text-lg font-semibold">Programme</h1>
  </header>

  <section class="mb-3 rounded-2xl bg-surface p-4">
    <h2 class="font-medium">Training days</h2>
    <p class="mb-3 text-xs text-muted">A training day with nothing logged shows as missed. Changes apply from today, so past weeks stay as they were.</p>

    <div class="grid grid-cols-7 gap-1">
      <button
        v-for="option in WEEK"
        :key="option.day"
        class="rounded-lg border py-2 text-xs"
        :class="trainDays.includes(option.day) ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted'"
        :aria-pressed="trainDays.includes(option.day)"
        @click="toggleTrainDay(option.day, today)"
      >
        {{ option.label }}
      </button>
    </div>
  </section>

  <section class="rounded-2xl bg-surface p-4">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-medium">Sessions</h2>
      <RouterLink :to="{ name: 'routine-new' }" class="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-sm">
        <Plus class="size-4" /> Session
      </RouterLink>
    </div>
    <p class="text-xs text-muted">Done in this order, whichever day they land on. A missed day never skips one.</p>

    <ul v-if="routines.length" class="mt-1 divide-y divide-border">
      <li v-for="(routine, index) in routines" :key="routine.id" class="flex items-center gap-1 py-1">
        <button class="p-2 text-muted disabled:opacity-30" :disabled="!index" :aria-label="`Move ${routine.name} earlier`" @click="move(routine.id, -1)">
          <ArrowUp class="size-4" />
        </button>
        <button
          class="p-2 text-muted disabled:opacity-30"
          :disabled="index === routines.length - 1"
          :aria-label="`Move ${routine.name} later`"
          @click="move(routine.id, 1)"
        >
          <ArrowDown class="size-4" />
        </button>
        <RouterLink :to="{ name: 'routine-edit', params: { id: routine.id } }" class="flex min-w-0 flex-1 items-center justify-between gap-3 py-2 pl-1">
          <span class="min-w-0">
            <span class="block truncate">{{ routine.name }}</span>
            <span class="block text-xs text-muted">{{ routine.items.length }} exercise{{ routine.items.length === 1 ? '' : 's' }}</span>
          </span>
          <ChevronRight class="size-4 shrink-0 text-muted" />
        </RouterLink>
      </li>
    </ul>
    <p v-else class="mt-3 text-sm text-muted">No sessions yet.</p>
  </section>
</template>
