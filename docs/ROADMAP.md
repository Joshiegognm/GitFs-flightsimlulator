# Airtransit development roadmap

## Milestone 0.1 — Single-airport foundation

- One airport: Norman Manley International (MKJP), Kingston.
- One flyable A320-style aircraft.
- Gate stand and runway start positions.
- Procedural ground, grass, trees, terminal, control tower, city edge, roads and apron props.
- Manual passenger-bridge deployment/retraction while parked.
- Basic flight controls, chase/cinematic camera, HUD and persistent flight-event API.
- Baseline build verification.

## Milestone 0.2 — Visual and handling refinement

- Profile frame time and memory on Chromebook-class integrated graphics.
- Improve terrain height transitions, coastal vegetation distribution and ground material detail.
- Add better runway rubber deposits, seams, drainage, painted wear and stand numbering.
- Refine terminal interiors, gate equipment, service roads, animated windsocks and airport lighting.
- Improve aircraft control response, ground friction, lift/drag/stall behaviour and landing feedback.
- Add optional low/medium/high graphics presets without changing the scene design.

## Milestone 0.3 — Airport operations

- More detailed gate/stand definitions and user-requested bridge motion for each supported stand.
- User-selectable parked aircraft positions and ramp equipment.
- Ground-service vehicles and traffic with safe, predictable movement.
- Better taxi guidance and airport signage.

## Milestone 0.4 — Geographic expansion

- Expand the surrounding terrain and city footprint.
- Add coastline, elevation and road-network detail beyond the initial airport area.
- Introduce a data-driven scenery/terrain tile system so the world can expand without rebuilding the entire scene.
- Add a map only after the first airport environment is stable.

## Later milestones — More airports and interface work

- Add additional airports as independent airport definitions and scenery packages.
- Introduce airport selection and route planning.
- Rework the launch, pause, settings and flight-planning UI after the simulation and scenery foundation is dependable.
- Add aircraft types only after the first aircraft's handling, visuals and performance are reliable.

## Guardrails

- Preserve the current airport and flight experience while expanding.
- Avoid large unbounded object counts. Use instancing, LOD and visibility ranges for foliage and city assets.
- Keep the world usable on integrated graphics and browser-based Chromebook sessions.
- Airport equipment that is explicitly user-controlled must never move automatically.
