# Perceptio (web)

A browser version of my 15-112 term project, a perception game inspired by Krillion and Perceptle. Five short challenges, played in random order, test a different kind of perception each:

| Challenge   | Sense    | How you play                                                     |
|-------------|----------|------------------------------------------------------------------|
| Area        | Size     | Drag a dotted outline to N× the area of a shape                  |
| Color       | Color    | Memorize a color for 3 s, then mix it with RGB sliders           |
| Timer       | Time     | Stop a hidden timer at the target time                           |
| Distance    | Distance | Hold your fingertips N hand lengths apart (webcam), or match a rod with the mouse |
| Angle       | Angle    | Make an angle with your index fingers (webcam), or swing a ray with the mouse |

Every challenge is scored out of 100. The results screen shows your scores as a constellation, your percentile on a bell curve, and a button that copies a shareable summary.

## Run it locally

The game is plain HTML, CSS and JavaScript (ES modules) with no build step. Modules and the webcam both need a real web server, not a file opened directly from disk:

```sh
cd perceptio-web
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Host it

Upload the folder to any static host, such as GitHub Pages, Netlify or Vercel. The webcam only works over **https** (or on localhost). On plain http the camera games switch to their mouse/touch versions automatically.

## How it's built

```
index.html          page shell
css/style.css       all styling; themes are CSS variable blocks at the top
js/app.js           screen flow: menu, intro, game, feedback, results
js/theme.js         theme registry + animated background for each theme
js/hands.js         webcam + MediaPipe hand tracking, plus gesture helpers
js/scoring.js       scoring, percentile and the verdict messages
js/results.js       constellation (radar) chart and bell curve
js/sound.js         synthesized sound effects (Web Audio)
js/ui.js            small DOM / canvas helpers
js/games/*.js       one file per challenge
```

Each game exports `{ id, name, sense, howTo, mount(root, ctx) }`. `mount` builds the game inside `root`, calls `ctx.finish(score, { target, you })` when the player locks in, and returns a cleanup function.

Hand tracking uses [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker). The library and model download from a CDN the first time a camera game starts.

### Adding a theme

1. In `css/style.css`, copy the `[data-theme="cosmos"]` block, rename it (for example `[data-theme="lab"]`), and change the variables.
2. In `js/theme.js`, add an entry to `THEMES` with a label and a background function. Use `cosmosBackground` as a template.

The theme button in the top bar appears automatically once more than one theme exists, and the chosen theme is remembered in the browser.
