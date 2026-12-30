import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'aquarium',
  component: 'Pane',
  requestId: 'aquarium',
  props: {
    title: 'Aquarium',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const AGENT = { id: 'a1', description: 'Build login form', type: 'general-purpose' }
type Agent = typeof AGENT & {
  status?: string
  teammateId?: string
  taskStatus: string
  startTime: number
  parentId?: string
}

/** Stands for the engine: `said` collects each status line it is given. */
function engine(on: On, agents: Agent[] = [], said: (string | undefined)[] = []) {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'aquarium' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', (_, e) => {
    said.push(e.text)
    return { value: undefined }
  })
  on('agent.list', () => ({ value: agents as never }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('agent.spawn', () => ({ model: 'm', agentId: AGENT.id }))
  on('tool.check', () => ({ decision: 'allow' }))
  on('classic.PermissionRequest', () => ({}))
  on('classic.PostToolUse', () => ({}))
  on('classic.PostToolUseFailure', () => ({}))
  on('classic.PostToolBatch', () => ({}))
  return clock
}

const begin = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const spawnOnly = ($: Engine) =>
  $.agent.spawn({ prompt: 'Do it', description: AGENT.description, subagentType: AGENT.type } as never)
const firstTurn = ($: Engine) => $.turn.start({ agentId: AGENT.id, turnId: 't', text: 'Do it' })
const spawn = async ($: Engine) => {
  await spawnOnly($)
  await firstTurn($)
}
const complete = ($: Engine, reason: 'answer' | 'aborted' | 'error', answer = '') =>
  $.turn.complete({ agentId: AGENT.id, turnId: 't', reason, answer, isAborted: reason === 'aborted', durationMs: 1 })

const base = { agent_id: AGENT.id, tool_name: 'Bash' }
const push = { command: 'git push' }

/** The pane's rows, as each one's button is announced. */
async function rows($: Engine) {
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const labels = (await ui.findAll({ type: 'Button' })).map(one => String(one.props.label))
  await ui.unmount()
  return labels
}

test('a subagent from start to finish', async ($, on) => {
  const clock = engine(on)
  on('tool.call', () => ({ result: {} }))
  await begin($)
  expect(await rows($)).toEqual([])

  await spawn($)
  expect(await rows($)).toEqual(['Working: Build login form. '])

  await $.tool.call({ tool: 'Bash', command: 'npm test', agentId: AGENT.id } as never)
  expect(await rows($)).toEqual(['Working: Build login form. npm test'])

  const tool_response = { stdout: 'one\n12 passed\n', stderr: '' }
  await $.classic.PostToolUse({
    ...base,
    tool_use_id: 'x',
    tool_input: { command: 'npm test' },
    tool_response,
  } as never)
  expect(await rows($)).toEqual(['Working: Build login form. 12 passed'])

  await complete($, 'answer', '## The form is built\n\nDetails.')
  expect(await rows($)).toEqual(['Finished: Build login form. The form is built'])

  await clock.advance(55_000)
  expect((await rows($)).length).toBe(1)
  await clock.advance(10_000)
  expect(await rows($)).toEqual([])
})

test('waiting starts with the request, and ends when it is allowed', async ($, on) => {
  engine(on)
  let whileItRuns: string[] = []
  on('tool.run', async () => {
    whileItRuns = await rows($)
    return { result: {} }
  })
  await begin($)
  await spawn($)
  await $.tool.check({ tool: 'Bash', input: push, agentId: AGENT.id, tool_use_id: 'p' } as never)
  await $.classic.PermissionRequest({ ...base, tool_input: push } as never)
  expect(await rows($)).toEqual(['Waiting on you: Build login form. wants to run `git push`'])
  await $.tool.run({ tool: 'Bash', ...push, agentId: AGENT.id, tool_use_id: 'p' } as never)
  expect(whileItRuns).toEqual(['Working: Build login form. git push'])
})

test('waiting ends when it is denied', async ($, on) => {
  engine(on)
  let waiting: string[] = []
  on('tool.call', async () => {
    await $.classic.PermissionRequest({ ...base, tool_input: push } as never)
    waiting = await rows($)
    return { deny: 'no' }
  })
  await begin($)
  await spawn($)
  await $.tool.call({ tool: 'Bash', ...push, agentId: AGENT.id } as never)
  expect(waiting[0]?.startsWith('Waiting on you')).toBe(true)
  expect((await rows($))[0]?.startsWith('Working')).toBe(true)
})

test('a request for any other tool outlasts parallel steps and ends with its batch', async ($, on) => {
  engine(on)
  on('tool.call', () => ({ result: {} }))
  await begin($)
  await spawn($)
  const fetch = { tool_name: 'WebFetch', tool_input: { url: 'https://a.test' } }
  await $.classic.PermissionRequest({ ...base, ...fetch } as never)
  await $.tool.check({ tool: 'Read', input: { file_path: '/a' }, agentId: AGENT.id, tool_use_id: 'r' } as never)
  expect(await rows($)).toEqual(['Waiting on you: Build login form. wants to fetch `a.test`'])
  await $.classic.PostToolBatch({ agent_id: AGENT.id, tool_calls: [] } as never)
  expect((await rows($))[0]?.startsWith('Working')).toBe(true)
})

test('three failures make it dizzy, a pass frees it, a stop says so', async ($, on) => {
  engine(on)
  await begin($)
  await spawn($)
  const tool_input = { command: 'npm test' }
  for (const tool_use_id of ['1', '2', '3']) {
    await $.classic.PostToolUseFailure({ ...base, tool_use_id, tool_input, error: 'Exit code 1\n2 failed' } as never)
  }
  expect(await rows($)).toEqual(['Going in circles: Build login form. `npm test` failed ×3'])
  await $.classic.PostToolUse({ ...base, tool_use_id: '4', tool_input, tool_response: { stdout: 'ok' } } as never)
  expect(await rows($)).toEqual(['Working: Build login form. ok'])
  await complete($, 'aborted')
  expect(await rows($)).toEqual(['Stopped: Build login form. ok'])
})

test('the status line counts the stuck, is set only when it changes, and clears', async ($, on) => {
  const said: (string | undefined)[] = []
  const running = { ...AGENT, taskStatus: 'running', startTime: 1 }
  const clock = engine(on, [running, { ...running, id: 'b' }], said)
  await begin($)
  // Clears what a reload may have left.
  expect(said.splice(0)).toEqual([undefined])

  await $.classic.PermissionRequest({ ...base, tool_input: push } as never)
  for (const tool_use_id of ['1', '2', '3', '4']) {
    const failed = { ...base, agent_id: 'b', tool_use_id, tool_input: { command: 'npm test' }, error: 'Exit code 1' }
    await $.classic.PostToolUseFailure(failed as never)
  }
  await clock.advance(10_000)
  expect(said.splice(0)).toEqual(['1 waiting on you', '1 waiting on you · 1 going in circles'])

  await complete($, 'aborted')
  await $.turn.complete({ agentId: 'b', turnId: 't', reason: 'error', answer: '', isAborted: false, durationMs: 1 })
  await clock.advance(70_000)
  expect(await rows($)).toEqual([])
  expect(said).toEqual(['1 going in circles', undefined])
})

test('one already running gets a fish, and a resumed one keeps its own', async ($, on) => {
  engine(on, [
    { ...AGENT, taskStatus: 'running', startTime: 1 },
    { ...AGENT, id: 'old', taskStatus: 'completed', startTime: 1 },
  ])
  await begin($)
  expect(await rows($)).toEqual(['Working: Build login form. '])
  await complete($, 'answer', 'Done')
  await $.turn.start({ agentId: AGENT.id, turnId: 'u', text: 'More' })
  expect(await rows($)).toEqual(['Working: Build login form. Done'])
})

test('an idle teammate, and one resumed after its row is gone, get a fish as they wake', async ($, on) => {
  const old = { ...AGENT, id: 'old', description: 'Old task', taskStatus: 'completed', startTime: 1 }
  engine(on, [{ ...AGENT, status: 'idle', taskStatus: 'running', startTime: 1 }, old])
  await begin($)
  expect(await rows($)).toEqual([])
  await $.turn.start({ agentId: AGENT.id, turnId: 'u', text: 'Wake up' })
  expect(await rows($)).toEqual(['Working: Build login form. '])
  await $.turn.start({ agentId: 'old', turnId: 'v', text: 'More' })
  expect((await rows($)).length).toBe(2)
})

test('one that just finished stays so while the list still has it running', async ($, on) => {
  engine(on, [{ ...AGENT, taskStatus: 'running', startTime: 1 }])
  await begin($)
  await complete($, 'answer', 'Done')
  await $.turn.start({ agentId: 'other', turnId: 'o', text: '' })
  expect(await rows($)).toEqual(['Finished: Build login form. Done'])
})

test('a burst from 30 subagents loses nothing', async ($, on) => {
  const ids = Array.from({ length: 30 }, (_, i) => `b${i}`)
  engine(
    on,
    ids.map(id => ({ ...AGENT, id, taskStatus: 'running', startTime: 1 })),
  )
  await begin($)
  const tool_response = { stdout: 'ok' }
  await Promise.all(
    ids.flatMap(agent_id => [
      $.classic.PostToolUse({
        ...base,
        agent_id,
        tool_use_id: '1',
        tool_input: { command: 'a' },
        tool_response,
      } as never),
      $.classic.PermissionRequest({ ...base, agent_id, tool_input: push } as never),
      $.classic.PostToolUse({
        ...base,
        agent_id,
        tool_use_id: '2',
        tool_input: { command: 'b' },
        tool_response,
      } as never),
    ]),
  )
  expect((await rows($)).filter(row => row.startsWith('Waiting on you')).length).toBe(30)
})

test('the main loop, unknown agents and the handback draw nothing', async ($, on) => {
  engine(on)
  await begin($)
  await $.tool.check({ tool: 'Bash', input: push, tool_use_id: 'm' } as never)
  await $.classic.PermissionRequest({ ...base, agent_id: 'compaction', tool_input: push } as never)
  await $.turn.start({ agentId: 'compaction', turnId: 'c', text: '' })
  expect(await rows($)).toEqual([])
  await spawn($)
  await $.tool.check({ tool: 'SubagentHandback', input: {}, agentId: AGENT.id, tool_use_id: 'h' } as never)
  expect(await rows($)).toEqual(['Working: Build login form. '])
})

test('a subagent gets a fish once its loop is heard here, before or after its spawn settles', async ($, on) => {
  engine(on)
  await begin($)
  await spawnOnly($)
  expect(await rows($)).toEqual([])
  await firstTurn($)
  expect(await rows($)).toEqual(['Working: Build login form. '])
})

test('the same with the turn heard first', async ($, on) => {
  engine(on)
  await begin($)
  await firstTurn($)
  expect(await rows($)).toEqual([])
  await spawnOnly($)
  expect(await rows($)).toEqual(['Working: Build login form. '])
})

test('one that ends before its spawn settles leaves no fish behind', async ($, on) => {
  engine(on)
  await begin($)
  await firstTurn($)
  await complete($, 'answer', 'Done')
  await spawnOnly($)
  expect(await rows($)).toEqual([])
  await $.turn.start({ agentId: AGENT.id, turnId: 'u', text: 'More' })
  expect(await rows($)).toEqual(['Working: Build login form. '])
})

test('one that ends while its fish is still being added is not left working', async ($, on) => {
  engine(on)
  let ended: Promise<unknown> | undefined
  on('state.set', async (beneath, e, next) => {
    if (!ended && JSON.stringify(e).includes(AGENT.description)) {
      ended = complete($, 'error')
      // Time for that end to look for its fish, before the write that adds it lands.
      for (let i = 0; i < 20; i++) await beneath.clock.now()
    }
    return next(e)
  })
  await begin($)
  await firstTurn($)
  await spawnOnly($)
  await ended
  expect(await rows($)).toEqual(['Crashed: Build login form. '])
})

test('one that starts does not end another that the list wrongly calls completed', async ($, on) => {
  const agents: Agent[] = []
  engine(on, agents)
  await begin($)
  await spawn($)
  // The list is behind on the first one, which works, when a second one is heard.
  agents.push({ ...AGENT, taskStatus: 'completed', startTime: 1 })
  agents.push({ ...AGENT, id: 'b', description: 'Update docs', taskStatus: 'running', startTime: 1 })
  await $.turn.start({ agentId: 'b', turnId: 'u', text: 'Do it' })
  await $.classic.PermissionRequest({ ...base, tool_input: push } as never)
  expect(await rows($)).toEqual(['Waiting on you: Build login form. wants to run `git push`', 'Working: Update docs. '])
})

test('a teammate in a terminal of its own gets no fish', async ($, on) => {
  engine(on, [
    { ...AGENT, id: 'scout@team', teammateId: 'scout@team', status: 'running', taskStatus: 'running', startTime: 1 },
  ])
  await begin($)
  expect(await rows($)).toEqual([])
})

test('pressing a row opens its bubbles in full, on every surface', async ($, on) => {
  const clock = engine(on)
  await begin($)
  await spawn($)
  const command = `echo ${'long '.repeat(20)}end`
  await $.tool.check({ tool: 'Bash', input: { command }, agentId: AGENT.id, tool_use_id: 'l' } as never)
  await clock.advance(65_000)
  for (const surface of ['desktop', 'vscode', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Running for/ })).toBe(undefined)
    await ui.press({ key: AGENT.id })
    expect((await ui.find({ type: 'Text', text: /Running for/ }))?.text).toBe('Running for 1m 5s')
    expect((await ui.findAll({ type: 'Text', text: /long end$/ })).length).toBe(2)
    await ui.press({ key: AGENT.id })
    await ui.unmount()
  }
})

