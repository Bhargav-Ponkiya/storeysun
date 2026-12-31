# Storeysun

**See the sun in a flat before you choose it.** Open a building in 3D, pick a flat, and watch the light cross its rooms at any hour of any day.

**[Open Storeysun](https://storeysun.bhargavp.workers.dev)**: no account needed.

![Varanda House in the late afternoon](docs/building.png)

A flat floor plan doesn't tell you how much sun a home gets. Storeysun works it out from the real position of the sun, the balcony above and the buildings nearby.

## What you can do

- **Explore** an invented 12-floor building in Lisbon: turn it, open a floor or a flat, look out of its windows, and move the hour and the date.
- **Compare flats** by hours of direct sun in each month.
- **Search in a sentence.** "Two beds, evening sun, under 900k" becomes filters that you can see and change.
- **Check your own window:** city, direction, floor, and the building opposite. Nothing you enter leaves the page.
- **Play the developer:** mark a flat as sold and its blinds come down in the building. You get your own copy, and it is deleted after 24 hours.

![Inside flat 9A on a December afternoon](docs/flat.png)

## How it works

| Part         | How                                                                                                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sun position | Formulas from Meeus, _Astronomical Algorithms_, in [`src/sun/position.ts`](src/sun/position.ts)                                                                                                                                               |
| Hours of sun | Every 10 minutes, a line from the middle of each window towards the sun is tested against the building, its balconies and its neighbours, in a background thread                                                                              |
| Building     | Walls, windows, railings and furniture are made in code from [one data file](data/varanda-house.json). No 3D model files                                                                                                                      |
| Search       | Workers AI turns the sentence into a fixed set of filters. Code checks them and picks the flats. The model never sees the flats, so it can't invent one. If AI is unavailable or the daily limit is reached, a plain word reader does the job |
| Prices       | A D1 database holds the list prices. A visitor's changes are kept apart from them, under a random id                                                                                                                                          |

React, TypeScript, React Three Fiber, Hono, Cloudflare Workers and D1.

## Measured

The sun and search rows are from 2026-12-26. Speed was measured again on 2026-12-31, on the live site.

| What                                                                             | Result                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sun position against NASA JPL Horizons: 56 positions, 8 cities, both hemispheres | Largest gap 0.008 degrees                                                                                                                                                                              |
| Hours of sun for all 39 flats, 12 months                                         | About 40 ms in Node on a laptop                                                                                                                                                                        |
| First visit, phone screen, simulated 4G (9 Mbit/s), processor slowed 4 times     | 0.55 MB. Usable in 2.8 s, 3D in 3.9 s                                                                                                                                                                  |
| First visit, simulated slow 4G (1.6 Mbit/s), processor slowed 4 times            | 0.61 MB. Usable in 3.0 s, 3D in 5.7 s                                                                                                                                                                  |
| Playing the day at phone size, processor slowed 4 times                          | 60 frames a second for the building, 55 inside a flat. The slowest 5%: 52 and 53                                                                                                                       |
| 30 test searches with the live AI model                                          | 28 of 30 give exactly the expected filters. No invented flats. It was 23 before its instructions were improved. On 2026-12-31 AI answered 28, the plain word reader the other 2, and all 30 were right |
| 10 other searches, written before that change was tried and run once             | 9 of 10. No invented flats                                                                                                                                                                             |
| The same 30 with the plain word reader, which was written with them in mind      | 30 of 30. No invented flats                                                                                                                                                                            |

Each load time is the middle of 3 visits (`npm run measure`) on a laptop with Intel UHD graphics, plugged in. It varies with the laptop: on battery, on 2026-12-26, the same test gave 2.6 to 6.6 s until usable and 20 to 40 frames a second. The version before this one, measured minutes earlier on 2026-12-31, gave 3.9 s and 40 frames.

**A slow device gets a simpler picture.** Below 24 frames a second, Storeysun draws fewer pixels and fewer shadow updates. If that is not enough, it stops the animation and offers pictures. Tested with all drawing done by the processor, at about 5 frames a second. **It has not been measured on a real phone yet.** Open [the site with `?rate`](https://storeysun.bhargavp.workers.dev/?rate) to see the frame rate on yours. To score the search again: `npm run eval:search <address>`.

## Limits

- It counts direct sun under a clear sky. No clouds, no reflected light. It is not a daylight study for planning permission.
- Hours are for the 21st of each month. Trees and the far city are drawn but don't block the sun.
- The buildings are invented. The cities and the sun are real.

## Other tools

[Shadowmap](https://www.shadowmap.org/) and [ShadeMap](https://shademap.app/) show shadows on a map of real buildings, and are the better choice for an existing street. Storeysun looks inside a flat that may not be built yet, and its window check needs no map or account.

## Run it

```sh
npm install
npm run dev      # http://localhost:5180
npm test         # sun maths, building files, search
npm run test:e2e # the pages, in a real browser (first: npx playwright install chromium-headless-shell)
```

No keys are needed. To add your own building, read [Add a building](docs/add-a-building.md).
To put it online, set `CLOUDFLARE_API_TOKEN` and run `npm run deploy`. It fits in Cloudflare's free plan.

## Credits

Typeface: [Instrument Sans](https://github.com/Instrument/instrument-sans), SIL Open Font License. Search uses Llama 3.3: built with Llama. Sun positions for the tests: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). Everything else you see is drawn by the code here.

MIT licence.
