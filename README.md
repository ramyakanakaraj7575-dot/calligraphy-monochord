# Calligraphy Monochord (G1290)

A complete, browser-playable monochord ratio puzzle made with HTML, CSS, and vanilla JavaScript. No build step, framework, or dependency installation is required.

## Run the game

Open `index.html` in a current desktop or mobile browser. For local development, you can also serve this folder with any static file server, for example:

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## How to play

1. Select **Begin a study** and choose one of the three lessons.
2. Drag a bridge along its string, or click the string to place its bridge.
3. Use **Left/Right Arrow** to make fine adjustments. Press **1**, **2**, or **3** to select a string.
4. Match the displayed left:right ratio. Each string must be aligned at the same time; hold all alignments for 1.2 seconds.
5. Avoid dark ink stains. A blocked move costs time. In the later lessons the string changes length as the studio temperature shifts.

Sound effects are optional and can be switched on in the top-right corner. The game is playable with sound off.

## Lessons

- **Basic Alignment:** one string, one bridge, 2:3 target, still air, and no ink.
- **Dual String Challenge:** two simultaneous targets, a changing temperature, and a cycling ink stain.
- **Advanced Monochord:** three targets, faster temperature swings, moving ink stains, and a 75-second limit.

All studies can be selected directly. Scores carry forward as you progress to the next study, and time remaining contributes a completion bonus.

## Project files

- `index.html` — screens, accessible controls, and game HUD
- `styles.css` — responsive studio, lesson, and game styling
- `game.js` — canvas rendering, input, ratio and temperature simulation, obstacles, sound, timing, scoring, and progression

## Controls

| Input | Action |
| --- | --- |
| Mouse / touch drag | Select and move a bridge |
| Click a string | Move its bridge to the clicked position |
| Left / Right Arrow | Nudge the selected bridge |
| 1 / 2 / 3 | Select a string |

The canvas adapts to the available viewport and device pixel ratio. Reduced-motion preferences are respected by the interface.
