# Aquarium: a live view of Claude Code subagents

Status: approved, 29 December 2026

Items marked **(call)** are choices made while writing this spec, not things the user asked for. Change any of them.

## Why

When Claude Code splits a complicated task across subagents, it's hard to see who is stuck. The user has missed agents that were waiting on them because they were working in a different app.

The aquarium is a pane beside the chat where every subagent is a fish. It has two jobs:

1. Make a stuck subagent impossible to miss.
2. Let each subagent's recent output bubble up.

## Goals

- At a glance, see which subagents are waiting on the user or going in circles, and why.
- See what each subagent just did, without opening anything.
- Get a Mac notification when a subagent is waiting on the user.
- Look like 8-bit art, made as modern as possible, with no flicker.

## Not in the first version (call)

- Percent done. No such figure was found in Claude Code's documentation.
- Alarms for quiet or slow subagents. A subagent that is thinking can look the same as one that is frozen.
- One tank covering several sessions, or a tank floating over other apps.
- Answering permission requests from the tank, or stopping and messaging subagents.
- Sound, settings, and drawing the tank in the terminal, VS Code or mobile apps.

## Stretch goal

Publish it so other people can install it. This starts only once the first version meets everything under "Done when", and nothing in the first version waits on it.

It would need a README and a license, which Claude Code's plugin directory requires, and a check that it behaves sensibly where the tank can't be drawn, such as the terminal. Where to publish it is still to be decided.

## What would make it a failure

- It flickers.
- A stuck fish is easy to overlook, or its sign doesn't say which subagent it is.
- It raises false alarms often enough that the user stops looking.
- It slows down or changes what the subagents do. It only watches.

## What the user sees

### The tank

| Subagent is | Fish | Sign |
|---|---|---|
| Working | Swims smoothly across the tank | Name under the fish |
| Waiting on the user | Hooked on a line near the surface, amber glow | Name, and what it wants: "wants to run `git push`" |
| Going in circles | Swims in tight, dizzy circles, rose glow | Name, and what it repeats: "`npm test` failed ×4" |
| Finished | Swims off and fades | None |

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

There is one row per subagent, with its state, name and latest activity. Stuck ones come first. Clicking a fish or its row opens its last 12 bubbles in full and how long it has been running. A finished subagent's row stays for one minute. **(call)**

### Notification

- Sent once per permission request, only for a subagent that is waiting. Circling never sends one. **(call)**
- Example: "Build login form is waiting on you: wants to run `git push`".
- Shows only the first line of the command, cut to 60 characters.
- The user answers in the chat as usual.

### Look

- Pixel-art fish and scenery with fine pixels and proper shading, not flat blocks.
- Smooth movement and turns, not stepped frames.
- Deep-sea palette, soft light shafts, glow and a sense of depth.
- Clean modern lettering for names, signs and bubbles, not a pixel font.
- State is never shown by color or motion alone: every stuck fish has a written sign.
- If the user's Mac asks for reduced motion, fish hold still and signs still appear, provided the pane can detect that setting. **(call)**

## Rules

### Waiting on the user

Starts when Claude Code shows a permission request for that subagent. Ends when the request is allowed or denied, or the subagent takes its next step or stops.

### Going in circles

Look at the subagent's last 10 finished steps. It is circling if either is true:

- The same step has failed at least 3 times and its latest try also failed. Other steps in between don't reset this, so fail, edit, fail, edit, fail counts.
- The last 3 steps were the exact same call with the same outcome. Three different edits to one file don't count.

It ends as soon as neither is true.

### Coming and going

- Subagents already running when the pane loads get a fish too.
- A finished subagent that is resumed comes back as the same fish.
- One that is stopped or crashes also swims off, and its row says so if Claude Code reports it.

## Approaches considered

| Approach | For | Against |
|---|---|---|
| **Pane in Claude Code, plus a notification (chosen)** | Beside the work, nothing extra to run, least to build | Probably one session per pane; circling is visible only when you look |
| Small tank floating over other apps | Always in view | Takes screen space, needs a background program and more building |
| Full browser window for all sessions | One tank for everything | Hidden behind other apps, needs a background program |

The user preferred the pane. The notification covers the time they spend in other apps.

## How it's built

It is a Claude Code mod: a small add-on that listens to session events and draws a pane.

**Events to listen to.** Each one identifies the subagent it came from.

| Need | Event |
|---|---|
| Start, name and parent | `agent.spawn`, `classic.SubagentStart` |
| Steps and results | `classic.PreToolUse`, `classic.PostToolUse`, `classic.PostToolUseFailure` |
| Waiting on the user | `classic.PermissionRequest` |
| Finish and final report | `classic.SubagentStop` |
| Already running, stopped or failed | `$.agent.list()` |

Every listener passes its event on unchanged.

**Drawing.** Replacing the whole picture on each update makes the tank flicker, as an early prototype showed. The proposed fix is transparent layers: a background that never changes, one layer per fish and one per bubble. A layer is redrawn only when its own content changes, and movement is animated inside it. This hasn't been tried yet.

**Limits that matter**
- The desktop app draws pictures as SVG, at most 131,072 characters each. The terminal can't draw SVG.
- Redraws are capped at 10 a second, so smooth movement can't depend on them.

## Prove these first

Settle these before building the rest. If one fails, use the fallback.

| Question | Fallback |
|---|---|
| Does layering stop the flicker? | Draw the tank with a `Client` region, which stays in place and runs its own animation |
| Can the fish be clicked? | Click the rows only |
| Does a real permission request hook the right fish? So far this is only simulated. | None: this is essential, so stop and rethink |
| Can we tell when a request is allowed, before a long command finishes? The step's result arrives only at the end. `tool.run` signals it, but listening to it turns off some of Claude Code's own behavior, such as moving slow web fetches to the background. | Free the fish when the step ends |
| Does Claude Code already send its own notification for this? | If so, don't send a second one |
| Is the tank readable with 30 fish? | Smaller fish, with names only on stuck ones |

## Done when

1. Changing one fish's state causes no visible flicker elsewhere in the tank.
2. A real subagent's permission request hooks the right fish, names the request and sends exactly one notification while another app is in front.
3. A subagent that fails the same step three times goes dizzy, and recovers when that step passes.
4. Bubbles show real steps and results as they happen.
5. With 30 subagents running, every stuck one can still be picked out and named.
6. Automated tests cover both circling rules, when waiting starts and ends, and a full subagent run from start to finish.

## Left to the builder

Fish species, exact colors, scenery, swim paths, timing of animations, and file layout.
