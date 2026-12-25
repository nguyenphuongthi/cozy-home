# Cozy Home

A small corner apartment you can walk through in the browser, shared with a white cat. Built with Three.js; the light is baked in Blender.

## Run

```
npm install
npm run dev     # http://localhost:5173
npm test
npm run build   # static site in dist/
```

## Controls

| Computer | Phone | |
| --- | --- | --- |
| WASD or arrows, Shift to hurry | left thumb | walk |
| mouse | right thumb | look |
| E or click | tap | open, switch, pet the cat |
| 1–7 | tap the floor plan | go to a room |

The menu has the time of day, rain, a view from above, a tour, photos and a small search game.

## How it is made

- `src/layout.js` holds the floor plan, used by the page, the tests and Blender.
- `tools/blender/` builds the rooms and the cat and bakes the light maps.
- `tools/pack_assets.py` and `tools/prints.py` prepare textures and printed labels.

## Credits

- Textures, skies and the potted plant: [Poly Haven](https://polyhaven.com), CC0.
- Cat voice: "Meow of a pleading cat" by Heismark, public domain, [Wikimedia Commons](https://commons.wikimedia.org).

Brand names and book titles only make the rooms look lived in; they belong to their owners, who have no part in this project.
