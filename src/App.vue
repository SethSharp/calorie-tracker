<script setup lang="ts">
import { Apple, House, Scale, Settings } from 'lucide-vue-next'
import { useRegisterSW } from 'virtual:pwa-register/vue'

const { needRefresh, updateServiceWorker } = useRegisterSW()

const tabs = [
  { to: '/', label: 'Today', icon: House },
  { to: '/foods', label: 'Foods', icon: Apple },
  { to: '/weight', label: 'Weight', icon: Scale },
  { to: '/settings', label: 'Settings', icon: Settings },
]
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-lg pt-[env(safe-area-inset-top)]">
    <main class="px-4 pt-4 pb-28">
      <RouterView />
    </main>

    <div
      v-if="needRefresh"
      class="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between rounded-xl bg-text px-4 py-3 text-sm text-bg shadow-lg"
    >
      New version ready
      <button class="font-semibold" @click="updateServiceWorker()">Reload</button>
    </div>

    <nav class="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div class="mx-auto flex max-w-lg">
        <RouterLink
          v-for="tab in tabs"
          :key="tab.to"
          :to="tab.to"
          class="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-xs text-muted"
          exact-active-class="text-accent!"
        >
          <component :is="tab.icon" class="size-5" />
          {{ tab.label }}
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
