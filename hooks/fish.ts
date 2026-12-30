// The rules: what each event does to the fish. No drawing and no `$` here.
import type { Bubble, DoneStep, End, Fish, Mode, OpenStep } from '../types'

const ROW_STAYS_MS = 60_000
/** Every bubble rises this far in this time, at one speed, so two never close in on each other. */
export const BUBBLE = { ms: 7000, rise: 72, gap: 24 }

const VERBS: Record<string, [verb: string, argument: string]> = {
  Bash: ['run', 'command'],
  Edit: ['edit', 'file_path'],
  Write: ['write', 'file_path'],
  NotebookEdit: ['edit', 'notebook_path'],
  Read: ['read', 'file_path'],
  Grep: ['search for', 'pattern'],
  Glob: ['find', 'pattern'],
  WebFetch: ['fetch', 'url'],
  WebSearch: ['search for', 'query'],
  Agent: ['start', 'description'],
  Skill: ['use', 'skill'],
}

const linesOf = (text: string) =>
  text
    // Colour codes, then every control character and half letter: one refuses the whole pane.
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .split(/[\r\n]+/)
    .map(line => line.replace(/[^\x20-\x7e\xa0-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]+/gu, ' ').trim())
    .filter(Boolean)
export const firstLine = (text: string) => linesOf(text)[0] ?? ''
export const lastLine = (text: string) => linesOf(text).at(-1) ?? ''

export const cut = (text: string, max: number) => {
  const letters = [...text]
  return letters.length > max ? `${letters.slice(0, max - 1).join('')}…` : text
}

