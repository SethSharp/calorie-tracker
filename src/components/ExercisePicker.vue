<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useLiveQuery } from '../composables/useLiveQuery'
import { db, isLive, newId } from '../lib/db'

const SEARCH_LIMIT = 6

// Finds an exercise by name, or adds a new one, for swapping into or adding to a day's session
const props = defineProps<{
  placeholder: string
  // Already in the session, so not offered
  exclude: string[]
}>()

const emit = defineEmits<{
  pick: [exerciseId: string]
  cancel: []
}>()

const search = ref('')
const input = useTemplateRef('input')

const exercises = useLiveQuery(() => db.exercises.filter(isLive).toArray(), [])

const term = computed(() => search.value.trim())

const matches = computed(() => {
  const lower = term.value.toLowerCase()

  if (!lower) return []

  // The exact name first, then names starting with it, then the rest
  const rank = (name: string) => (name === lower ? 0 : name.startsWith(lower) ? 1 : 2)

  return exercises.value
    .filter((exercise) => !props.exclude.includes(exercise.id) && exercise.name.toLowerCase().includes(lower))
    .sort((a, b) => rank(a.name.toLowerCase()) - rank(b.name.toLowerCase()) || a.name.localeCompare(b.name))
    .slice(0, SEARCH_LIMIT)
})

// Offered unless an exercise already has exactly this name
const isNew = computed(() => !!term.value && !exercises.value.some((exercise) => exercise.name.toLowerCase() === term.value.toLowerCase()))

// Typed, but every exercise of that name is already in the session
const alreadyIn = computed(() => !!term.value && !matches.value.length && !isNew.value)

// A second tap before the first is saved would add the exercise twice
let creating = false

async function create() {
  if (creating) return

  creating = true

  const id = newId()

  try {
    await db.exercises.add({ id, name: term.value, updatedAt: Date.now() })
  } catch (error) {
    creating = false
    throw error
  }

  emit('pick', id)
}

// Enter only acts when it's clear what was meant: the exact name, the only match, or a new name with
// nothing like it. Otherwise it's a tap on the list
function submit() {
  const exact = matches.value.find((exercise) => exercise.name.toLowerCase() === term.value.toLowerCase())
  const choice = exact ?? (matches.value.length === 1 ? matches.value[0] : undefined)

  if (choice) emit('pick', choice.id)
  else if (isNew.value && !matches.value.length) create()
}

const root = useTemplateRef('root')

// Up to the top of the screen, so the results have room below it, clear of the nav and the keyboard.
// Again once results show, since at the bottom of the page there's only room to scroll once they do
const reveal = () => root.value?.scrollIntoView({ block: 'start', behavior: 'smooth' })

onMounted(() => {
  input.value?.focus({ preventScroll: true })
  reveal()
})

watch(
  () => matches.value.length + Number(isNew.value),
  async (count, before) => {
    if (!count || before) return

    await nextTick()
    reveal()
  },
)
</script>

<template>
  <div ref="root" class="scroll-mt-4">
    <div class="flex items-center gap-2">
      <input ref="input" v-model="search" type="search" :placeholder class="min-w-0 flex-1" @keydown.enter.prevent="submit" @keydown.esc="emit('cancel')" />
      <button type="button" class="shrink-0 px-1 text-sm text-muted" @click="emit('cancel')">Cancel</button>
    </div>

    <ul v-if="matches.length || isNew" class="mt-1 divide-y divide-border rounded-lg border border-border">
      <li v-for="exercise in matches" :key="exercise.id">
        <button type="button" class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm" @click="emit('pick', exercise.id)">
          <span class="min-w-0 truncate">{{ exercise.name }}</span>
          <Plus class="size-4 shrink-0 text-accent" />
        </button>
      </li>
      <li v-if="isNew">
        <button type="button" class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm" @click="create">
          <span class="min-w-0 truncate">Add "{{ term }}" as a new exercise</span>
          <Plus class="size-4 shrink-0 text-accent" />
        </button>
      </li>
    </ul>
    <p v-else-if="alreadyIn" class="mt-2 text-sm text-muted">Already in today's session.</p>
  </div>
</template>
