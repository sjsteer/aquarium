import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { End, Fish } from '../types'
import {
  FISH_COLORS,
  background,
  bubbleLayer,
  bubblesShown,
  emptySign,
  fishLayer,
  isGone,
  isStuck,
  tankSize,
} from './draw'
import { allow, ask, close, finish, finishStep, prune, settle, start, step } from './fish'
import { LEAST_ROWS } from './tank'
import type { TankProps } from './tank'

// `rows`: what a terminal gives it above the prompt, where it would get a third.
const PANE = { id: 'aquarium', title: 'Aquarium', rows: 24 }
const tank = atom({ plugin: 'aquarium', key: 'tank' } as const, [], { shape: 'tank-3' })
const opened = atom({ plugin: 'aquarium', key: 'opened' } as const, '')

// Hooking `tool.run` or `tool.call` for a tool turns off some of Claude Code's
// own handling of it, such as moving a slow web fetch to the background. So only
// these are heard there; the rest are freed by their result or by their batch.
const PROMPT_TOOLS = ['Bash', 'Edit', 'Write', 'NotebookEdit'] as const
// How a subagent hands its report back: its end already says so.
const HANDBACK = 'SubagentHandback'

const STATES = {
  waiting: { label: '● Waiting on you', color: '#f5a524' },
  circling: { label: '↻ Going in circles', color: '#f4637f' },
  working: { label: '› Working', color: undefined },
  finished: { label: '✓ Finished', color: undefined },
  stopped: { label: '■ Stopped', color: undefined },
  crashed: { label: '✕ Crashed', color: undefined },
} as const
// The rows' order too: stuck ones first.
const ORDER = Object.keys(STATES)
const inOrder = (list: Fish[]) =>
  [...list].sort((a, b) => ORDER.indexOf(a.mode) - ORDER.indexOf(b.mode) || a.startedAt - b.startedAt)

const TEXT_TANK_ROWS = 14
// What a terminal's tank leaves to the rows at the least: one subagent, and the name of the next.
const LEAST_LIST_ROWS = 3
const BAND_ROWS = 3

// All fish share one value, and `update` gives up after a number of tries when
// others keep writing it. So the changes wait in line, or a burst would lose some.
let last: Promise<unknown> = Promise.resolve()
// The status line on screen. A reload may leave one behind, so it starts as one that never matches.
let shown: string | undefined = ''
function changeTank($: EngineInterface, fn: (list: Fish[], now: number) => Fish[]) {
  const mine = last.then(async () => {
    const now = await $.clock.now()
    const status = statusOf(await update($, tank, list => settle(fn(list, now), now)))
    if (status !== shown) $.ui.status((shown = status))
  })
  last = mine.catch(() => {})
  return mine
}

/** The stuck fish in words, seen even while the pane is closed; nothing when none are. */
function statusOf(list: Fish[]) {
  const count = (mode: Fish['mode']) => list.filter(fish => fish.mode === mode).length
  const [waiting, circling] = [count('waiting'), count('circling')]
  return (
    [waiting && `${waiting} waiting on you`, circling && `${circling} going in circles`].filter(Boolean).join(' · ') ||
    undefined
  )
}

/** Changes one fish. The main loop and agents with no fish are ignored. */
async function change($: EngineInterface, id: string | undefined, fn: (fish: Fish, now: number) => Fish) {
  if (!id) return
  // Its fish may still be waiting in line.
  await last
  if (!(await read($, tank)).some(fish => fish.id === id)) return
  await changeTank($, (list, now) => list.map(fish => (fish.id === id ? fn(fish, now) : fish)))
}

/**
 * Adds every running subagent that has no fish yet, and ends those that died unheard.
 * With `awake`, adds only that one: it has just begun a turn, whatever the list still
 * says of it. The list may be behind on the others too, and their own events tell.
 */
async function catchUp($: EngineInterface, awake?: string) {
  const agents = (await $.agent.list()).filter(agent => !awake || agent.id === awake)
  await changeTank($, (list, now) => {
    for (const { id, teammateId, description, type, parentId, startTime, status, taskStatus } of agents) {
      const how =
        !awake && ({ completed: 'finished', failed: 'crashed', killed: 'stopped' } as Record<string, End>)[taskStatus]
      if (how) list = list.map(fish => (fish.id === id ? finish(fish, how, '', now) : fish))
      // A teammate between turns is `idle`, and one in a terminal of its own goes by its
      // address and is never heard: neither gets a fish unless it wakes here.
      else if (!list.some(fish => fish.id === id) && (awake || (status !== 'idle' && id !== teammateId))) {
        list = start(
          list,
          { id, name: description || type, isChild: !!parentId, startedAt: awake ? now : startTime },
          now,
        )
      }
    }
    return list
  })
}

