# Add a building

A building is one JSON file in `data/`. Add the file and the building appears on the site. You don't change any code.
`data/wattle-yard.json` is a small, complete example.

## Measure first

- Everything is in **metres**.
- Draw the floor plan with one long side at the top of the page. `x` runs left to right, `z` runs down the page, and the top left corner of the building is `0, 0`.
- `bearing` is the compass direction that the top of the page points to. 0 means the top is north. 24 means it is turned 24 degrees clockwise.

## The file

| Field                              | What it is                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `id`                               | The file name without `.json`. Used in the web address                                  |
| `name`, `city`, `country`, `about` | Shown on the page                                                                       |
| `latitude`, `longitude`            | Where it stands. South and west are negative                                            |
| `timeZone`                         | A name such as `Europe/Lisbon`. Summer time is handled for you                          |
| `currency`                         | A code such as `EUR`                                                                    |
| `storeyHeight`, `groundHeight`     | Floor to floor, in metres                                                               |
| `colours`                          | `wall`, `slab` and `frame`                                                              |
| `layouts`                          | The different floor plans, by name                                                      |
| `floors`                           | One layout name for each floor, from the ground up                                      |
| `prices`                           | A price for each type of flat in each layout, plus `perFloor` for every floor higher up |
| `sold`, `reserved`                 | Flat numbers, such as `7B` (floor 7, type B)                                            |
| `surroundings`                     | What stands nearby                                                                      |

### A layout

- `plate`: the outline, as rectangles `[x, z, width, depth]`.
- `core`: the rectangle with the lift and stairs.
- `balconies`: rectangles outside the outline.
- `units`: the flats. Each has a `key` (the letter in its number) and `rooms`. Leave the key empty for shops and lobbies.

### A room

```json
{
  "name": "Living room and kitchen",
  "kind": "living",
  "rect": [0, 0, 7, 5.4],
  "windows": [
    ["n", 0.8, 5.2],
    ["w", 1.6, 1.8, 0.5]
  ],
  "doors": [["s", 4.6, 1.1]]
}
```

- `kind` is `living`, `dining`, `bed`, `study`, `bath`, `hall`, `shop` or `lobby`. It decides the furniture, and whether the windows count for sun hours. Bathrooms and halls don't count.
- A window is `[side, distance from the side's left or top end, width, sill height, top height]`. Sill and top can be left out: they are 0 and 2.45.
- A door is `[side, distance, width]`. Write each door once, in one of its two rooms.
- `"open": ["s"]` leaves out the wall on that side.

### Surroundings

- `blocks`: buildings nearby, as `[x, z, width, depth, height]`. **These block the sun, so measure the ones on the sunny side with care.**
- `trees`: `[x, z, height]`. Shown, but not counted in the sun hours.
- `far`: made-up low buildings for the horizon. Shown, but not counted.

## Check it

```sh
npm test       # rooms fill the floor, windows are in outside walls, you can walk from the lift to every room
npm run dev    # open http://localhost:5180/?building=your-id
npm run stills # pictures for browsers without 3D (while `npm start` is running)
```

## What it can't do yet

Curved or slanted walls, sloping roofs, flats on two floors, and imported 3D models.
