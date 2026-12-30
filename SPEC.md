# Aquarium: a live view of Claude Code subagents

Status: approved, 29 December 2026. Updated 30 December 2026 with what the tests in the desktop app showed, and for the release: it is published, and the terminal has a tank of its own.

Items marked **(call)** are choices made while writing this spec, not things the user asked for. Change any of them.

## Why

When Claude Code splits a complicated task across subagents, it's hard to see who is stuck. The user has missed agents that were waiting on them because they were working in a different app.

The aquarium is a pane beside the chat where every subagent is a fish. It has two jobs:

1. Make a stuck subagent impossible to miss.
2. Let each subagent's recent output bubble up.

## Goals

- At a glance, see which subagents are waiting on the user or going in circles, and why.
- See what each subagent just did, without opening anything.
- Get a Mac notification when a subagent is waiting on the user. Claude Code already sends one, so the tank sends none.
- Look like 8-bit art, made as modern as possible, with no flicker.

## Not in the first version (call)

- Percent done. No such figure was found in Claude Code's documentation.
- Alarms for quiet or slow subagents. A subagent that is thinking can look the same as one that is frozen.
- One tank covering several sessions, or a tank floating over other apps.
- Answering permission requests from the tank, or stopping and messaging subagents.
- Sound, settings, and drawing the tank in VS Code or mobile apps.

## Release

It is installed from its GitHub repository, which is its own marketplace. Whether to submit it to Claude Code's plugin directory is still to be decided.

## What would make it a failure

- It flickers.
- A stuck fish is easy to overlook, or its sign doesn't say which subagent it is.
- It raises false alarms often enough that the user stops looking.
- It slows down or changes what the subagents do. It only watches.

## What the user sees

### The tank

| Subagent is         | Fish                                          | Sign                                               |
| ------------------- | --------------------------------------------- | -------------------------------------------------- |
| Working             | Swims smoothly across the tank                | Name under the fish                                |
| Waiting on the user | Hooked on a line near the surface, amber glow | Name, and what it wants: "wants to run `git push`" |
| Going in circles    | Swims in tight, dizzy circles, rose glow      | Name, and what it repeats: "`npm test` failed ×4"  |
| Finished            | Swims off and fades                           | None                                               |

- If a subagent is both waiting and circling, it shows as waiting. **(call)**
- Stuck fish and their signs are always drawn in front of everything else.
- A subagent started by another subagent is a smaller fish. **(call)**
- The name is the short task description given when the subagent started, or its type if there is none.
- With no subagents, the tank shows its scenery and "No subagents running".

### Bubbles

Each bubble is one line, cut to about 30 characters. It rises from the fish for about 7 seconds, then pops. **(call)**

A bubble appears when a subagent:

- starts a step (a command, file edit, search and so on)
- gets a command's result, showing the last line of output
- has a step fail
- finishes, showing the first line of its final report

What a subagent writes between steps isn't shown in the first version. **(call)**

### Rows under the tank

There is one row per subagent, with its state, name and latest activity. Stuck ones come first. Clicking a row opens its last 12 bubbles in full and how long it has been running. A finished subagent's row stays for one minute. **(call)**

### In the terminal

The terminal can't draw SVG, so it has a simpler tank of characters, with the same fish, states and rows.

- Stuck fish hang or turn side by side under the surface, each with its name and reason. As many are drawn as fit, about 26 columns each; the rows name them all.
- Working fish swim below them with their names, or in the whole tank while none is stuck. In a crowd they are `><>`, without names.
- Bubbles are scenery only. What a subagent just did is in its row.
- The tank is 14 lines high, or half the pane's height if that is less, but at least 8. It gives way to the rows when it would leave them fewer than 3 lines, as above the prompt in a fullscreen terminal of under about 40 lines.
- Above the prompt, an empty tank is not drawn, only "No subagents running".
- The sea behind it is painted dark, so that it reads the same in a light terminal.
- It holds still when reduced motion is on, or when the terminal says that its window is not in front.

A narrow terminal has no room for the pane until the user opens it. So while the pane is not on screen, a line above the prompt names each stuck subagent and why, three at most, then "+2 more: /aquarium". Claude Code's own permission request takes that place while it is up, so the line mostly tells of subagents going in circles.

### Status line

While any subagent is stuck, the status line counts them, even with the pane closed: "1 waiting on you · 2 going in circles". It is cleared when none are.

### Notification

Claude Code already notifies the user when a subagent asks for permission, so the tank sends nothing itself. The user answers in the chat as usual.

### Look

- Pixel-art fish and scenery with fine pixels and proper shading, not flat blocks.
- Smooth movement and turns, not stepped frames.
- Deep-sea palette, soft light shafts, glow and a sense of depth.
- Clean modern lettering for names, signs and bubbles, not a pixel font.
- State is never shown by color or motion alone: every stuck fish has a written sign.
- In a crowd (more than 12 subagents) fish are smaller, and only stuck ones are named.
- If the user's Mac asks for reduced motion, fish hold still and signs still appear, provided the pane can detect that setting. **(call)**

