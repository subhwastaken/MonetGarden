# Monet Garden — Zelda-inspired implementation plan

## Product target

Build a browser-playable, third-person exploration game where a developer’s public GitHub pull requests become a personal garden. The player controls an animated character, moves through a continuous 3D environment, crosses a bridge, approaches flowers, and opens contribution memories.

The primary art direction is modern open-air Zelda, particularly the broad visual language of Breath of the Wild and Tears of the Kingdom: cel-shaded characters, lush wind-swept grass, sculpted trees, luminous skies, stylized water, and layered distant scenery. Build an original garden and original character within that direction. Monet influences the flower colors and garden composition; Zelda-inspired real-time game graphics govern materials, lighting, animation, and camera presentation. Genshin and Fortnite are no longer competing art targets.

The first release is a compact, polished garden, not a large open world. Its success depends on movement, composition, and one memorable bloom event.

## Framework decision

Use **React + TypeScript + Vite, Three.js through React Three Fiber, and Rapier physics**.

| Layer | Choice | Purpose |
| --- | --- | --- |
| Application | React, TypeScript, Vite | Entry flow, accessible overlays, development build |
| Rendering | Three.js + React Three Fiber | Interactive 3D scene and custom materials |
| Scene helpers | Drei | Asset loading, animation helpers, development utilities |
| Physics | Rapier through react-three-rapier | Character capsule, terrain and bridge collisions |
| State | Zustand | Game mode, selected memory, settings, bloom queue |
| Visual effects | Compatible React Three Postprocessing release | Restrained bloom and color grading |
| Backend | Vercel serverless TypeScript functions | GitHub and Gemini requests, secret handling |
| Audio | Web Audio API | Original synthesized chimes and spatial ambience |
| Verification | Vitest + browser gameplay checks | Data logic, lifecycle transitions, actual controls |

Start with the stable React 19 / Fiber 9 line and compatible Rapier dependencies, confirming peer dependencies during installation. Use WebGL2 for the initial renderer. Do not make the first playable build depend on an alpha renderer or WebGPU-only features.

React Three Fiber supports custom Three.js scenes while keeping the memory UI and game state in the same application. Babylon.js is a credible alternative with integrated game-engine features, including Havok character support; this project benefits more from the React ecosystem and direct shader control than from switching to a different engine. Engine choice alone will not supply the art quality: models, animation, materials, lighting, and composition need deliberate work.

Official references:
- https://r3f.docs.pmnd.rs/getting-started/introduction
- https://github.com/pmndrs/react-three-rapier
- https://www.babylonjs.com/specifications/

## First playable scope

One approximately 80 × 80 metre garden, designed for a short, unhurried walk:

- Entrance and spawn point facing the pond and Japanese bridge.
- Central lily pond with animated water and an actual traversable bridge.
- Flower paths containing contribution plants.
- Small repository grove and a scenic reflection corner.
- Original or appropriately licensed animated gardener character.
- Idle, walk, run, jump, and landing states.
- Contribution interaction, memory journal, historical bloom replay, pause/settings, and photo capture.
- GitHub username lookup with explicit loading, empty, failure, and rate-limit states.

A clearly labeled sample garden must be playable without API credentials or a GitHub request. Sample contributions must never appear as real user activity. Real profiles with few or no PRs still receive a complete scenic environment.

Defer private repositories, OAuth, multiplayer, combat, quests, climbing, swimming, large-world streaming, the historical timeline, and expanded community planting. Public share URLs and mobile touch controls follow the desktop experience.

## Gameplay contract

| Input | Behavior |
| --- | --- |
| WASD / arrows | Move relative to the camera |
| Mouse | Orbit camera after explicitly entering mouse-look |
| Shift | Run |
| Space | Jump when grounded, with a small forgiving input buffer |
| E | Open the closest eligible contribution memory |
| M | Open the memory journal |
| P | Enter or leave photo mode |
| Escape | Release mouse-look and pause or close the active overlay |

