![Aquarium: every subagent is a fish, and a stuck one gets a sign](.docs/images/banner.png)

# Aquarium

A pane for the Claude Code desktop app where every subagent is a fish, and a stuck one is impossible to miss.

It only watches. You answer permission requests in the chat as usual.

## What the fish tell you

| Subagent             | In the tank                                                                                                                                             | What the fish does                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **Waiting on you**   | <img src=".docs/images/waiting.png" width="280" alt="An orange fish hanging on a hook, with an amber sign: Fix login test wants to run git push">       | Hangs on a hook near the surface.<br>Its sign says what it wants. |
| **Going in circles** | <img src=".docs/images/circling.png" width="280" alt="An orange fish spinning under small stars, with a pink sign: Fix login test, npm test failed ×4"> | Spins on the spot.<br>Its sign says what it keeps repeating.      |
| **Working**          | <img src=".docs/images/working.png" width="280" alt="An orange fish swimming, with two bubbles above it: npm test, and 42 tests passed">                | Swims across the tank.<br>Its steps and results rise as bubbles.  |
| **Finished**         | <img src=".docs/images/finished.png" width="280" alt="A fading orange fish swimming off, with a bubble above it: Login test fixed">                     | Swims off and fades.<br>So does one that is stopped or crashes.   |

- **Size:** a subagent started by another subagent is a smaller fish. In a crowd, all working fish shrink and lose their names, but stuck ones keep their signs.
- **Rows below the tank:** one per subagent, stuck ones first. Click one for its last 12 bubbles. The row of a subagent that ended says how, and stays for a minute.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install aquarium --marketplace sjsteer/aquarium
```

Answer `y` to add the marketplace, then choose a scope. Or from a shell:

```bash
claude plugin install aquarium --marketplace sjsteer/aquarium
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `sjsteer/aquarium`, then Add plugin.

The pane opens when a session starts. `/aquarium` opens it again after you close it.

The tank is made for the desktop app. A terminal cannot draw it and shows the rows only.

## License

[MIT](LICENSE)
