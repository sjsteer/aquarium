# Aquarium

A pane for the Claude Code desktop app where every subagent is a fish, and a stuck one is impossible to miss.

- **Waiting on you:** the fish hangs on a hook, with a sign such as "wants to run `git push`".
- **Going in circles:** it spins, with a sign such as "`npm test` failed ×4".
- **Working:** it swims, and its steps and results rise as bubbles.
- **Rows below the tank:** one per subagent, stuck ones first. Click one for its last 12 bubbles.

It only watches. You answer permission requests in the chat as usual.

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
