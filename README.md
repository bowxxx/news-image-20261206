# The World Today — Sunday, 6 December 2026

A one-image newspaper poster summing up the world's news for Sunday,
6 December 2026: the Houthi threat to Riyadh landmarks and the Saudi-led
coalition response as the top story, plus a deadly tunnel fire in China,
the Reko Diq mine attack in Pakistan, the execution of the Fort Hood
shooter in the USA, Ukraine peace-talk diplomacy, the first month above
2C of warming in preliminary Copernicus data, and the Formula 1 season
finale in Abu Dhabi with Isack Hadjar on pole.

`main.ts` draws the 1024x1024 poster programmatically with the Node.js
standard library only (its own PNG encoder and stroke font, no network,
no dependencies) and writes `entry.png`. Two runs produce identical bytes.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024x1024 PNG, under 1 MiB).

## Bounty

Entered for the make.fun bounty "Sum up 6 December's world news in one
image": https://make.fun/bounty/news-image-20261206

[![make.fun bounty](https://make.fun/badge/news-image-20261206.svg)](https://make.fun/bounty/news-image-20261206)
[![make.fun rank](https://make.fun/badge/news-image-20261206/bowxxx/news-image-20261206/rank.svg)](https://make.fun/bounty/news-image-20261206)
[![make.fun reward](https://make.fun/badge/news-image-20261206/bowxxx/news-image-20261206/reward.svg)](https://make.fun/bounty/news-image-20261206)

## License

MIT — see [LICENSE](LICENSE).
