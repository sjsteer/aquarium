export type End = 'finished' | 'stopped' | 'crashed'
export type Mode = 'working' | 'waiting' | 'circling' | End

/** A step that has started and not yet settled. */
export type OpenStep = { id: string; key: string; want: string; isWaiting: boolean }
/** A finished step. `outcome` tells two results of the same call apart. */
export type DoneStep = { key: string; what: string; isFailed: boolean; outcome: string }
/** What a fish is doing, since when, and its place among the stuck. */
export type Stance = { mode: Mode; since: number; spot: number }
/** Where a fish is drawn: its stance, and the one it is gliding over from. */
export type Place = Stance & { was: Stance }
/**
 * `from` is kept because the fish may have moved on while the bubble still rises.
 * `drop` is how far below its usual start it begins, clear of the bubble before it.
 */
export type Bubble = { id: number; at: number; text: string; from: Place; drop: number }

export type Fish = Place & {
  id: string
  name: string
  isChild: boolean
  isSmall: boolean
  /** Fixed for the fish's life, so its layer never moves among the others. */
  lane: number
  /** Why it is stuck, in words; empty when it is not. */
  sign: string
  startedAt: number
  end?: { how: End; at: number }
  open: OpenStep[]
  done: DoneStep[]
  bubbles: Bubble[]
}

declare module 'claude-code' {
  interface PluginState {
    aquarium: { tank: Shaped<Fish[]>; opened: string }
  }
}
