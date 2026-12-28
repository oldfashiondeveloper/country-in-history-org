import { geoBounds, geoContains } from 'd3-geo'
import { readFile } from 'node:fs/promises'
import { loadBorders, type Border } from './borders-loader.ts'
import type { Battle } from '../src/model.ts'

// Only report the label on the reconstructed map. A point in a polygon
// cannot establish the belligerents, the outcome or even political control.
export async function mapLabels(events: Battle[]) {
  const labels = new Map<string, string>()
  const bounds = new WeakMap<Border['coordinates'], ReturnType<typeof geoBounds>>()
  const download = (file: string) => readFile('public/' + file)
  for (const [year, rows] of groupBy(events, (e) => e.year)) {
    const borders = await loadBorders(year, download)
    for (const e of rows) {
      for (const { coordinates, name } of borders) {
        const shape = { type: 'MultiPolygon' as const, coordinates }
        if (!bounds.has(coordinates)) bounds.set(coordinates, geoBounds(shape))
        const [[w, s], [east, n]] = bounds.get(coordinates)!
        if (e.lat < s || e.lat > n || (w <= east ? e.lon < w || e.lon > east : e.lon < w && e.lon > east))
          continue
        if (geoContains(shape, [e.lon, e.lat])) {
          labels.set(e.id, name)
          break
        }
      }
    }
  }
  return labels
}

export function related(events: Battle[]) {
  const result = new Map<string, Battle[]>()
  for (const group of groupBy(
    events.filter((e) => e.war),
    (e) => e.war,
  ).values()) {
    group.forEach((e, i) =>
      result.set(
        e.id,
        group.slice(Math.max(0, i - 3), i + 4).filter((other) => other !== e),
      ),
    )
  }
  return result
}

// Grid cells are only a candidate filter. Great-circle distance handles
// antimeridian crossings and prevents distant events sharing a latitude.
export function nearby(events: Battle[]) {
  const vectors = events.map((e) => {
    const lat = (e.lat * Math.PI) / 180,
      lon = (e.lon * Math.PI) / 180
    return { e, x: Math.cos(lat) * Math.cos(lon), y: Math.cos(lat) * Math.sin(lon), z: Math.sin(lat) }
  })
  const radius = 150 / 6371
  const cell = (n: number) => Math.floor(n / radius)
  const grid = groupBy(vectors, (p) => [cell(p.x), cell(p.y), cell(p.z)].join())
  const result = new Map<string, { event: Battle; km: number }[]>()
  for (const p of vectors) {
    const matches = []
    for (let x = cell(p.x) - 1; x <= cell(p.x) + 1; x++)
      for (let y = cell(p.y) - 1; y <= cell(p.y) + 1; y++)
        for (let z = cell(p.z) - 1; z <= cell(p.z) + 1; z++) {
          for (const q of grid.get([x, y, z].join()) || []) {
            if (p === q) continue
            const chord = Math.sqrt((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2)
            if (chord <= radius) matches.push({ event: q.e, km: Math.round(12742 * Math.asin(chord / 2)) })
          }
        }
    matches.sort(
      (a, b) => a.km - b.km || Math.abs(a.event.year - p.e.year) - Math.abs(b.event.year - p.e.year),
    )
    result.set(p.e.id, matches.slice(0, 4))
  }
  return result
}
function groupBy<T, K>(items: T[], key: (item: T) => K) {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const k = key(item)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(item)
  }
  return groups
}

import type { Details } from '../src/event-details.ts'
import { readFileSync } from 'node:fs'

interface Facts {
  date?: string
  start?: string
  end?: string
  participants?: string[]
  sites?: string[]
}
const facts: Record<string, Facts> = JSON.parse(readFileSync('scripts/event-facts.json', 'utf8'))
const entities: Record<string, Record<string, string>> = JSON.parse(
  readFileSync('scripts/entity-labels.json', 'utf8'),
)

export function localizedDetails(code: string) {
  const date = new Intl.DateTimeFormat(code, { dateStyle: 'long', timeZone: 'UTC' })
  const list = new Intl.ListFormat(code, { type: 'unit' })
  const names = (ids: string[]) =>
    list.format([...new Set(ids.map((id) => entities[id][code] || entities[id].en))])
  const results: Record<string, Details> = {}
  for (const [id, record] of Object.entries(facts)) {
    const item: Details = {}
    if (record.date) item.eventDate = date.format(new Date(record.date))
    if (record.start) item.eventStart = date.format(new Date(record.start))
    if (record.end) item.eventEnd = date.format(new Date(record.end))
    if (record.sites) item.sites = names(record.sites)
    if (record.participants) item.participants = names(record.participants)
    if (Object.keys(item).length) results[id] = item
  }
  return results
}