/** A call in words. `key` is equal for two calls exactly when they are the same step. */
export function describe(tool: string, input: unknown) {
  const args = (input ?? {}) as Record<string, unknown>
  const [verb, argument] = VERBS[tool] ?? ['use', '']
  // What matters is the first command that runs, not a comment or a `cd` before it.
  const said = String(args[argument] ?? '')
  const main = tool === 'Bash' ? said.replace(/^(\s*#.*\n|\s*cd [^\n;&|$`]+(&&|;|\n)|\s*\\\n)+/, '') : said
  let thing = firstLine(main) || firstLine(said) || tool.replace(/^mcp__(.+?)__(.+)/, '$2 ($1)')
  if (argument.endsWith('_path')) thing = thing.split('/').at(-1) || thing
  if (argument === 'url') thing = thing.replace(/^https?:\/\/(www\.)?/, '')
  thing = cut(thing, 300)

  return {
    // Claude words a command's description anew on each try, so only the command counts.
    // Hashed, as the input may be a whole file and the session's state has a size limit.
    key: `${tool} ${hash(JSON.stringify(tool === 'Bash' ? args.command : args) ?? '')}`,
    what: tool === 'Bash' ? thing : `${verb} ${thing}`,
    want: `wants to ${verb} \`${thing}\``,
  }
}

export type Loop = { what: string; count: number; isFailed: boolean }

/** What a fish is going in circles on, by its last 10 finished steps. */
export function circling(done: DoneStep[]): Loop | undefined {
  for (const [i, step] of [...done.entries()].reverse()) {
    if (!step.isFailed || done.slice(i + 1).some(later => later.key === step.key)) continue
    const count = done.filter(one => one.key === step.key && one.isFailed).length
    if (count >= 3) return { what: step.what, count, isFailed: true }
  }

  const last = done.at(-1)
  if (!last) return
  const other = [...done].reverse().findIndex(one => one.key !== last.key || one.outcome !== last.outcome)
  const count = other < 0 ? done.length : other
  if (count >= 3) return { what: last.what, count, isFailed: false }
}

/** Why a stuck fish is stuck, as its sign says it. */
function signOf(fish: Fish, mode: Mode) {
  if (mode === 'waiting') return fish.open.find(step => step.isWaiting)?.want ?? ''
  const loop = mode === 'circling' ? circling(fish.done) : undefined
  // Cut here, so that a row has room for the reason after it.
  return loop ? `\`${cut(loop.what, 40)}\` ${loop.isFailed ? 'failed' : 'repeated'} ×${loop.count}` : ''
}

const lowestFree = (taken: number[]) => {
  let n = 0
  while (taken.includes(n)) n++
  return n
}

const modeOf = (fish: Fish): Mode =>
  fish.end?.how ?? (fish.open.some(step => step.isWaiting) ? 'waiting' : circling(fish.done) ? 'circling' : 'working')

/**
 * Run after every change: gives each fish its mode, sign, size and spot. A fish whose
 * stance did not change keeps every value it is drawn from, so its layer stays put.
 */
export function settle(tank: Fish[], now: number): Fish[] {
  const live = tank.filter(fish => !fish.end)
  // Two limits, so that one fish coming and going does not resize the tank each time.
  const isSmall = live.length > (live.some(fish => fish.isSmall) ? 8 : 12)
  const moves = (fish: Fish) => modeOf(fish) !== fish.mode
  const taken = tank.filter(fish => !moves(fish)).map(fish => ({ mode: fish.mode, spot: fish.spot }))

  return tank.map(fish => {
    const mode = modeOf(fish)
    const sign = signOf(fish, mode)
    // One that is leaving keeps its size: drawn again, it would leave a second time.
    const size = fish.end ? fish.isSmall : isSmall
    if (!moves(fish) && fish.sign === sign) {
      if (fish.isSmall === size) return fish
      // A stuck fish looks the same in any crowd, so it is not drawn again.
      if (sign) return { ...fish, isSmall: size }
    }
    const spot = moves(fish) ? lowestFree(taken.filter(one => one.mode === mode).map(one => one.spot)) : fish.spot
    taken.push({ mode, spot })
    const was = { mode: fish.mode, since: fish.since, spot: fish.spot }
    return { ...fish, isSmall: size, sign, mode, spot, was, since: now }
  })
}

function bubble(fish: Fish, text: string, now: number): Bubble[] {
  if (!text) return fish.bubbles
  const before = fish.bubbles.at(-1)
  const id = (before?.id ?? -1) + 1
  // Where the one before is now, below the usual start; at most two are shown.
  const below = before ? before.drop - ((now - before.at) * BUBBLE.rise) / BUBBLE.ms : -BUBBLE.gap
  const drop = Math.abs(below) < BUBBLE.gap ? below + BUBBLE.gap : 0
  const { mode, since, spot, was } = fish
  return [...fish.bubbles, { id, at: now, text: cut(text, 500), from: { mode, since, spot, was }, drop }].slice(-12)
}

export type Start = { id: string; name: string; isChild: boolean; startedAt: number }

/** Adds a subagent, or brings a finished one back as the same fish. `settle` decides its size. */
export function start(tank: Fish[], one: Start, now: number): Fish[] {
  if (tank.some(fish => fish.id === one.id)) {
    return tank.map(fish =>
      fish.id === one.id && fish.end
        ? { ...fish, end: undefined, isSmall: false, startedAt: now, open: [], done: [] }
        : fish,
    )
  }
  const stance = { mode: 'working', since: now, spot: 0 } as const
  const lane = lowestFree(tank.map(fish => fish.lane))
  const name = firstLine(one.name)
  return [
    ...tank,
    { ...one, ...stance, name, was: stance, lane, sign: '', isSmall: false, open: [], done: [], bubbles: [] },
  ]
}

export function step(fish: Fish, id: string, tool: string, input: unknown, now: number): Fish {
  if (fish.open.some(one => one.id === id)) return fish
  const { key, what, want } = describe(tool, input)
  const open: OpenStep[] = [...fish.open, { id, key, want, isWaiting: false }]
  return { ...fish, open, bubbles: bubble(fish, what, now) }
}

/** A permission request names no step, so it is matched by tool and input. */
export function ask(fish: Fish, tool: string, input: unknown): Fish {
  const { key, want } = describe(tool, input)
  const match = fish.open.find(one => one.key === key && !one.isWaiting)
  return {
    ...fish,
    open: match
      ? fish.open.map(one => (one === match ? { ...one, isWaiting: true } : one))
      : [...fish.open, { id: `asked ${key}`, key, want, isWaiting: true }],
  }
}

export const allow = (fish: Fish, id: string): Fish => ({
  ...fish,
  open: fish.open.map(one => (one.id === id ? { ...one, isWaiting: false } : one)),
})

/** A step settled, whatever became of it; with no id, all of them did. */
export const close = (fish: Fish, id?: string): Fish => ({
  ...fish,
  open: id === undefined ? [] : fish.open.filter(one => one.id !== id),
})

export type Result = { id: string; tool: string; input: unknown; isFailed: boolean; output: string }

export function finishStep(fish: Fish, { id, tool, input, isFailed, output }: Result, now: number): Fish {
  const { key, what } = describe(tool, input)
  const said = isFailed ? `Failed: ${lastLine(output) || what}` : tool === 'Bash' ? lastLine(output) : ''
  return {
    ...close(fish, id),
    done: [...fish.done, { key, what, isFailed, outcome: `${isFailed} ${hash(output)}` }].slice(-10),
    bubbles: bubble(fish, said, now),
  }
}

/** Tells long texts apart without keeping them in the session's state. */
function hash(text: string) {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) | 0
  return `${text.length}.${h}`
}

export function finish(fish: Fish, how: End, report: string, now: number): Fish {
  if (fish.end) return fish
  const said = firstLine(report).replace(/^[#>*\-\s]+|\*\*/g, '')
  return { ...fish, end: { how, at: now }, open: [], bubbles: bubble(fish, said, now) }
}

export const prune = (tank: Fish[], now: number) => tank.filter(fish => !fish.end || now - fish.end.at < ROW_STAYS_MS)