## Rules

### Waiting on the user

Starts when Claude Code shows a permission request for that subagent. Ends when the request is allowed or denied, or the subagent takes its next step or stops.

### Going in circles

Look at the subagent's last 10 finished steps. It is circling if either is true:

- The same step has failed at least 3 times and its latest try also failed. Other steps in between don't reset this, so fail, edit, fail, edit, fail counts. A command is the same step whatever description it is given.
- The last 3 steps were the exact same call with the same outcome. Three different edits to one file don't count.

It ends as soon as neither is true.

### Coming and going

- Subagents already running when the pane loads get a fish too.
- A finished subagent that is resumed comes back as the same fish.
- One that is stopped or crashes also swims off, and its row says so if Claude Code reports it.

## Approaches considered

| Approach                             | For                                                   | Against                                                               |
| ------------------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------- |
| **Pane in Claude Code (chosen)**     | Beside the work, nothing extra to run, least to build | Probably one session per pane; circling is visible only when you look |
| Small tank floating over other apps  | Always in view                                        | Takes screen space, needs a background program and more building      |
| Full browser window for all sessions | One tank for everything                               | Hidden behind other apps, needs a background program                  |

The user preferred the pane. Claude Code's own notification covers the time they spend in other apps.

## How it's built

It is a Claude Code mod: a small add-on that listens to session events and draws a pane.

**Events to listen to.** Each one identifies the subagent it came from. Ids without a fish, and the `SubagentHandback` tool, are ignored.

| Need                              | Event                                                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Start, name and parent            | `agent.spawn` for the name and parent; the fish appears at its first `turn.start`, and comes back at a later one |
| Step starts                       | `tool.check` (`classic.PreToolUse` has no agent id)                                                              |
| Results                           | `classic.PostToolUse`, `classic.PostToolUseFailure`                                                              |
| Waiting on the user               | `classic.PermissionRequest`, matched to its step by tool and input                                               |
| Allowed                           | `tool.run`, for Bash, Edit, Write and NotebookEdit                                                               |
| Denied                            | `tool.call` settling, for the same four                                                                          |
| Allowed or denied, any other tool | Its result, or `classic.PostToolBatch`                                                                           |
| Finished, stopped or crashed      | `turn.complete` (a stopped subagent raises no `classic.SubagentStop`)                                            |
| Already running                   | `$.agent.list()`                                                                                                 |

Listening to `tool.run` or `tool.call` turns off some of Claude Code's own behavior for that tool, such as moving slow web fetches to the background. That is why only four tools are heard there.

Every listener passes its event on unchanged.

**Drawing.** Replacing the whole picture on each update makes the tank flicker, as an early prototype showed. The fix is transparent layers: a background that never changes, one layer per fish and one per bubble. A layer is redrawn only when its own content changes, and movement is animated inside it.

**Limits that matter**

- The desktop app draws pictures as SVG, at most 131,072 characters each. The terminal can't draw SVG, so its tank is a `Client`: a small module that the terminal runs itself, with a clock of its own.
- A pane that opens by itself is shown only in a terminal of 144 columns or more, 110 once the user has opened it.
- Redraws are capped at 10 a second, so smooth movement can't depend on them.

## Proved first

Tested in the desktop app on 30 December 2026.

| Question                                                               | Answer                                                |
| ---------------------------------------------------------------------- | ----------------------------------------------------- |
| Does layering stop the flicker?                                        | Yes                                                   |
| Can the fish be clicked?                                               | No: click the rows only                               |
| Does a real permission request hook the right fish?                    | Yes                                                   |
| Can we tell when a request is allowed, before a long command finishes? | Yes, by `tool.run`                                    |
| Does Claude Code already send its own notification for this?           | Yes, so the tank sends none                           |
| Is the tank readable with 30 fish?                                     | Too busy: smaller fish, with names only on stuck ones |

Tested in the terminal on 30 December 2026, version 2.1.358 in tmux.

| Question                                                         | Answer                                      |
| ---------------------------------------------------------------- | ------------------------------------------- |
| Does the tank swim without the pane being redrawn?               | Yes, as a `Client`                          |
| Does a real permission request hook the right fish, and free it? | Yes                                         |
| Does the pane beside the chat stay in view during a request?     | Yes, but the line above the prompt does not |

Real permission requests need Manual mode. Auto mode approved harmless commands without asking.

## Done when

1. Changing one fish's state causes no visible flicker elsewhere in the tank.
2. A real subagent's permission request hooks the right fish, names the request, and exactly one notification appears (Claude Code's own) while another app is in front.
3. A subagent that fails the same step three times goes dizzy, and recovers when that step passes.
4. Bubbles show real steps and results as they happen.
5. With 30 subagents running, every stuck one can still be picked out and named.
6. Automated tests cover both circling rules, when waiting starts and ends, and a full subagent run from start to finish.

## Left to the builder

Fish species, exact colors, scenery, swim paths, timing of animations, and file layout.