Use a kinematic character capsule and Rapier character-controller collision queries. Support ground snapping, gentle slopes, short steps, gravity, and stable bridge traversal. Keep the visual character separate from the collider. Smooth acceleration and turning must not make input feel delayed.

The camera follows behind and above the character, with orbit, pitch limits, zoom limits, and collision checks to keep it out of trees and terrain. Use a shape cast where practical rather than a single thin ray. Clear held inputs on blur, overlay entry, or pointer-lock loss. Physics runs at a fixed step; movement and camera updates must remain consistent across frame rates.

Provide safe spawn recovery if the character leaves the playable bounds. Pond edges prevent accidental entry in the first version. The bridge uses a walkable collision surface that follows its arch.

Game modes are explicit: landing, loading, exploring, memory, bloom, photo, and paused. Only exploring accepts normal movement. Photo mode provides bounded orbit/pan/zoom and hides gameplay HUD. Bloom temporarily owns the camera and always restores control, including after cancellation or errors.

## Zelda-inspired art and rendering plan

The visual target is a bright, lush, stylized adventure game. Use clean shapes and carefully controlled lighting, with subtle painted texture detail. Preserve crisp silhouettes during movement. Full-screen oil-paint distortion, heavy grain, and blurry postprocessing are outside this direction.

### Terrain and composition

Sculpt rolling ground with a winding flower path, pond basin, rocky edges, and small elevation changes. Frame the entrance with foreground foliage and reveal the bridge as the main landmark. Surround the playable garden with distant hills and tree silhouettes that create scale without requiring a huge traversable map. Use blended grass, earth, and rock materials with broad color variation and soft transitions.

The first hero view must include the animated gardener in the foreground, moving grass, the bridge and water in the middle distance, and a layered sky and hills behind them. It must work from the normal gameplay camera, not only a staged cinematic angle.

### Character and animation

Create or source an original rigged gardener with clear proportions, an expressive silhouette, a small satchel, and readable clothing shapes. Produce idle, walk, run, jump, fall, and landing clips on one compatible skeleton. Blend locomotion by actual horizontal speed, synchronize foot contact to motion, and rotate the character toward travel direction. Add modest turn lean and secondary movement to clothing or accessories after the base animations work.

Use a custom character material with two or three controlled diffuse-light bands, a softer transition at band boundaries, colored shadow tones, and restrained rim light. Keep face and clothing readable in shade. Avoid thick global outlines; evaluate a subtle character-only silhouette treatment only if readability needs it.

### Grass and trees

Build dense grass from instanced blade clusters with darker roots, lighter tips, controlled hue variation, and a shared wind field. Combine broad gusts with small local motion. Add localized bending around the player on the higher quality setting. Thin grass and simplify geometry with distance, fading transitions to reduce popping.

Use authored branching trunks and irregular leaf clusters with softened lighting normals. Tree crowns need intentional silhouettes and layered volume. Use a consistent stylized foliage shader and wind response. Repeated cone trees or stacks of spheres are development placeholders, not final art.

### Sky, sunlight, and atmosphere

Build a blue-to-pale horizon gradient, large soft stylized clouds, warm directional sunlight, cool ambient fill, and distance fog. Use a fixed beautiful daytime setup for the first release. Tune shadow bias and resolution to avoid acne and flicker on moving grass. Limit real-time shadow casting to nearby important objects; background foliage can use cheaper shading.

Maintain depth through near/mid/far value separation and atmospheric color shifts. Keep bloom subtle and reserve the strongest glow for the signature flower event. No day/night system is required for the initial visual target.

### Water, bridge, and flowers

Water combines turquoise depth variation, animated normal patterns, stylized specular glints, shoreline foam, and gentle lily motion. Use scene-depth sampling for shoreline/depth effects where supported by the chosen pipeline, with a simpler low-quality fallback. Assess reflections after the base water is convincing and performance has been measured.

Author the bridge with readable curved rails, shaped planks, and painted wood variation. Match its collision surface to the visible deck. Flower species need distinct silhouettes and geometry that supports bud-to-bloom petal animation. Keep bloom effects readable in daylight through timing, contrast, and petal motion rather than excessive brightness.

