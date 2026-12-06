export const SNAP = { peek: 1, half: 2, full: 3 } as const
export type SnapName = keyof typeof SNAP

export interface SnapRequest {
  name: SnapName
  nonce: number
}
