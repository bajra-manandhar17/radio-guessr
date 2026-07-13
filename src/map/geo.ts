import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import type { Feature, Geometry } from 'geojson'
import worldAtlas from 'world-atlas/countries-110m.json'
import { byCcn3 } from '../data/countries'
import type { LatLng } from '../game/scoring'

export const WIDTH = 960
export const HEIGHT = 500

const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
const countries = feature(topo, topo.objects.countries).features as Feature<
  Geometry,
  { name: string }
>[]

export const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], { type: 'Sphere' })
export const path = geoPath(projection)

export interface CountryShape {
  d: string
  cca2: string | null
  name: string
}

export const shapes: CountryShape[] = countries.map((f) => ({
  d: path(f) ?? '',
  cca2: byCcn3.get(String(f.id).padStart(3, '0'))?.cca2 ?? null,
  name: f.properties.name,
}))

/** Countries the player can actually click — station pool is limited to these for fairness. */
export const guessableCca2 = new Set(
  shapes.map((s) => s.cca2).filter((c): c is string => c != null),
)

export function project([lat, lng]: LatLng): [number, number] {
  return projection([lng, lat]) ?? [0, 0]
}
