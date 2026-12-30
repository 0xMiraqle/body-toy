# How it moves

Everything here lives in `src/physics.js`. No rendering, no DOM, about 130 lines.

## The spring

Each side is a point mass on a damped spring, in x and y:

```
a = -k·x - c·v + coupling·(other - x)/2 + whatever the body is doing
```

| constant | value | what you feel |
| --- | --- | --- |
| `k` | `95 · bounce / size^1.3` | how fast it swings |
| `c` | `3.4 / wobble` | how long it keeps going |
| coupling | 18 | poke one side, the other follows |

The frequency is `sqrt(k) / 2π`. At size 1.00 that is **1.55 Hz**, at 1.25 it is **1.34 Hz**, at 1.45 it is **1.22 Hz**. Heavier things swing slower, and that one exponent does most of the work of making it look right. `npm test` runs the simulation and checks that it really swings at the frequency the formula promises.

## Why it does not explode

- Fixed 2 ms substeps. A dropped frame turns into more steps, not bigger ones.
- Semi-implicit Euler: velocity first, then position.
- A hard limit on displacement that grows with size.
- A frame time of zero does nothing. Browsers do send those.

## Why it looks alive

Nothing touches the springs directly while she stands still. A breathing cycle and a slow weight shift move the body, their **second derivatives** go into the springs as acceleration, and the springs do the rest. Every few seconds one arm makes a small gesture. Poke her and the heart rate climbs from 68 bpm, and the breathing speeds up with it.

## From two points to a photo

`src/shaders.js` lays a grid over the picture and moves the vertices:

1. Every vertex within reach of a spring follows it, with a smooth falloff.
2. The top edge follows less than the middle, because it is attached.
3. Vertical motion stretches the shape and narrows it a little, so the volume looks constant.
4. Pixels that moved up get slightly brighter, pixels that moved down slightly darker.

Then the fragment shader reads the mask, dyes the fabric while keeping the folds from the photo, cuts out the background and adds rim light in the colours of the scene.
