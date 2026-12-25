// Writes the floor plan as JSON for the Blender build.
import { writeFileSync } from 'node:fs';
import { HEIGHT, ROOMS, WALLS, wallBoxes } from '../src/layout.js';

writeFileSync(process.argv[2], JSON.stringify({ height: HEIGHT, rooms: ROOMS, walls: WALLS.flatMap(wallBoxes) }));
