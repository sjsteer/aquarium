# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Aquarium is a Claude Code mod (a plugin of function hooks): a pane in the desktop app and the terminal where every subagent is a fish, and one that is stuck gets a sign. `SPEC.md` is the approved spec: what the tank shows, the exact rules for "waiting" and "circling", and what was proved in the real app. `.docs/defer.md` lists the known shortcuts.

## Commands

```bash
claude plugin test .              # all tests, under a second
claude plugin validate .          # what the engine would refuse; the warning about a missing icon is known
npx -y -p typescript tsc -p .     # type check
npx -y prettier@3.10.3 --write .  # format
```

- `.github/workflows/ci.yml` runs the format check, `validate` and the tests on every PR and on `main`. The type check stays local, since its types need a signed-in Claude Code.
- To release, raise `version` in `.claude-plugin/plugin.json`. Once that is on `main` and passes, CI tags it `aquarium--v<version>`.
- There is no build step and no `package.json`.
- A single test cannot be run: the command takes only the mod's folder, and the test kit has no `test.only`.
- The type check needs `.claude-plugin/types/`, which git ignores. Claude Code writes it once it has loaded the mod, for example with `claude --plugin-dir .`. `claude-code/index.d.ts` in there is the full API: search it for an event or a `$` call.
- The `plugin-authoring` skill has the long-form API guide.

## Architecture

Events go one way: `hooks/register.tsx` hears them, `hooks/fish.ts` turns them into a new list of fish, and `hooks/draw.ts` draws that list, or `hooks/tank.tsx` in the terminal.

- **`fish.ts`** holds the rules as pure functions, with no `$` and no drawing. `settle` runs after every change and gives each fish its mode, sign, size and spot. A fish whose stance did not change must keep every value it is drawn from.
- **`draw.ts`** makes SVG strings. All movement is CSS inside a layer.
- **`tank.tsx`** is the terminal's tank, made of characters. The terminal runs it, so it has no `$` and gets all it draws from as plain props.
- **`register.tsx`** is the only file that touches the engine. The list is one `$.state` value, declared in `types/index.d.ts`.

### Things that break easily

- **Flicker.** The surface tells layers apart by their order and reloads one whose markup changes. So every fish keeps its `lane`, and each lane keeps its slot in every group, empty or not. Never put the current time or another fish's data into a layer.
- **Lost changes.** All fish share one state value, and `update` gives up when others keep writing it. Change the tank only through `changeTank`, which queues the writes.
- **Old state after a reload.** `$.state` outlives a hot reload. When the `Fish` type changes, raise the `shape` tag of the `tank` atom.
- **State size.** The state has a size limit, so steps are compared by a hash of their input and output, never stored whole.
- **Changing what subagents do.** The mod only watches: every listener passes its event on unchanged. Hooking `tool.run` or `tool.call` turns off some of Claude Code's own handling of that tool, so only the four in `PROMPT_TOOLS` are heard there. Other tools are freed by their result or by `classic.PostToolBatch`.
- **Fish that never end.** `agent.spawn` and the first `turn.start` come in either order, and an agent running elsewhere is never heard to end. A new fish therefore needs both, and `$.agent.list()` can be behind.
- **Characters the pane refuses.** One control character in a text refuses the whole pane. Text from a tool or a subagent goes through `firstLine` or `lastLine` first.

### Tests

`tests/fish.test.ts` covers the rules and the drawing. `tests/register.test.tsx` sends events through the hooks and reads the pane's rows. Its `engine()` stands in for Claude Code, so an event the module starts to hear needs a stand-in there.

Tests cannot show flicker, layout or real permission requests. Check those in the desktop app, with the session in Manual mode: Auto approves harmless commands without asking.
