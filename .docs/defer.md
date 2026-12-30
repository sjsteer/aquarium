# Deferred shortcuts

Every `shortcut:` comment in the code, so that none becomes permanent unnoticed.
Read this before you change the code. To refresh it, run `/ponytail-debt` or:

```bash
git grep --no-index --exclude-standard -nE '(#|//|/[*]) ?(shortcut|ponytail):'
```

Last scan: 2026-12-30, commit `6cad30a`. If a line number is off, search for the function.

## hooks/draw.ts

- `hooks/draw.ts:16` (`tankSize`), a pane column is taken as 9px wide, rounded up. ceiling: the tank's real width is not known, only guessed from the columns. upgrade: use the real width once a surface reports it.
- `hooks/draw.ts:200` (`spotOf`), signs that do not fit are drawn over others, shifted by 12px. ceiling: a full tank, 8 stuck fish in the narrowest and 40 in the widest; the rows below still name every stuck subagent. upgrade: none named. `no-trigger`
- `hooks/draw.ts:222` (`positionAt`), a bubble's place is counted from the fish's last change of stance. ceiling: after the pane was hidden and shown again, bubbles may rise beside their fish until its next change of stance. upgrade: none named. `no-trigger`
- `hooks/draw.ts:317` (`bubbleLayer`), a bubble's width is guessed at 6px a character. ceiling: text cannot be measured here, so wide or narrow letters fit badly. upgrade: none named. `no-trigger`

## hooks/tank.tsx

- `hooks/tank.tsx:45` (`Tank`), stuck fish that do not fit side by side are left out of the terminal's tank. ceiling: about one per 26 columns; the rows below still name every stuck subagent. upgrade: a second line once people run that many.

5 markers, 3 with no trigger.
