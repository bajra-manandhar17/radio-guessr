import { byCca2 } from '../data/countries'
import { guessableCca2 } from '../map/geo'

export interface Station {
  stationuuid: string
  name: string
  url_resolved: string
  countrycode: string
  geo_lat: number | null
  geo_long: number | null
  homepage: string
  favicon: string
  tags: string
  votes: number
}

interface ApiCountry {
  name: string
  iso_3166_1: string
  stationcount: number
}

const FALLBACK_SERVERS = [
  'https://de1.api.radio-browser.info',
  'https://de2.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
]

let serversPromise: Promise<string[]> | null = null

// Per API guidelines: discover servers and randomize the order we try them.
function getServers(): Promise<string[]> {
  if (!serversPromise) {
    serversPromise = fetch('https://all.api.radio-browser.info/json/servers', {
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
      .then((servers: { name: string }[]) => {
        const bases = [...new Set(servers.map((s) => `https://${s.name}`))]
        if (!bases.length) throw new Error('no servers')
        return shuffle(bases)
      })
      .catch(() => shuffle([...FALLBACK_SERVERS]))
  }
  return serversPromise
}

// Individual servers are often down or overloaded (503s), so fail over across
// the whole list instead of committing to one. Sticks with whichever worked last.
let preferred: string | null = null

async function api<T>(path: string): Promise<T> {
  const servers = await getServers()
  const order = preferred ? [preferred, ...servers.filter((s) => s !== preferred)] : servers
  let lastError: unknown = new Error('no radio-browser servers reachable')
  for (const base of order) {
    try {
      const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(8000) })
      if (!res.ok) throw new Error(`radio-browser ${res.status}`)
      const data = (await res.json()) as T
      preferred = base
      return data
    } catch (e) {
      lastError = e
      if (preferred === base) preferred = null
    }
  }
  throw lastError
}

let countryPool: Promise<string[]> | null = null

/** Alpha-2 codes of countries with enough HTTPS-reachable stations to play with. */
export function getCountryPool(): Promise<string[]> {
  if (!countryPool) {
    countryPool = api<ApiCountry[]>('/json/countries').then((cs) =>
      cs
        // Only countries the player can actually click on the map — keeps rounds fair.
        .filter((c) => c.stationcount >= 5 && byCca2.has(c.iso_3166_1) && guessableCca2.has(c.iso_3166_1))
        .map((c) => c.iso_3166_1),
    )
  }
  return countryPool
}

// Streams registered identically under many countries (spam/dupes) — being from
// "everywhere", they are unguessable and ruin rounds. Extend as more show up.
const BLOCKED_NAMES = [/abdul.{0,2}basit/i, /abdul.{0,2}samad/i, /عبد.{0,2}الباسط/]

// Community votes weed out junk/spam entries; low-vote stations are often dead
// or misregistered. Small countries may not have enough voted stations, so fall
// back to their top-voted ones rather than starving the round.
const MIN_VOTES = 10
const MIN_CANDIDATES = 4

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function fetchStations(cca2: string): Promise<Station[]> {
  const params = new URLSearchParams({
    countrycode: cca2,
    hidebroken: 'true',
    lastcheckok: '1',
    is_https: 'true',
    order: 'votes',
    reverse: 'true',
    limit: '50',
  })
  return api<Station[]>(`/json/stations/search?${params}`).then((stations) => {
    const clean = stations.filter((s) => !BLOCKED_NAMES.some((re) => re.test(s.name)))
    const voted = clean.filter((s) => s.votes >= MIN_VOTES)
    // `clean` is ordered by votes desc, so the fallback still prefers the most trusted.
    return shuffle(voted.length >= MIN_CANDIDATES ? voted : clean.slice(0, 10))
  })
}

/** API etiquette: register a click when a station is actually played. */
export function registerClick(stationuuid: string): void {
  api(`/json/url/${stationuuid}`).catch(() => {})
}
