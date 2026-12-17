# Kingston Coastal Flight Simulator

A full-stack, single-airport flight-simulator prototype. The first phase is deliberately focused on the 3D environment and a single controllable narrow-body aircraft.

## Phase 01 scope

- One fictional Jamaica-inspired coastal airport, with a single runway and parallel taxiway.
- Terminal, gate stand, jet bridge, control tower, hangars, apron markings, runway lighting and service vehicles.
- Procedural grass and asphalt textures, low-rise town blocks, access roads, tropical palms and broadleaf trees.
- One player aircraft with simplified pitch, roll, yaw, throttle and take-off physics.
- Pushback is an explicit pilot command. The jet bridge stays attached and stationary until the backend approves a pushback request.
- Express API for airport configuration, session status, reset and pushback commands.
- Three.js scene rendering with capped device pixel ratio and soft directional shadows.

The airport is a visual prototype, not a geographically surveyed reconstruction of a real airport. Aircraft handling is intentionally simplified and is not a certified flight-dynamics model.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

~~~bash
npm install
npm run dev
~~~

Vite runs at http://localhost:5173 and proxies /api to the Express server at http://localhost:3001.

## Production build

~~~bash
npm run build
npm start
~~~

The server serves the Vite production build from the dist directory.

## Controls

| Input | Action |
| --- | --- |
| Arrow Up / Down | Pitch up / down |
| Arrow Left / Right | Bank left / right |
| A / D | Ground steering / yaw |
| W / S | Increase / decrease throttle |
| Space | Brake |
| Request Pushback | Retract the jet bridge and move the aircraft away from the stand |
| Reset to Gate | Return the aircraft and jet bridge to stand 01 |

## API

- GET /api/health
- GET /api/config
- GET /api/session
- POST /api/commands/pushback
- POST /api/commands/reset
- POST /api/session/status

## Planned next phases

1. Improve aircraft handling, ground steering, braking, flaps and cockpit instrumentation.
2. Add higher-detail airport assets, environmental decals, PBR materials and performance profiling.
3. Add proper airport/terrain data and a selectable location.
4. Expand the map, then add additional airports and the broader simulator UI.

## Performance notes

The scene uses procedural geometry and textures, no external model downloads, capped pixel ratio, and a limited shadow map. It is a prototype and should still be profiled on lower-end Chromebooks before adding more scenery density.
