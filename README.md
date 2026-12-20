# Accomplice, Not Guard

[![make.fun](https://make.fun/badge/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a.svg)](https://make.fun/bounty/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a)
[![rank](https://make.fun/badge/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a/fynix39/guard-dog-snack-heist-accomplice/rank.svg)](https://make.fun/bounty/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a)
[![reward](https://make.fun/badge/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a/fynix39/guard-dog-snack-heist-accomplice/reward.svg)](https://make.fun/bounty/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a)

A wordless comedy picture for the make.fun bounty
[World's Worst Guard Dog: The Snack Heist](https://make.fun/bounty/u-ikancesi-world-s-worst-guard-dog-the-snack-heist-525e4e1a).

Midnight in the kitchen. The guard dog — cap on, tail wagging, tongue out,
beaming with pride — holds the loot sack wide open with both front paws
while a tiny raccoon on the counter, cheeks stuffed full, tosses cookies
from the tipped-over jar in a dotted arc straight into the sack and gives
its accomplice a cheerful thumbs-up. The dog is not guarding anything.
The dog is helping.

## How it works

`main.ts` is a single Node.js program using only the standard library.
It contains a small vector rasterizer (supersampled shapes: ellipses,
capsules, bezier blobs, stroked arcs) and a hand-written PNG encoder,
and writes one 1024×1024 image to `$MAKEFUN_OUTPUT_DIR/entry.png`
(falling back to `/output/entry.png`). The output is deterministic:
every run produces byte-identical bytes.

Run it with:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
