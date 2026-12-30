<<<<<<< HEAD
# DAVV-Campus-Drive
=======
# DAVV Explorer 3D

A browser-based, Three.js campus cycling exploration demo inspired by the public DAVV Explorer experience. This repository combines a classic start-and-ride flow with a more polished 2.0-style interface, procedural 3D scene, bicycle/rider model, landmark markers, stamina, camera toggle and a clickable waypoint map.

> **Accuracy note:** The public site exposed its interface text and controls, but not its original source repository or a verified campus GIS/map dataset. This project is an independent recreation. Buildings, roads, landmarks and map coordinates are illustrative placeholders—not a survey-accurate representation of DAVV. Update `src/data/places.js` and the scene layout with verified campus data before describing it as an exact map.

## Requirements

- Node.js 18+ (Node.js 20 LTS recommended)
- npm
- A modern desktop or mobile browser with WebGL support

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Production build

```bash
npm run build
npm run preview
```

The deployable static site is generated in `dist/`.

## Controls

| Key / input | Action |
|---|---|
| W / ↑ | Pedal forward |
| S / ↓ | Reverse / slow down |
| A / ←, D / → | Steer |
| Shift | Sprint (uses stamina) |
| Space | Brake |
| M / Esc | Open or close campus map |
| C | Toggle chase camera |
| B | Bicycle bell feedback |
| R | Respawn at the main gate |
| Mouse drag | Adjust heading |
| Mouse wheel | Zoom camera |

## Project structure

```text
DAVV-Explorer-3D/
├── public/                 # Static assets (add verified campus assets here)
├── src/
│   ├── data/places.js       # Editable landmarks and waypoint coordinates
│   ├── scenes/CampusScene.js# Three.js world, procedural buildings, rider and loop
│   ├── main.js              # UI, input handling, map and game state
│   └── style.css            # Responsive HUD and overlays
├── index.html
├── package.json
└── vite.config.js
```

## Customizing the campus

1. Edit the `places` array in `src/data/places.js` to add, remove or reposition points of interest.
2. Edit `buildingSpecs` in `CampusScene.js` to adjust the demo building blocks.
3. For a faithful campus layout, use a verified campus plan or GIS data and confirm permissions for any building imagery, logos or 3D assets.
4. Replace procedural buildings with optimized GLB/GLTF assets if available. Keep model sizes and origins consistent with the world coordinate system.

## Deploy to Vercel

1. Push this folder to a Git repository.
2. Import the repository in Vercel.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.

No backend or environment variables are required for the demo.

## Notes

- The Google Fonts import is optional; the app falls back to system fonts when offline.
- The bicycle is a simplified procedural 3D model, not a licensed vehicle asset.
- This is a client-side demo; progress is not saved between sessions.
>>>>>>> 5ece007 (Initial DAVV Explorer 3D project)
