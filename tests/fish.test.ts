import { describe as group, expect, test } from 'claude-code/testing'

import { background, bubbleLayer, bubblesShown, emptySign, fishLayer, tankSize } from '../hooks/draw'
import { allow, ask, circling, describe, finish, finishStep, settle, start, step } from '../hooks/fish'
import type { Fish } from '../types'

const swim = (count: number) => {
  let tank: Fish[] = []
  for (let i = 0; i < count; i++) {
    tank = settle(start(tank, { id: `a${i}`, name: `Task ${i}`, isChild: false, startedAt: 0 }, i), i)
  }
  return tank
}
const run = (fish: Fish, command: string, isFailed: boolean, output = 'same') =>
  finishStep(fish, { id: 'x', tool: 'Bash', input: { command }, isFailed, output }, 0)
const after = (...steps: [command: string, isFailed: boolean, output?: string][]) =>
  circling(steps.reduce((fish, one) => run(fish, ...one), swim(1)[0]!).done)

group('going in circles', () => {
  test('the same step failing three times counts, with other steps between', () => {
    expect(after(['npm test', true], ['edit', false], ['npm test', true], ['edit 2', false])).toBe(undefined)
    expect(after(['npm test', true], ['a', false], ['npm test', true], ['b', false], ['npm test', true])).toEqual({
      what: 'npm test',
      count: 3,
      isFailed: true,
    })
  })

  test('it ends when that step passes, or when its failures are ten steps old', () => {
    const failed: [string, boolean][] = [
      ['npm test', true],
      ['npm test', true],
      ['npm test', true],
    ]
    expect(after(...failed, ['npm test', false])).toBe(undefined)
    expect(after(...failed, ...Array.from({ length: 7 }, (_, i): [string, boolean] => [`${i}`, false]))?.count).toBe(3)
    expect(after(...failed, ...Array.from({ length: 8 }, (_, i): [string, boolean] => [`${i}`, false]))).toBe(undefined)
  })

  test('the last three steps being one call with one outcome counts', () => {
    expect(after(['ls', false], ['ls', false])).toBe(undefined)
    expect(after(['ls', false], ['ls', false], ['ls', false])).toEqual({ what: 'ls', count: 3, isFailed: false })
    expect(after(['ls', false], ['ls', false], ['ls', false], ['pwd', false])).toBe(undefined)
    expect(after(['ls', false, '1'], ['ls', false, '2'], ['ls', false, '3'])).toBe(undefined)
  })

  test('three different edits to one file do not count', () => {
    let fish = swim(1)[0]!
    for (const new_string of ['a', 'b', 'c']) {
      const input = { file_path: '/x/foo.ts', old_string: '', new_string }
      fish = finishStep(fish, { id: 'x', tool: 'Edit', input, isFailed: false, output: 'ok' }, 0)
    }
    expect(circling(fish.done)).toBe(undefined)
  })

  test('a command is the same step whatever its description says', () => {
    expect(describe('Bash', { command: 'ls', description: 'List' }).key).toBe(describe('Bash', { command: 'ls' }).key)
  })

  test('a command is shown by what it runs, not by a comment or a cd before it', () => {
    expect(describe('Bash', { command: '# Clean up\n\n# the build\nrm -rf build\nls' }).what).toBe('rm -rf build')
    expect(describe('Bash', { command: 'cd "/Users/me/My App" && npm test' }).what).toBe('npm test')
    expect(describe('Bash', { command: '# Test\ncd /a; cd b\nnpm test' }).what).toBe('npm test')
    expect(describe('Bash', { command: 'cd "$DIR" && npm test' }).what).toBe('cd "$DIR" && npm test')
    expect(describe('Bash', { command: 'cd /a && \\\n  npm test' }).what).toBe('npm test')
    for (const command of ['# only this', 'cd /only/this', 'cd /only/this\n']) {
      expect(describe('Bash', { command }).what).toBe(command.trim())
    }
  })
})

test('a step does not keep the file it writes', () => {
  const input = { file_path: '/x/big.ts', content: 'x'.repeat(100_000) }
  const fish = finishStep(swim(1)[0]!, { id: 'x', tool: 'Write', input, isFailed: false, output: input.content }, 0)
  const command = 'y'.repeat(100_000)
  const asked = ask(step(fish, 's', 'Bash', { command }, 0), 'Bash', { command })
  expect(JSON.stringify(settle([asked], 0)).length < 5000).toBe(true)
})