const BAND = {
  plugin: 'aquarium',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 10,
    bodyColumns: 75,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('a terminal names the stuck above the prompt while the pane is not on screen', async ($, on) => {
  const running = { ...AGENT, taskStatus: 'running', startTime: 1 }
  engine(on, [running, ...['b', 'c', 'd', 'e'].map(id => ({ ...running, id, description: `Agent ${id}` }))])
  let isShown = false
  on('ui.panes', () => ({ value: [{ id: 'aquarium', title: '', isShown, isFocused: false, isPlaced: isShown }] }))
  const lines = async (surface: 'terminal' | 'desktop' = 'terminal') => {
    const ui = await $.ui.mount({ ...BAND, surface })
    const texts = (await ui.findAll({ type: 'Text' })).map(one => one.text)
    await ui.unmount()
    return texts.filter(text => /  |more/.test(text))
  }
  await begin($)
  expect(await lines()).toEqual([])

  await $.classic.PermissionRequest({ ...base, tool_input: push } as never)
  expect(await lines()).toEqual(['● Waiting on you  Build login form  wants to run `git push`'])
  expect(await lines('desktop')).toEqual([])

  for (const agent_id of ['b', 'c', 'd', 'e']) {
    await $.classic.PermissionRequest({ ...base, agent_id, tool_input: push } as never)
  }
  const all = await lines()
  expect(all.length).toBe(4)
  expect(all.at(-1)).toBe('+2 more: /aquarium')

  isShown = true
  expect(await lines()).toEqual([])
})

test('the terminal tank swims, holds still on request, and gives way to the rows', async ($, on) => {
  const running = { ...AGENT, taskStatus: 'running', startTime: 1 }
  engine(on, [running, { ...running, id: 'b', description: 'Update docs' }])
  await begin($)
  await $.classic.PermissionRequest({ ...base, tool_input: push } as never)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const lefts = async (body: RegExp) =>
    (await ui.findAll({ type: 'Box', in: 'tank' }))
      .filter(one => body.test(one.text) && 'left' in one.props)
      .map(one => one.props.left)
  expect((await ui.findAll({ type: 'Text', text: /^><\(\(\(o>$/, in: 'tank' })).length).toBe(1)
  expect((await ui.findAll({ type: 'Text', text: /^wants to run `git push`$/, in: 'tank' })).length).toBe(1)

  const swims = /^<'\)\)\)><$/
  const [before] = await lefts(swims)
  await ui.advance(1000)
  const [after] = await lefts(swims)
  expect(after).toBe(Number(before) - 5)
  await ui.setMotionReduced(true)
  await ui.advance(1000)
  expect(await lefts(swims)).toEqual([after])
  await ui.unmount()

  const low = (bodyRows: number) =>
    $.ui.mount({ ...PANE, props: { ...PANE.props, scroll: { offset: 0, bodyRows } }, surface: 'terminal' })
  const compact = await low(11)
  expect((await compact.find({ type: 'Box', in: 'tank' }))?.props.height).toBe(8)
  await compact.unmount()
  const rowsOnly = await low(10)
  expect(await rowsOnly.find({ type: 'Client' })).toBe(undefined)
  expect((await rowsOnly.findAll({ type: 'Button' })).length).toBe(2)
  await rowsOnly.unmount()
})

test('an empty terminal tank is drawn beside the chat, not above the prompt', async ($, on) => {
  engine(on)
  await begin($)
  for (const placement of ['dock', 'inline'] as const) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement }, surface: 'terminal' })
    expect(!!(await ui.find({ type: 'Client' }))).toBe(placement === 'dock')
    expect(await ui.find({ type: 'Text', text: 'No subagents running' })).toBeDefined()
    await ui.unmount()
  }
})

test('no two fish of a terminal tank swim in the same place', async ($, on) => {
  const running = { ...AGENT, taskStatus: 'running', startTime: 1 }
  engine(
    on,
    Array.from({ length: 16 }, (_, i) => ({ ...running, id: `f${i}` })),
  )
  await begin($)
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 71 }, surface: 'terminal' })
  const fish = (await ui.findAll({ type: 'Box', in: 'tank' })).filter(one => /^(><>|<><)$/.test(one.text))
  expect(fish.length).toBe(16)
  expect(new Set(fish.map(({ props }) => `${props.left} ${props.top}`)).size).toBe(16)
  await ui.unmount()
})
