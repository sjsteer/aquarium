![Aquarium: every subagent is a fish, and a stuck one gets a sign](.docs/images/banner.png)

# Aquarium

A pane for Claude Code, in the desktop app and the terminal, where every subagent is a fish, and a stuck one is impossible to miss.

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

## In the terminal

The tank is drawn with characters there, and swims too:

```
~~~~-~~~---~~-~~~~-~~~---~~-~~~~-~~~---~~-~~~~-~~~---~~-~~~~
      |                         *   *
><(((o>                       ><(((x>
Fix login test                Update docs
wants to run `git push`       `npm test` failed ×4
                    <')))><               o
                    Tidy types
         ><((('>                                      )
   )     Add dark mode     (                          (
   (                       )            .             )
..,.:..,...:,...,.:..,...:,...,.:..,...:,...,.:..,...:,...,.
```

- **Narrow terminal:** the pane opens by itself from 144 columns, beside the chat in fullscreen mode and above the prompt otherwise. In a narrower one, until you open it with `/aquarium`, stuck subagents are named right above the prompt. While Claude Code shows a permission request, the request takes that place.
- **Short terminal:** the tank shrinks, then gives way to the rows: beside the chat under about 17 lines, above the prompt under about 40 in fullscreen mode, or 24 otherwise.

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

## License

[MIT](LICENSE)
