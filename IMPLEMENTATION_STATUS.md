# Implementation and second-pass audit

## Implemented

- React/TypeScript/Vite application and a continuous, playable Three.js garden.
- Toon-lit original procedural gardener with animated legs and arms, camera-relative walking, sprinting, jumping, gravity, and landing.
- Orbit/zoom camera; pause, focus-loss input reset, UI mode isolation, safe map boundary, pond restriction, tree collision, and bridge elevation.
- Wind shader grass, clustered tree canopies, shaped rocks, distant hills, sky/clouds, lily pond, wooden bridge, contribution flowers, and atmosphere.
- Public GitHub profile lookup and latest 60 public PRs, honest sample/empty/loading/error/rate-limit states, stable flower placement, PR status and dates, direct PR links, and on-demand reviewer lookup.
- OAuth start/callback/logout, consumed state nonce, encrypted HttpOnly session, server-only credentials, production secret requirement, request limits and upstream timeouts.
- Proximity interaction, searchable memory journal, discovery persistence, original chime/ambience/footsteps, mute/volume, reduced motion and graphics settings.
- Gemini-backed memory endpoint with bounded metadata, output validation, labeled AI text, metadata fallback and browser memory cache.
- Visible-page status polling with backoff, open-to-merged transition detection, queued blooms, historical replay labeled as replay, skip, and camera return.
- Photo orbit/zoom and downloadable PNG with signature.
- Eight collectible golden petals and repository-labeled project grove trees.

## Second-pass corrections

- Moved backend from occupied port 3001 to 4317.
- Corrected the store's recursive TypeScript type.
- Corrected grass instance-color/shader compilation and adjusted gameplay framing.
- Added explicit replay labeling, API rate limits, production session-password validation, audio ambience and footstep synthesis.
- Prevented sample memories from consuming the AI service.
- Reset character position on garden changes and prevented Escape from bypassing the landing flow.
- Added browser assertions for real movement, running speed, jump/landing, bridge elevation, pause isolation, memory navigation, replay, PNG export, and fixture-based PR loading.

## External checks and limitations

- GitHub API is reachable, but anonymous requests from the development machine hit GitHub's rate limit. Successful PR loading is covered with browser fixtures; a live successful profile fetch still needs available quota or a token.
- No OAuth client credentials are available. The actual GitHub consent/code exchange cannot be verified until an OAuth app is configured. Missing-config and invalid-callback behavior can be checked locally.
- No Gemini key is available. Fallback behavior is functional; paid model generation has not been exercised.
- Chrome is the tested browser. Safari, physical mobile devices, and representative lower-powered hardware have not been tested.
- Initial graphics remain procedural and below commercial Zelda asset fidelity. Authored character animation, richer terrain, camera shape casting, and higher-detail environment art remain production work, not completed features.
- Map collision intentionally uses simple analytic surfaces. Rapier, authored GLB assets, terrain LOD, full structured AI species/category outputs, assigned-issue seeds, repository language enrichment, persistent server cache, community groves, and timeline remain outside this initial implementation. Petal collection is available without unlock gates or penalties.
- OAuth credentials, deployment, and third-party asset production cannot be silently substituted with sample data. No public deployment has been performed.

## Final verification

- `npm test`: six passing unit/API tests.
- `npm run build`: TypeScript and production build pass. The lazy-loaded 3D chunk is approximately 921 KB before compression; Vite reports its size warning.
- Chrome browser suite: walking, faster running, jump/landing, pause isolation, bridge elevation, journal, memory card, bloom replay, PNG download, fixture-based profile loading, and specific PR URL all pass. No page or shader errors were recorded.
- Actual screenshots inspected for landing, gameplay, and memory interaction.
- The 21st local UI review completed with informational hardcoded-color findings; no remote generated components were used.

## Graphics, controls, lifecycle, and summary revision

- Replaced the block-shaped gardener with a more proportionate articulated character, rounded clothing/boots, facial details, hair, belt, satchel, and moving cape.
- Switched scene surfaces to physically lit rough materials, added procedural surface bump detail, softened terrain path transitions, detailed canopy geometry, and shortened grass.
- Added pointer-lock mouse-look on entry/resume clicks, cursor release for menus, Escape-to-pause, and a capture prompt after asynchronous garden loading. Browser assertions verify capture and rotation without holding a mouse button.
- PR lifecycle now changes plant geometry: draft sprouts, upright open buds, full merged blooms, and smaller leaning closed-unmerged wildflowers. Colors vary per contribution; a legend and labeled memory states explain the mapping.
- Bloom replay now holds a closed bud during camera approach, unfolds individual petals, shows particles, and restores the player view. Before/after screenshots were visually inspected.
- Gemini summaries now fetch canonical public PR metadata and up to 12 changed-file patches from GitHub, show additions/deletions and coverage, validate change bullets, and key caches by content revision. The API rejects non-GitHub URLs and private PRs. A mocked provider test verifies that actual patch content reaches Gemini and client-supplied claims are replaced.
- Seven unit/API tests and the updated browser suite pass. Live Gemini calls remain untested without an API key; OAuth still needs app credentials. These changes improve the procedural art, but do not turn it into commercial-game asset fidelity.