### Asset production and integration

1. Establish one material test scene containing the character, grass patch, tree, rock, flower, and water.
2. Author or obtain licensed models and textures, using Blender or an equivalent asset workflow for mesh cleanup, UVs, rigging, and export.
3. Export character and landmark assets as GLB; retain editable source assets and license credits.
4. Check skeleton compatibility, scale, normals, pivot points, animation clips, and collision proxies before integration.
5. Share shader lighting conventions across the scene, including compatible shadow/depth materials for wind-deformed foliage.
6. Optimize repeated geometry, texture sizes, and asset loading only after inspecting the integrated scene.

Procedural code is suitable for terrain layout, plant placement, grass instancing, wind, and particles. The character, major trees, and bridge need deliberate asset design. These asset tasks are part of implementation, not optional future polish.

### Visual acceptance gate

Before expanding GitHub features, complete a playable visual slice with:

- An original animated character whose movement and shadows remain readable.
- Dense swaying grass, shaped trees, and rolling terrain without visible placeholder primitives.
- A bright layered sky, atmospheric depth, and consistent cel-shaded material language.
- A convincing pond and bridge viewed while walking and orbiting the camera.
- One flower opening with animated petals and restrained particles.
- Recorded frame timings on the test machine, plus a low-quality mode that preserves the art direction.

Inspect stills and a short traversal recording. Revise the visual slice if it reads as a generic low-poly demo. Use Zelda as the direction reference while keeping all delivered assets and scene design original or appropriately licensed.

## Data and memory architecture

Flow: username → serverless GitHub adapter → normalized garden snapshot → deterministic world layout → live scene. Memory text enriches the snapshot asynchronously; it never blocks exploration.

Use public GitHub REST data first. Fetch profile and a bounded, paginated set of authored PRs; show the loaded count and scope so a partial history is not presented as complete. Prioritize recent PRs and merged examples. Enrich individual PRs for details and reviewers on demand, with bounded concurrency and caching. Never fetch every review for every flower during initial loading.

Canonical fields include stable PR ID, repository, number, title, URL, description, status, creation/update/merge dates, and verified collaborators when available. GitHub is the authority for every factual field. Cache identity must include repository and PR number, not only a title.

Map lifecycle explicitly:
- Assigned issue → seed, only when issue data has actually been fetched.
- Draft PR → sprout; do not infer invisible local work.
- Open non-draft PR → bud.
- Merged PR → bloom.
- Closed unmerged PR → wildflower.

Seed deterministic visual variation from username and stable contribution identity. Assign persistent planting slots so a newly fetched PR does not move existing flowers. Keep scenery independent of contribution counts. Never create collaborator butterflies from guessed identities.

Gemini receives bounded PR metadata as untrusted content and returns validated structured fields: flower name, allowed species, allowed category, palette, short memory, and symbolism. Reject malformed output and factual embellishments. Use a factual fallback based on the PR title and repository if the service is unavailable. Cache by PR identity, content revision, and prompt version; retain existing memories until intentional refresh.

Keep GitHub and Gemini keys on the server. Validate usernames, limit request sizes, apply timeouts and abuse limits, and avoid rendering PR descriptions as raw HTML. Use localStorage for non-sensitive preferences and discovered-memory IDs. Serverless process memory is only a best-effort cache; durable shared caching is needed before promising consistency across sessions and instances.

## Signature bloom implementation

After a real GitHub snapshot is loaded, poll only while the garden is active and visible, initially around every 90 seconds. Back off on failures and rate limits, and cancel obsolete requests when the user changes gardens. A serverless function serves each refresh; it does not run an always-on background loop.

Compare snapshots by stable PR identity. Only a previously observed open PR that becomes merged triggers a live bloom. The first fetch must not celebrate the whole history. Record processed transitions and queue simultaneous blooms rather than interrupting one another.

Bloom sequence, approximately 6–8 seconds:
1. Save current camera state and suspend movement.
2. Move to a clear view of the corresponding plant.
3. Animate petals opening, then emit warm particles and butterflies.
4. Play a user-enabled chime and show the real PR title.
5. Restore the camera and controls.

