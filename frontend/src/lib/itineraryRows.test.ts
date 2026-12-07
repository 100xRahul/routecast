import { describe, expect, it } from 'vitest'

import type { Checkpoint } from '../api/types'
import { itineraryRows } from './itineraryRows'
import type { Stretch } from './stretches'

const CHICAGO = 'America/Chicago'

function stretch(index: number, levelIndex: number, etaUtc: string): Stretch {
  const checkpoint = { index, eta_utc: etaUtc, timezone: CHICAGO } as Checkpoint
  return { kind: 'stretch', levelIndex, checkpoints: [checkpoint], listed: [checkpoint] } as Stretch
}

const base = {
  departureIso: '2026-12-07T12:00:00Z',
  originZone: CHICAGO,
  onlyHighOrWorse: false,
  inspectedIndex: null,
}

describe('itineraryRows', () => {
  it('adds a day header where the local date changes', () => {
    const rows = itineraryRows(
      [stretch(0, 0, '2026-12-07T20:00:00Z'), stretch(1, 2, '2026-12-08T13:00:00Z')],
      base,
    )
    expect(rows.map((row) => row.kind)).toEqual(['item', 'day', 'item'])
    expect(rows[1]).toMatchObject({ label: 'Tuesday, Dec 8' })
  })

  it('dates a row by the checkpoints it lists, not by one that straddles a stop and is reached after it', () => {
    const straddler = { index: 1, eta_utc: '2026-12-08T13:00:00Z', timezone: CHICAGO } as Checkpoint
    const beforeStop = { ...stretch(0, 1, '2026-12-07T20:00:00Z'), checkpoints: [straddler], listed: [] }
    const rows = itineraryRows([beforeStop], base)
    expect(rows.map((row) => row.kind)).toEqual(['item'])
  })

  it('keeps only High or worse when filtering, but never hides the inspected checkpoint', () => {
    const items = [
      stretch(0, 0, '2026-12-07T20:00:00Z'),
      stretch(1, 1, '2026-12-07T21:00:00Z'),
      stretch(2, 3, '2026-12-07T22:00:00Z'),
    ]
    expect(itineraryRows(items, { ...base, onlyHighOrWorse: true })).toHaveLength(1)
    expect(itineraryRows(items, { ...base, onlyHighOrWorse: true, inspectedIndex: 1 })).toHaveLength(2)
  })
})
