# Airtransit Flight Simulator — first-version port

Airtransit is a browser-based, full-stack flight-simulation project. This port intentionally preserves the first playable milestone: one coastal airport, one controllable aircraft, a handcrafted airport environment and a small persistent flight-services API.

## First playable slice

- **Airport:** Norman Manley International Airport (MKJP), Kingston, Jamaica. The environment is a custom, locally generated interpretation for the simulator rather than a survey-accurate airport reconstruction.
- **Flyable aircraft:** one A320-style narrow-body jet. A few stationary aircraft provide apron activity; they are not separately flyable.
- **Start positions:** gate stand or runway 12.
- **Airport detail:** runway and threshold paint, runway edge lights, taxiway centerlines and blue edge lights, apron stands, terminal glazing, a control tower, service buildings, support vehicles and static aircraft.
- **Gate operation:** the passenger boarding bridge starts retracted. It moves only after a user request while the aircraft is parked at the designated stand. It does not automatically chase or attach to a moving aircraft.
- **Scenery:** a coastal terrain mesh, water, procedural grass and asphalt textures, instanced grass blades, palm trees, broadleaf trees, flowering trees, pines, roadside detail and a small city district.
- **Lighting:** directional sunlight, hemisphere fill, a restrained ambient contribution, tone mapping, soft shadow maps and distance fog.
- **Full-stack services:** an Express API provides airport/aircraft configuration, a persisted pilot session and a local flight-event log. Data is stored under .data/ and is intentionally ignored by Git.

The airport, aircraft and most environmental objects are generated from code. No paid model packs or external 3D asset downloads are required for the first slice.

## Run locally

Requires Node.js 20 or newer.

~~~
npm install
npm run dev
~~~

The Vite client runs on **5173** and the Express API runs on **3001**. Open the Vite URL shown by the terminal.

### GitHub Codespaces

1. Open this repository in a Codespace.
2. In the terminal, run npm install.
3. Run npm run dev.
4. Open the forwarded **5173** port in the Ports tab. The client proxies /api requests to the API service on port **3001**.

The Vite server binds to 0.0.0.0, so the forwarded preview is reachable from the browser. Port 3001 does not need to be made public.

## Production build

~~~
npm run build
npm start
~~~

The build creates the client in dist/. The Express server serves that build and the API from the same origin.

## Flight controls

| Input | Action |
|---|---|
| W / S | Pitch up / down |
| A / D | Bank left / right |
| Q / E | Rudder / ground steering |
| Shift / Ctrl | Increase / decrease throttle |
| Space / B | Apply wheel brakes while held |
| X | Toggle parking brake |
| Z | Reverse thrust while held on the ground |
| F / V | Increase / decrease flaps |
| G | Retract / extend landing gear in flight |
| C | Switch chase / cockpit camera |
| Left mouse drag | Orbit external chase camera |
| Mouse wheel | Zoom external chase camera |
| On-screen slider | Set throttle |
| Flight controls panel | Assisted / realistic handling and independent pitch, roll and yaw inversion |
| Mobile touch stick | Pitch / roll, with on-screen rudder buttons |
| Request jet bridge | Deploy/retract the bridge when stationary at stand 01 |

To depart from the gate, release the parking brake if set, increase throttle, and steer away from the terminal. For a runway start, build speed along runway 12 and gently raise the nose near takeoff speed. The flight model is deliberately simplified and is a starting point for later aerodynamic work, not a certified aircraft-performance model.

## Project layout

~~~
src/
  App.tsx                 Launch screen and in-flight HUD
  components/
    FlightCanvas.tsx      Three.js canvas lifecycle
  shared/
    types.ts              Shared client/server data contracts
  sim/
    aircraft.ts           Procedural aircraft geometry
    world.ts              Airport, terrain, trees, city and lighting scene
    FlightSimulator.ts    Input, simplified flight dynamics and camera
  main.tsx
  styles.css
server/
  index.ts                Express API and local persistence
docs/
  ROADMAP.md
~~~

## API endpoints

- GET /api/health — service health.
- GET /api/config — airport and aircraft metadata.
- GET /api/session and PUT /api/session — read or update pilot callsign and preferred start.
- GET /api/flights — recent flight events.
- POST /api/flights — log session start, takeoff or landing.

## Development notes

- Keep the first milestone focused on visual quality, airport layout and one reliable aircraft.
- Prefer instanced meshes for repeated foliage, grass and facade elements to control draw calls.
- Keep the scene playable on integrated graphics: cap device pixel ratio, use a single primary shadow-casting sun, and profile before increasing foliage or shadow-map density.
- Keep the jet bridge command-driven. Do not add proximity-based automatic movement.
- Avoid adding map/airport selection complexity until the current airport has a stable visual baseline.

See docs/ROADMAP.md for the staged expansion plan.


## Port notes

This implementation is ported from the original first playable Airtransit simulator commit `47d01c6` (not the later Jamaica-wide terrain expansion or fictional-world rewrite). The target repository keeps its existing React 19 / Three.js 0.180 / Vite 7 toolchain; the original simulator modules and user experience are retained.


## Flight handling and controls

The A320 prototype uses a force-based flight model with air-density variation, wind-relative airflow, dynamic pressure, lift, drag, crosswind sideslip, thrust, flap lift/drag, ground effect, stall onset, overspeed drag, and wheel braking. Rotation authority builds with speed, the assisted profile adds a modest landing-flare bias close to the runway, and the landing gear now has a spring-like compression response on touchdown. Elevator, aileron and rudder surfaces visibly deflect with pilot input. These are simplified simulation systems, not certified A320 performance data.

Flight controls include assisted and realistic handling profiles. Pitch, roll and yaw can be inverted independently in the in-flight settings panel; the choices are saved locally. On touch devices, drag the pitch/roll stick (down = nose up by default) and use the rudder buttons. The chase camera supports left-drag orbit and scroll zoom; C switches between chase and cockpit views.

Textures are generated locally at runtime: lower-contrast field mosaics, more natural grass variation, restrained runway wear, pavement roughness and bump detail, softened aircraft panel markings, and water with subtle wave normals. A seamless generated tropical sky is used for scene atmosphere and material reflections. These are procedural visuals, not live satellite imagery or surveyed airport materials.

## Visual polish pass

The latest visual pass reduces the over-sharp procedural patterns and hard reflections. It adds a seamless equirectangular sky environment, more balanced sunlight and exposure, softer terrain and runway texture contrast, smaller touchdown tyre marks, smoother tree crowns with colour variation, and rounded cockpit / passenger glazing. The A320 control surfaces have also been made more restrained so they sit closer to the wing and tail surfaces.
