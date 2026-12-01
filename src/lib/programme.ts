import { db, type Exercise, type Routine } from './db'

type ExerciseSeed = [key: string, name: string, flags?: Pick<Exercise, 'perSide' | 'bodyweight'>]
type ItemSeed = [exercise: string, sets: number, repMin: number, repMax: number]

const EXERCISES: ExerciseSeed[] = [
  ['hack-squat', 'Hack squat'],
  ['vertical-chest-press', 'Vertical chest press'],
  ['incline-dumbbell-press', 'Incline dumbbell press'],
  ['single-leg-press', 'Single-leg leg press', { perSide: true }],
  ['cable-lateral-raise', 'Cable lateral raise'],
  ['incline-dumbbell-curl', 'Incline dumbbell curl'],
  ['leg-raise', 'Lying or captain\'s chair leg raise', { bodyweight: true }],
  ['romanian-deadlift', 'Romanian deadlift'],
  ['lat-pulldown', 'Plate-loaded lat pulldown'],
  ['angled-row', 'Angled chest-supported row'],
  ['lying-hamstring-curl', 'Lying hamstring curl'],
  ['reverse-pec-deck', 'Reverse pec deck'],
  ['rope-pushdown', 'Rope triceps pushdown'],
  ['standing-calf-raise', 'Standing calf raise'],
  ['leg-press', 'Leg press, feet low'],
  ['incline-machine-press', 'Incline machine or Smith press'],
  ['walking-lunge', 'Walking lunges', { perSide: true }],
  ['pec-fly', 'Pec deck or cable fly'],
  ['lateral-raise', 'Dumbbell or machine lateral raise'],
  ['preacher-curl', 'Preacher or cable curl'],
  ['hanging-leg-raise', 'Hanging leg raise', { bodyweight: true }],
  ['single-arm-lat-pulldown', 'Single-arm lat pulldown', { perSide: true }],
  ['back-extension', '45-degree back extension'],
  ['cable-row', 'Chest-supported or seated cable row'],
  ['seated-calf-raise', 'Seated calf raise'],
  ['overhead-triceps-extension', 'Overhead cable triceps extension'],
  ['face-pull', 'Face pull'],
]

// In rotation order: front and back of the body alternate, each twice with different exercises
const ROUTINES: [key: string, name: string, items: ItemSeed[]][] = [
  [
    'anterior-1',
    'Anterior 1',
    [
      ['hack-squat', 3, 6, 10],
      ['vertical-chest-press', 3, 6, 10],
      ['incline-dumbbell-press', 3, 8, 12],
      ['single-leg-press', 2, 10, 12],
      ['cable-lateral-raise', 3, 12, 15],
      ['incline-dumbbell-curl', 3, 10, 12],
      ['leg-raise', 3, 10, 15],
    ],
  ],
  [
    'posterior-1',
    'Posterior 1',
    [
      ['romanian-deadlift', 3, 6, 10],
      ['lat-pulldown', 3, 8, 12],
      ['angled-row', 3, 8, 12],
      ['lying-hamstring-curl', 3, 10, 12],
      ['reverse-pec-deck', 3, 12, 15],
      ['rope-pushdown', 3, 10, 12],
      ['standing-calf-raise', 3, 10, 15],
    ],
  ],
  [
    'anterior-2',
    'Anterior 2',
    [
      ['leg-press', 3, 8, 12],
      ['incline-machine-press', 3, 6, 10],
      ['walking-lunge', 2, 10, 10],
      ['pec-fly', 3, 10, 15],
      ['lateral-raise', 3, 12, 20],
      ['preacher-curl', 3, 10, 12],
      ['hanging-leg-raise', 3, 8, 15],
    ],
  ],
  [
    'posterior-2',
    'Posterior 2',
    [
      ['single-arm-lat-pulldown', 3, 8, 12],
      ['back-extension', 3, 8, 12],
      ['cable-row', 3, 8, 12],
      ['lying-hamstring-curl', 3, 10, 12],
      ['seated-calf-raise', 3, 10, 15],
      ['overhead-triceps-extension', 3, 10, 12],
      ['face-pull', 2, 15, 20],
    ],
  ],
]

const exerciseId = (key: string) => `exercise-${key}`

// Seeds the default programme once. Counting deleted rows too means a programme that was cleared out
// on purpose stays cleared, and the fixed ids mean running it twice can't double anything
export function ensureProgramme() {
  return db.transaction('rw', db.exercises, db.routines, async () => {
    if ((await db.routines.count()) || (await db.exercises.count())) return

    const now = Date.now()

    await db.exercises.bulkPut(EXERCISES.map(([key, name, flags]): Exercise => ({ id: exerciseId(key), name, ...flags, updatedAt: now })))
    await db.routines.bulkPut(
      ROUTINES.map(
        ([key, name, items], order): Routine => ({
          id: `routine-${key}`,
          name,
          order,
          items: items.map(([exercise, sets, repMin, repMax]) => ({ exerciseId: exerciseId(exercise), sets, repMin, repMax })),
          updatedAt: now,
        }),
      ),
    )
  })
}
