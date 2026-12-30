![Aquarium: every subagent is a fish, and a stuck one gets a sign](.docs/images/banner.png)

# Aquarium

A pane for the Claude Code desktop app where every subagent is a fish, and a stuck one is impossible to miss.

It only watches. You answer permission requests in the chat as usual.

## What the fish tell you

| Subagent             | In the tank                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Waiting on you**   | <img src=".docs/images/waiting.gif" width="480" alt="An orange fish swinging on a hook, with an amber sign: Fix login test wants to run git push">      |
| **Going in circles** | <img src=".docs/images/circling.gif" width="480" alt="An orange fish spinning under small stars, with a pink sign: Fix login test, npm test failed ×4"> |
| **Working**          | <img src=".docs/images/working.gif" width="480" alt="An orange fish swimming past, while two bubbles rise from it: npm test, and 42 tests passed">      |
| **Finished**         | <img src=".docs/images/finished.gif" width="480" alt="An orange fish swimming off and fading, while a last bubble rises: Login test fixed">             |

- **Size:** a subagent started by another subagent is a smaller fish. In a crowd, all working fish shrink and lose their names, but stuck ones keep their signs.
- **Rows below the tank:** one per subagent, stuck ones first. Click one for its last 12 bubbles. The row of a subagent that ended says whether it finished, was stopped or crashed, and stays for a minute.
- **Status line:** while any subagent is stuck, it says how many, such as `1 waiting on you · 2 going in circles`, even with the pane closed.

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
