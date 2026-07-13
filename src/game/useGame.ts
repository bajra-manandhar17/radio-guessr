import { useCallback, useRef, useState } from 'react'
import { fetchStations, getCountryPool, type Station } from '../api/radioBrowser'
import { byCca2 } from '../data/countries'
import { haversineKm, scoreForGuess, type LatLng } from './scoring'

export const TOTAL_ROUNDS = 5

export type Phase = 'idle' | 'loading' | 'playing' | 'result' | 'finished'

export interface Round {
  station: Station
  /** Where the station actually is: its geo coords, else its country centroid. */
  actual: LatLng
}

export interface Outcome {
  round: Round
  guessCca2: string
  distanceKm: number
  points: number
}

function stationLocation(station: Station): LatLng {
  if (station.geo_lat != null && station.geo_long != null) {
    return [station.geo_lat, station.geo_long]
  }
  return byCca2.get(station.countrycode)!.latlng
}

/** Probe whether a stream URL is actually playable (no user gesture needed to buffer). */
function probe(url: string, timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio()
    const done = (ok: boolean) => {
      audio.removeAttribute('src')
      audio.load()
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => done(false), timeoutMs)
    audio.addEventListener('canplay', () => done(true), { once: true })
    audio.addEventListener('error', () => done(false), { once: true })
    audio.preload = 'auto'
    audio.src = url
    audio.load()
  })
}

async function pickRound(): Promise<Round> {
  const pool = await getCountryPool()
  // Try up to 6 random countries before giving up.
  for (let attempt = 0; attempt < 6; attempt++) {
    const cca2 = pool[Math.floor(Math.random() * pool.length)]
    let stations: Station[]
    try {
      stations = await fetchStations(cca2)
    } catch {
      continue
    }
    for (const station of stations.slice(0, 4)) {
      if (!station.url_resolved?.startsWith('https://')) continue
      if (await probe(station.url_resolved)) {
        return { station, actual: stationLocation(station) }
      }
    }
  }
  throw new Error('Could not find a playable station — check your connection.')
}

export function useGame() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [roundNumber, setRoundNumber] = useState(0) // 1-based
  const [round, setRound] = useState<Round | null>(null)
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const [error, setError] = useState<string | null>(null)
  const nextRoundRef = useRef<Promise<Round> | null>(null)

  const loadRound = useCallback(async (num: number) => {
    setPhase('loading')
    setError(null)
    try {
      const r = await (nextRoundRef.current ?? pickRound())
      nextRoundRef.current = null
      setRound(r)
      setRoundNumber(num)
      setPhase('playing')
      // Prefetch the next round while the player listens.
      if (num < TOTAL_ROUNDS) {
        nextRoundRef.current = pickRound().catch(() => {
          nextRoundRef.current = null
          return pickRound()
        })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('idle')
    }
  }, [])

  const start = useCallback(() => {
    setOutcomes([])
    nextRoundRef.current = null
    void loadRound(1)
  }, [loadRound])

  const guess = useCallback(
    (guessCca2: string) => {
      if (!round) return
      const guessed = byCca2.get(guessCca2)
      if (!guessed) return
      const correct = guessCca2 === round.station.countrycode
      const distanceKm = correct ? 0 : haversineKm(guessed.latlng, round.actual)
      const points = scoreForGuess(distanceKm, correct)
      setOutcomes((prev) => [...prev, { round, guessCca2, distanceKm, points }])
      setPhase('result')
    },
    [round],
  )

  const next = useCallback(() => {
    if (roundNumber >= TOTAL_ROUNDS) {
      setPhase('finished')
    } else {
      void loadRound(roundNumber + 1)
    }
  }, [roundNumber, loadRound])

  const totalScore = outcomes.reduce((sum, o) => sum + o.points, 0)

  return { phase, roundNumber, round, outcomes, totalScore, error, start, guess, next }
}
