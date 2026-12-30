<p align="center"><img src="assets/banner.png" alt="BOOBY: one photo, two springs, zero libraries" width="100%"></p>

# BOOBY

**$BOOBY on Solana.** The only contract this project recognizes:

```
EGUK7FTyyPHnJfHNrCMSN3e3JiFrjf2YMhozturRpump
```

Any other address with this name is not ours. It is a memecoin, so only put in what you are fine losing. The toy and the code are free and do not need the token.

---

**A single picture with real soft body physics.** Tap it, drag it, shake your phone.

Two damped springs, one WebGL mesh and no dependencies. It breathes, it has a heartbeat, and it swings slower when you make it bigger, because that is how mass works.

<p align="center"><img src="assets/demo.webp" alt="Poking, hopping, resizing and changing looks" width="640"></p>

**Full version, free, 18+:** [miraqle.dev/body-toy](https://miraqle.dev/body-toy/) has the complete wardrobe: 15 looks, 14 prints, 13 scenes, particles, dance mode and snapshots. This repo is the engine behind it, with four looks and three scenes.

## Run it

```bash
git clone https://github.com/0xMiraqle/booby
cd booby
python3 -m http.server 8080
```

Open http://localhost:8080. There is no build step and nothing to install. It needs a local server only because browsers refuse to load modules from `file://`.

## Play with it

| do this | get this |
| --- | --- |
| tap | a poke, away from your finger |
| drag and let go | a stretch and a snap back |
| tap anywhere else | a hop |
| shake your phone | exactly what you think (needs https) |
| `booby.physics.hop(1500)` in the console | too much |

## What is inside

| file | what it does |
| --- | --- |
| `src/physics.js` | the springs, breathing, heartbeat. Runs in Node too |
| `src/shaders.js` | bends the photo, dyes the fabric, relights the skin |
| `src/renderer.js` | WebGL setup, camera, background, charm |
| `src/presets.js` | looks, scenes and where the springs sit on the photo |
| `src/main.js` | input, sound, buttons |
| `tools/` | the Python that cut the mask and drew the missing half of the body |

The maths is explained in [docs/physics.md](docs/physics.md). The short version:

```
size 1.00  ->  1.55 Hz
size 1.25  ->  1.34 Hz
size 1.45  ->  1.22 Hz
```

`npm test` measures the simulation against that formula. Node 20 or newer.

## Make your own look

Add a line to `LOOKS` in `src/presets.js` and reload:

```js
{ name: 'Mint', color: '#14B8A6', second: '#FFFFFF', trim: '#FFFFFF', pattern: 1, shine: 0.3 },
```

## Good to know

- The body is AI-generated. It is not a photo of a real person, and please keep it that way in forks.
- The mask thresholds are tuned for this one picture. Another picture needs its own mask and its own spring positions.
- Nothing is tracked and nothing leaves your browser.

## License

Code is [MIT](LICENSE). Where every image came from: [assets/CREDITS.md](assets/CREDITS.md).

Made by [@0xMiraqle](https://x.com/0xMiraqle).
