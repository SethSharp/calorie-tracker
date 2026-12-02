import { computed, type Ref } from 'vue'
import { db, DEFAULT_MEASURE_DAY, isLive } from '../lib/db'
import { dueFrom } from '../lib/measure'
import { useLiveQuery } from './useLiveQuery'
import { useSettings } from './useSettings'

// Whether the waist and photo rows belong on `date`. They appear on the measure day and stay until
// done, so a missed Monday is still asked for on Tuesday, then keep out of the way for the rest of the week
export function useMeasureDue(date: Readonly<Ref<string>>) {
  const settings = useSettings()

  // The date of the latest of each, up to the day being looked at. Undefined until the first read lands,
  // so the rows don't flash up and vanish
  const latest = useLiveQuery(
    async () => ({
      waist: (await db.waists.where('date').belowOrEqual(date.value).reverse().filter(isLive).first())?.date,
      photo: (await db.photos.where('date').belowOrEqual(date.value).reverse().filter(isLive).first())?.date,
    }),
    undefined,
    date,
  )

  const from = computed(() => dueFrom(date.value, settings.value.measureDay ?? DEFAULT_MEASURE_DAY))

  // Also shown on the day it was done, so it can be corrected or added to
  const shown = (last?: string) => !last || last < from.value || last === date.value

  return {
    showWaist: computed(() => !!latest.value && shown(latest.value.waist)),
    showPhoto: computed(() => !!latest.value && shown(latest.value.photo)),
  }
}
