export type LatLng = [number, number] // [lat, lng]

const R = 6371 // earth radius km

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[0] - a[0])
  const dLng = toRad(b[1] - a[1])
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

export const MAX_POINTS = 5000

export function scoreForGuess(distanceKm: number, correctCountry: boolean): number {
  if (correctCountry) return MAX_POINTS
  return Math.round(MAX_POINTS * Math.exp(-distanceKm / 2000))
}
