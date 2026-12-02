import { db, newId, tombstone } from './db'

// Plenty to compare a physique by, at about 300 KB a photo instead of the camera's 3 MB or more
const MAX_EDGE = 1600
const QUALITY = 0.82
const TYPE = 'image/jpeg'

// Drawn through an <img>, which applies the phone's rotation for us
async function shrink(file: Blob) {
  const url = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')

  try {
    const image = new Image()
    image.src = url
    await image.decode()

    const ratio = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.round(image.naturalWidth * ratio)
    canvas.height = Math.round(image.naturalHeight * ratio)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, TYPE, QUALITY))

    if (!blob) throw new Error('The image could not be encoded')

    return { data: await blob.arrayBuffer(), width: canvas.width, height: canvas.height }
  } finally {
    // Safari holds on to a canvas's memory until it's sized to nothing
    canvas.width = canvas.height = 0
    URL.revokeObjectURL(url)
  }
}

export async function addPhoto(date: string, file: Blob) {
  const { data, width, height } = await shrink(file)
  const id = newId()

  await db.transaction('rw', db.photos, db.photoData, async () => {
    await db.photoData.put({ id, type: TYPE, data })
    await db.photos.put({ id, date, width, height, bytes: data.byteLength, updatedAt: Date.now() })
  })
}

// The row stays as a tombstone so the delete can sync. The image goes straight away to free the space
export function removePhoto(id: string) {
  return db.transaction('rw', db.photos, db.photoData, async () => {
    await db.photos.update(id, tombstone())
    await db.photoData.delete(id)
  })
}
