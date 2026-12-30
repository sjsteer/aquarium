export type End = 'finished' | 'stopped' | 'crashed'
export type Mode = 'working' | 'waiting' | 'circling' | End

/** A step that has started and not yet settled. */
export type OpenStep = { id: string; key: string; want: string; isWaiting: boolean }
/** A finished step. `outcome` tells two results of the same call apart. */
export type DoneStep = { key: string; what: string; isFailed: boolean; outcome: string }
export type Bubble = { id: number; at: number; text: string }
/** Where a fish is drawn: what it is doing, since when, and its place among the stuck. */
export type Stance = { mode: Mode; since: number; spot: number }

export type Fish = Stance & {
  id: string
  name: string
  isChild: boolean
  isSmall: boolean
  /** Fixed for the fish's life, so its layer never moves among the others. */
  lane: number
  was: Stance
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
