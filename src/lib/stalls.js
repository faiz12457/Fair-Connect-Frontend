// Pure stall/zone helpers shared by the store, the fair wizard and the stall pages.

export const STALL_LIMITS = { min: 4, max: 60 }
export const MAX_ZONES = 8
export const ZONE_LETTERS = 'ABCDEFGH'.split('')
export const ZONE_LABEL_LIMITS = { min: 2, max: 24 }
/** Select value meaning "create a new zone" in the Add stall slots form. */
export const NEW_ZONE = '__new__'

export const DEFAULT_ZONES = [
  { id: 'A', label: 'Entrance' },
  { id: 'B', label: 'Centre' },
  { id: 'C', label: 'Back wall' },
]

/** Zones for a fair; older fairs without `zones` fall back to the defaults. */
export const zonesFor = (fair) => (fair?.zones?.length ? fair.zones : DEFAULT_ZONES)

/** "Zone A · Entrance" */
export const zoneTitle = (zone) => (zone ? `Zone ${zone.id} · ${zone.label}` : '')

export const zoneById = (fair, id) => zonesFor(fair).find((z) => z.id === id) || null

/** Initial zone for stall `n` when a fair is first created (8 per zone, overflow in the last default zone). */
export const defaultZoneFor = (n) => (n <= 8 ? 'A' : n <= 16 ? 'B' : 'C')

export const maxStallNumber = (stalls) => stalls.reduce((m, st) => Math.max(m, st.number), 0)

/** The next `count` stall numbers after the current highest one. */
export function nextStallNumbers(stalls, count) {
  const start = maxStallNumber(stalls) + 1
  return Array.from({ length: Math.max(0, count) }, (_, i) => start + i)
}

/** The next unused zone letter (A–H), or null when every letter is taken. */
export function nextZoneId(zones) {
  const used = new Set(zones.map((z) => z.id))
  return ZONE_LETTERS.find((l) => !used.has(l)) || null
}

export const normalizeZoneLabel = (label) => (label || '').trim().replace(/\s+/g, ' ')

export const zoneLabelTaken = (zones, label) => {
  const l = normalizeZoneLabel(label).toLowerCase()
  return zones.some((z) => z.label.toLowerCase() === l)
}

/** "Stalls 25–30" / "Stall 25" */
export function stallRange(numbers) {
  if (!numbers.length) return ''
  if (numbers.length === 1) return `Stall ${numbers[0]}`
  return `Stalls ${numbers[0]}\u2013${numbers[numbers.length - 1]}`
}

export const emptyQr = () => ({ status: 'none', code: '', generatedAt: null })

export function makeStall(fairId, number, zone) {
  return { id: `${fairId}_s${number}`, fairId, number, zone, companyId: null, qr: emptyQr() }
}