test('a fish that is leaving is not drawn again when the crowd thins', () => {
  const crowd = swim(13)
  const left = settle(
    crowd.map((fish, i) => (i ? fish : finish(fish, 'finished', '', 50))),
    50,
  )
  const thin = settle(
    left.map((fish, i) => (i > 7 ? finish(fish, 'finished', '', 60) : fish)),
    60,
  )
  expect([left[0]?.isSmall, thin[1]?.isSmall]).toEqual([true, false])
  expect(thin[0]).toEqual(left[0])
})

test('fish shrink at 13 and grow back at 8, whatever those that left looked like', () => {
  const sizes = (tank: Fish[]) => [...new Set(tank.filter(fish => !fish.end).map(fish => fish.isSmall))]
  const end = (tank: Fish[], from: number) =>
    settle(
      tank.map((fish, i) => (i < from ? fish : finish(fish, 'finished', '', 50))),
      50,
    )
  const add = (tank: Fish[], id: string) => settle(start(tank, { id, name: id, isChild: false, startedAt: 60 }, 60), 60)
  const crowd = swim(13)
  expect([sizes(swim(12)), sizes(crowd), sizes(end(crowd, 9)), sizes(end(crowd, 8))]).toEqual([
    [false],
    [true],
    [true],
    [false],
  ])
  expect(sizes(add(end(crowd, 9), 'new'))).toEqual([true])
  expect(sizes(add(end(crowd, 8), 'new'))).toEqual([false])
  // The same for one that comes back.
  expect(sizes(add(end(crowd, 8), 'a12'))).toEqual([false])
})

test('a stuck fish is not drawn again when the crowd grows', () => {
  const size = tankSize(60)
  const tank = settle(
    swim(12).map((fish, i) => (i ? fish : ask(fish, 'Bash', { command: 'x' }))),
    50,
  )
  const crowd = settle(start(tank, { id: 'new', name: 'New', isChild: false, startedAt: 60 }, 60), 60)
  expect(crowd[1]?.isSmall).toBe(true)
  expect(fishLayer(crowd[0]!, size)).toBe(fishLayer(tank[0]!, size))
})

test('a sign begins with what tells one request from another', () => {
  expect(describe('WebFetch', { url: 'https://www.example.com/docs' }).want).toBe('wants to fetch `example.com/docs`')
  expect(describe('mcp__plugin_github__create_issue', {}).want).toBe('wants to use `create_issue (plugin_github)`')
})

test('a fish both waiting and circling shows as waiting', () => {
  let fish = swim(1)[0]!
  for (let i = 0; i < 3; i++) fish = run(fish, 'npm test', true)
  expect(settle([fish], 1)[0]?.mode).toBe('circling')
  fish = ask(step(fish, 's', 'Bash', { command: 'git push' }, 1), 'Bash', { command: 'git push' })
  const [shown] = settle([fish], 1)
  expect(shown?.mode).toBe('waiting')
  expect(shown?.sign).toBe('wants to run `git push`')
})

test('one fish getting stuck leaves every other layer as it was', () => {
  const size = tankSize(80)
  const tank = swim(6)
  const next = settle(
    tank.map(fish => (fish.id === 'a2' ? ask(fish, 'Bash', { command: 'x' }) : fish)),
    5000,
  )
  tank.forEach((fish, i) => {
    expect(fishLayer(next[i]!, size) === fishLayer(fish, size)).toBe(fish.id !== 'a2')
  })
})

test('a freed spot does not move the fish that are still stuck', () => {
  const asked = settle(
    swim(3).map(fish => ask(fish, 'Bash', { command: 'x' })),
    10,
  )
  expect(asked.map(fish => fish.spot)).toEqual([0, 1, 2])
  const freed = settle(
    asked.map(fish => (fish.id === 'a0' ? { ...fish, open: [] } : fish)),
    20,
  )
  expect(freed.slice(1)).toEqual(asked.slice(1))
})

