import { readonly, ref } from 'vue'
import { toDateKey } from '../lib/date'

// One shared "today" that rolls over. A home-screen app is resumed, not reopened, so a date read once at
// setup would still say yesterday the next morning and log breakfast to the wrong day
const today = ref(toDateKey())

function refresh() {
  const now = toDateKey()

  if (now !== today.value) today.value = now
}

document.addEventListener('visibilitychange', refresh)
window.addEventListener('focus', refresh)
window.setInterval(refresh, 60_000)

export const useToday = () => readonly(today)
