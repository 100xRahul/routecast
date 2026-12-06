export type Inspection = { kind: 'checkpoint'; index: number } | { kind: 'stop'; index: number }

/** A run of checkpoints on the selected route that map and list highlight together. */
export interface MileSpan {
  startMile: number
  endMile: number
}