test('waiting and dizzy fish share no place while one is free', () => {
  for (const columns of [30, 50, 100]) {
    const size = tankSize(columns)
    const room = Math.floor(size.width / 158) * 4
    const stuck = swim(room).map((fish, i) => {
      if (i % 3) return ask(fish, 'Bash', { command: 'x' })
      for (let n = 0; n < 3; n++) fish = run(fish, 'npm test', true)
      return fish
    })
    const places = settle(stuck, 10).map(fish => /<g transform="translate\([^)]+\)/.exec(fishLayer(fish, size))![0])
    expect(new Set(places).size).toBe(room)
  }
})

test('a sign that changes does not send its fish gliding in again', () => {
  let [fish] = swim(1)
  for (let i = 0; i < 3; i++) fish = run(fish!, 'npm test', true)
  const [dizzy] = settle([fish!], 100)
  const [dizzier] = settle([run(dizzy!, 'npm test', true)], 9000)
  expect(dizzier?.sign).toBe('`npm test` failed ×4')
  expect(fishLayer(dizzier!, tankSize(60)).includes('from{transform:translate(0px,0px)}')).toBe(true)
})

test('a sign says what is wrong however long the command is', () => {
  const size = tankSize(60)
  const command = 'npx vitest run src/components/login-form.test.ts --coverage'
  let [fish] = swim(1)
  for (let i = 0; i < 3; i++) fish = run(fish!, command, true)
  const [dizzy] = settle([fish!], 1)
  expect(dizzy?.sign).toBe('`npx vitest run src/components/login-for…` failed ×3')
  expect(fishLayer(dizzy!, size).includes('>npx vitest run s… failed ×3<')).toBe(true)
  const [hooked] = settle([ask(fish!, 'Bash', { command })], 1)
  expect(fishLayer(hooked!, size).includes('>wants to run npx vitest ru…<')).toBe(true)
})

test('two bubbles of one fish never cover each other, however quickly they follow', () => {
  let [fish] = swim(1)
  let now = 0
  // Steps from 0 to 4.9 seconds apart, in an order that mixes short and long.
  for (let i = 0; i < 400; i++) {
    now += ((i * 37) % 50) * 100
    fish = step(fish!, `${i}`, 'Bash', { command: `${i}` }, now)
    const [a, b] = fish.bubbles.slice(-2)
    if (!b || now - a!.at >= 7000) continue
    const apart = a!.drop - ((now - a!.at) * 72) / 7000 - b.drop
    expect(Math.abs(apart) > 23.9).toBe(true)
    expect(b.drop < 48).toBe(true)
  }
})

test('a rising bubble stays put while its fish is hooked and freed', () => {
  const size = tankSize(60)
  const input = { command: 'git push' }
  const [before] = settle([step(swim(1)[0]!, 's', 'Bash', input, 5000)], 5000)
  const [hooked] = settle([ask(before!, 'Bash', input)], 5500)
  const [freed] = settle([allow(hooked!, 's')], 6000)
  const drawn = [before!, hooked!, freed!].map(fish => bubbleLayer(fish, fish.bubbles[0]!, size))
  expect(freed?.mode).toBe('working')
  expect(new Set(drawn).size).toBe(1)
})

test('in a tank of 30 every stuck fish is named, and only those', () => {
  const size = tankSize(60)
  const tank = settle(
    swim(30).map((fish, i) => (i % 5 ? fish : ask(fish, 'Bash', { command: 'git push' }))),
    100,
  )
  const places = new Set<string>()
  for (const fish of tank) {
    const layer = fishLayer(fish, size)
    expect(layer.includes(`>${fish.name}<`)).toBe(fish.mode === 'waiting')
    if (fish.mode === 'waiting') places.add(/<g transform="translate\([^)]+\)/.exec(layer)![0])
  }
  expect(places.size).toBe(6)
})

test('text from a subagent cannot break a picture', () => {
  const size = tankSize(60)
  const [fish] = swim(1)
  const said = run({ ...fish!, name: '<b>&"' }, 'x', false, 'ok\n\x1b[31m</text><script>\x07 & "done"\x1b[0m\n')
  expect(said.bubbles.at(-1)?.text).toBe('</text><script>  & "done"')
  const markup = bubbleLayer(said, said.bubbles.at(-1)!, size) + fishLayer(said, size)
  expect(markup.includes('<script>')).toBe(false)
  expect(markup.includes('<b>')).toBe(false)
})

test('no control character or half letter gets through, a name included', () => {
  const bad = 'a\x7fb\x9fc\ud83dd 🐟'
  const [fish] = start([], { id: 'a', name: bad, isChild: false, startedAt: 0 }, 0)
  expect(fish?.name).toBe('a b c d 🐟')
  expect(run(fish!, 'x', false, bad).bubbles[0]?.text).toBe('a b c d 🐟')
})

test('every picture stays under the 131,072 characters a surface takes', () => {
  for (const columns of [20, 60, 125, 400]) {
    const size = tankSize(columns)
    const fish = settle(swim(5), 10)
    const all = [background(size), emptySign(size), ...fish.map(one => fishLayer(one, size))]
    expect(Math.max(...all.map(one => one.length)) < 131_072).toBe(true)
  }
})

test('a bubble keeps its layer while a newer one rises', () => {
  const fish = run(run(swim(1)[0]!, 'a', false, 'one'), 'b', false, 'two')
  expect(bubblesShown(fish, 0).map(one => one?.text)).toEqual(['one', 'two'])
  expect(bubblesShown(run(fish, 'c', false, 'three'), 0).map(one => one?.text)).toEqual(['three', 'two'])
  expect(bubblesShown(fish, 7000)).toEqual([undefined, undefined])
})