Provide skip and reduced-motion behavior. Replay Bloom selects an actual historical merged PR and labels the event as a replay. Replay animation does not alter the canonical GitHub status or trigger another live event.

## Build sequence and acceptance gates

| Phase | Deliverable | Done when |
| --- | --- | --- |
| 1. Foundation | Vite app, fullscreen canvas, modes, sample data | Local startup works and loading/error states are visible |
| 2. Movement slice | Small terrain, capsule controller, following camera, bridge collider | Run, jump, orbit, slopes, bridge traversal, pause and focus loss work |
| 3. Zelda-inspired visual slice | Cel-shaded animated gardener, wind-driven grass, authored trees, rolling terrain, sky, pond, and bridge | The visual acceptance gate passes in screenshots and a traversal recording; performance is measured |
| 4. Garden interactions | Deterministic plants, proximity prompts, memory overlay and journal | Every displayed sample flower opens the correct memory and returns control reliably |
| 5. GitHub | Backend adapter, bounded loading, real PR state and links | Real, empty, invalid and rate-limited profiles behave honestly |
| 6. Bloom | Transition detection, choreography, replay and skip | A simulated API transition fires once; a real historical merged PR can be replayed |
| 7. Memory engine | Validated Gemini output, cache, factual fallback | Missing keys and malformed model responses never break the game |
| 8. Finish | Audio controls, photo export, quality settings, deployment preparation | End-to-end gameplay and production build pass; hosted APIs are checked after deployment |

Start implementation with phases 1–2, then prioritize phase 3 until the Zelda-inspired visual slice is convincing. Use fixture contributions during this work. Build the movement prototype immediately and finish the scene art before expanding backend features. A functioning API attached to placeholder graphics does not meet this brief.

The original 4.5-hour estimate fits a rough prototype with placeholders. The Zelda-inspired target requires a dedicated asset and visual iteration phase: plan in days to weeks depending on available licensed assets and the amount of original modeling and animation, rather than assuming a fixed multi-day delivery. Re-estimate after the movement and visual slices instead of promising commercial-game fidelity on a hackathon schedule.

## Performance and verification

Target desktop keyboard/mouse first. Aim for 60 FPS at 1080p on a representative mid-range machine and a usable 30 FPS low-quality mode on weaker integrated graphics; these are targets to measure, not guarantees. Record the test device and browser. Cap pixel ratio, shadow range, visible flower count, and particles; use instancing, compressed assets, and lazy loading before adding expensive effects.

Verify production build and TypeScript checks. Unit-test lifecycle normalization, deterministic slot allocation, one-time bloom detection, and memory-response validation. Browser checks cover movement, camera occlusion, bridge collision, jump/landing, focus loss, overlay input isolation, photo capture, and WebGL failure messaging. Mock API errors and rate limits for repeatable checks, then perform a bounded real-profile smoke test.

Capture and inspect actual gameplay screenshots at entrance, bridge, flower interaction, and bloom. Check Chrome and Safari/WebKit where available. Photo mode exports a real rendered frame with an optional signature, with a visible failure message if capture is unavailable.

Audio starts only after a user gesture. Include mute, volume, reduced motion, mouse sensitivity, and keyboard-accessible HTML overlays. A memory journal offers access to contribution stories without requiring precise navigation.

## Proposed source organization

```text
api/                  GitHub and memory endpoints
public/assets/        Licensed models, textures, audio, asset credits
src/game/             Modes, input, settings, game state
src/player/           Controller, animation, follow camera
src/world/            Terrain, pond, bridge, foliage, contribution plants
src/effects/          Bloom sequence, particles, butterflies
src/materials/        Cel shading, terrain, foliage wind, water, sky
src/data/             Types, API client, normalization, sync, sample fixture
src/ui/               Entry, HUD, memories, pause, photo controls
src/tests/            Focused data and lifecycle tests
```

Repository status at planning: no application scaffold or existing project instructions found. This document is the planning deliverable; no game code or dependencies have been added yet.