/** What a tool answered, as text, without the timings that differ on every run. */
function outputOf(response: unknown) {
  if (typeof response === 'string') return response
  const { stdout, stderr } = (response ?? {}) as { stdout?: unknown; stderr?: unknown }
  if (typeof stdout === 'string') return [stderr, stdout].filter(Boolean).join('\n')
  return JSON.stringify(response, (key, value) => (/duration/i.test(key) ? undefined : value)) ?? ''
}

function duration(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

export const register: Register = on => {
  // An agent may run on another machine or in a terminal of its own, where nothing
  // tells when it ends. So it gets a fish only once its loop is heard here: its
  // spawn, which has its name, and its first turn come in either order.
  const unheard = new Map<string, { name: string; isChild: boolean }>()
  const heard = new Set<string>()

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'aquarium', description: 'Show this session’s subagents as fish' })
    void $.ui.open(PANE)
    await catchUp($)
    // Drops old rows and popped bubbles, and keeps "running for" fresh.
    $.clock.every(5000, async () => {
      if ((await read($, tank)).length) await changeTank($, prune)
    })

    return next(e)
  })

  on('command.run', { command: 'aquarium' }, async $ => {
    await $.ui.open(PANE)

    return { text: 'Aquarium opened.' }
  })

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    const id = spawned.agentId
    const who = { name: e.description || e.subagentType, isChild: !!e.parentAgentId }
    if (id && !heard.has(id)) unheard.set(id, who)
    else if (id) await changeTank($, (list, now) => start(list, { id, ...who, startedAt: now }, now))

    return spawned
  })

  on('turn.start', async ($, e, next) => {
    const id = e.agentId
    if (id) {
      heard.add(id)
      const { name, isChild } = (await read($, tank)).find(fish => fish.id === id) ?? unheard.get(id) ?? {}
      if (name) await changeTank($, (list, now) => start(list, { id, name, isChild: !!isChild, startedAt: now }, now))
      else await catchUp($, id)
    }

    return next(e)
  })

  on('tool.check', async ($, e, next) => {
    const id = e.tool_use_id
    if (id && e.tool !== HANDBACK) await change($, e.agentId, (fish, now) => step(fish, id, e.tool, e.input, now))

    return next(e)
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    await change($, e.agent_id, fish => ask(fish, e.tool_name, e.tool_input))

    return next(e)
  })

  // Allowed: heard before a long command ends.
  on('tool.run', { tool: PROMPT_TOOLS }, async ($, e, next) => {
    await change($, e.agentId, fish => allow(fish, e.tool_use_id))

    return next(e)
  })

  // Denied: nothing else reports it.
  on('tool.call', { tool: PROMPT_TOOLS }, async ($, e, next) => {
    try {
      return await next(e)
    } finally {
      await change($, e.agentId, fish => close(fish, e.tool_use_id))
    }
  })

  on('classic.PostToolUse', async ($, e, next) => {
    const { tool_use_id: id, tool_name: tool, tool_input: input } = e
    const output = outputOf(e.tool_response)
    if (tool !== HANDBACK) {
      await change($, e.agent_id, (fish, now) => finishStep(fish, { id, tool, input, isFailed: false, output }, now))
    }

    return next(e)
  })

  on('classic.PostToolUseFailure', async ($, e, next) => {
    const { tool_use_id: id, tool_name: tool, tool_input: input, error: output } = e
    if (tool !== HANDBACK) {
      await change($, e.agent_id, (fish, now) =>
        e.is_interrupt ? close(fish, id) : finishStep(fish, { id, tool, input, isFailed: true, output }, now),
      )
    }

    return next(e)
  })

  // Every call of the batch has settled: frees a fish whose request for any other tool was denied.
  on('classic.PostToolBatch', async ($, e, next) => {
    await change($, e.agent_id, fish => close(fish))

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    // Should its spawn settle only now, it gets no fish that nothing would end.
    if (e.agentId) heard.delete(e.agentId)
    const how = e.reason === 'answer' ? 'finished' : e.reason === 'aborted' ? 'stopped' : 'crashed'
    await change($, e.agentId, (fish, now) => finish(fish, how, how === 'finished' ? e.answer : '', now))

    return next(e)
  })

  // A terminal often has no room for the pane, so while that is not on screen the
  // stuck ones are named right above the prompt.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.hasSurvey) return next(e)
    const stuck = inOrder((await read($, tank)).filter(isStuck))
    if (!stuck.length || (await $.ui.panes()).some(pane => pane.id === PANE.id && pane.isShown)) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const more = stuck.length - BAND_ROWS

    return (
      <Box flexDirection="column">
        {stuck.slice(0, BAND_ROWS).map(fish => (
          <Text wrap="truncate-end">
            <Text color={STATES[fish.mode].color} weight="semibold">
              {STATES[fish.mode].label}
            </Text>
            {`  ${fish.name}  `}
            <Text dimColor>{fish.sign}</Text>
          </Text>
        ))}
        {more > 0 && <Text dimColor>{`+${more} more: /aquarium`}</Text>}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE.id }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const list = await read($, tank)
    const openId = await read($, opened)
    const now = await $.clock.now()
    const rows = inOrder(list)

    return (
      <Box flexDirection="column" gap="sm">
        {drawTank()}
        {rows.map(fish => {
          const { label, color } = STATES[fish.mode]
          const latest = fish.sign || (fish.bubbles.at(-1)?.text ?? '')
          return (
            <Box flexDirection="column">
              <Button
                key={fish.id}
                plain
                label={`${label.slice(2)}: ${fish.name}. ${latest}`}
                onPress={() => update($, opened, id => (id === fish.id ? '' : fish.id))}
              >
                <Box flexDirection="column">
                  <Box flexDirection="row" gap="sm">
                    <Text color={color} dimColor={!color} weight="semibold" wrap="truncate-end">
                      {label}
                    </Text>
                    <Text weight="medium" wrap="truncate-end">
                      {fish.name}
                    </Text>
                  </Box>
                  <Text dimColor wrap="truncate-end">
                    {latest}
                  </Text>
                </Box>
              </Button>
              {openId === fish.id && (
                <Box flexDirection="column" paddingLeft="md" paddingBottom="sm">
                  <Text dimColor>
                    {fish.end
                      ? `Ran for ${duration(fish.end.at - fish.startedAt)}`
                      : `Running for ${duration(now - fish.startedAt)}`}
                  </Text>
                  {fish.bubbles.map(one => (
                    <Text>{one.text}</Text>
                  ))}
                </Box>
              )}
            </Box>
          )
        })}
      </Box>
    )

    function drawTank() {
      if (e.surface === 'terminal') {
        const { Client } = $.ui.resolve(e)
        const { bodyRows } = e.props.scroll
        const props: TankProps = {
          columns: e.props.bodyColumns,
          // Half of the pane where that is enough, as the rows matter more.
          rows: Math.max(LEAST_ROWS, Math.min(TEXT_TANK_ROWS, Math.floor(bodyRows / 2))),
          fish: rows
            .filter(fish => !isGone(fish, now))
            .map(({ mode, name, sign, lane, isChild, isSmall }) => {
              const color = STATES[mode].color ?? FISH_COLORS[lane % FISH_COLORS.length] ?? ''
              return { mode, name, sign, lane, isChild, isSmall, color }
            }),
        }
        return (
          <Box flexDirection="column">
            {bodyRows >= LEAST_ROWS + LEAST_LIST_ROWS && (props.fish.length > 0 || e.props.placement !== 'inline') && (
              // Its own key when empty, as an instance starts moving only once. Above the
              // prompt an empty tank would only take room.
              <Client key={props.fish.length ? 'tank' : 'empty'} module="./tank.tsx" props={props} />
            )}
            {!list.some(fish => !fish.end) && <Text dimColor>No subagents running</Text>}
          </Box>
        )
      }
      const { Svg } = $.ui.resolve(e)
      const size = tankSize(e.props.bodyColumns)
      // One slot per lane in each group, empty or not: a surface tells layers
      // apart by their order, and one that changes place is loaded again.
      const lanes = Array.from({ length: 1 + Math.max(-1, ...list.map(fish => fish.lane)) }, (_, lane) =>
        list.find(fish => fish.lane === lane),
      )
      const layer = (source: string, alt: string) => (
        <Box position="absolute" top={0} left={0} right={0}>
          {source && <Svg source={source} alt={alt} />}
        </Box>
      )
      const group = (children: JSX.Element[]) => (
        <Box position="absolute" top={0} left={0} right={0}>
          {children}
        </Box>
      )

      return (
        <Box position="relative" overflow="hidden">
          <Svg source={background(size)} alt="Aquarium" />
          {layer(list.some(fish => !fish.end) ? '' : emptySign(size), 'No subagents running')}
          {group(
            lanes.map(fish =>
              layer(fish && !isStuck(fish) && !isGone(fish, now) ? fishLayer(fish, size) : '', fish?.name ?? ''),
            ),
          )}
          {group(
            lanes.flatMap(fish => {
              const [even, odd] = fish ? bubblesShown(fish, now) : []
              return [even, odd].map(one => layer(fish && one ? bubbleLayer(fish, one, size) : '', one?.text ?? ''))
            }),
          )}
          {group(
            lanes.map(fish =>
              layer(fish && isStuck(fish) ? fishLayer(fish, size) : '', fish ? `${fish.name} ${fish.sign}` : ''),
            ),
          )}
        </Box>
      )
    }
  })
}
