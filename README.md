# Monet Merge Garden

A playable third-person browser garden inspired by Claude Monet's Giverny lily pond, built with React, Three.js, and React Three Fiber. Step through the framed painting into a living 3D world where your public GitHub pull requests grow into flowers.

<p align="center">
  <img src="public/monet-giverny.jpg" alt="Claude Monet — The Water-Lily Pond, Giverny (1899)" width="620" />
  <br />
  <sub><em>Inspiration:</em> Claude Monet — <em>The Water-Lily Pond</em>, Giverny (1899), via <a href="https://artsandculture.google.com/usergallery/impressionism-monet-s-lily-garden-in-giverny/ggKyII_ttwaVIA">Google Arts &amp; Culture</a>.</sub>
</p>

## Highlights

- **Gallery entry & bridge reveal:** Opens on a matte walnut-framed print of Monet's *The Water-Lily Pond*. Click **Step into the painting** to zoom inside the canvas, land at the matching side-profile bridge view, and smoothly glide toward your character.
- **One plant per public PR:** Scales dynamically up to **1,000** public authored pull requests (merged = full bloom with a soft golden glow, open = bud, draft = sprout, closed unmerged = wildflower).
- **Light-mode painterly filter:** Optional brushstroke & canvas-grain post-pass toggleable in Settings (automatically bypassed in night mode so petals stay crisp under moonlight).
- **Night garden & 3D sky:** Switch between sunlit day and moonlit night with fireflies, calm low-poly 3D clouds, and a real-time pond reflection.
- **Gemini PR memories:** Optional server-side Gemini summaries explain what changed in each PR from GitHub metadata and patch excerpts.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the Express server on port 4317. The sample garden works without credentials. Desktop keyboard and mouse are the current control target.

## Controls

| Input             | Action                   |
| ----------------- | ------------------------ |
| WASD / arrow keys | Camera-relative movement |
| Shift             | Run                      |
| Space             | Jump                     |
| Drag mouse        | Orbit camera             |
| Mouse wheel       | Zoom                     |
| E                 | Open nearby flower       |
| M                 | Memory journal           |
| P                 | Photo mode               |
| Escape            | Pause / close            |

Audio is muted initially. Enable it in the HUD or settings. The soundscape and chimes are synthesized locally. Photos export PNG files with a garden signature.

## Public GitHub gardens

Enter a GitHub username to load public contributions. No sign-in, OAuth app, or session password is required. Set the server-only `GITHUB_TOKEN` to improve GitHub API rate limits. Never expose it using a `VITE_` variable.

Public gardens include up to 1,000 authored pull requests. Private repositories are not supported.

## Memory engine

Set `GEMINI_API_KEY` to enable short AI-written memories. `GEMINI_MODEL` is configurable. Without a key, the app uses a factual PR-title/repository sentence. All PR status and date information comes from GitHub. Generated text is labeled as AI-written; the PR remains the source of truth. Local memory caching makes revisits consistent on the same browser. Server caches and request limits are process-local; a shared durable store is needed for multi-instance deployment.

## Checks

```sh
npm test
npm run build
npx playwright install chromium
# With the dev server running:
node scripts/check-browser.mjs
```

To use an installed Chrome instead of Playwright's browser:

```sh
CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node scripts/check-browser.mjs
```

The browser check asserts actual movement, sprint speed, jump/landing, pause, bridge elevation, journal, replay, photo download, and fixture-based GitHub loading. It fails on browser runtime or shader errors. Screenshots are saved under `/tmp/mergegarden-*.png`.

## Production

Vercel builds the Vite frontend into `dist`. `api/index.ts` exports the Express API as a Vercel Function, and `vercel.json` routes `/api/*` to that function.

Set `GITHUB_TOKEN` in Vercel for public GitHub lookups. Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL` for AI memories, then deploy the updated repository. No `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_PASSWORD`, or `APP_ORIGIN` is needed.

Verify `/api/health` returns `{"ok":true}`, then enter a public GitHub username. Server caches and request limits are process-local and reset between function instances.

For a persistent Node host:

```sh
npm run build
NODE_ENV=production PORT=4317 npm start
```

## Visual implementation and known scope

The art is an original procedural first pass toward Zelda-inspired stylization: toon-lit trees, wind-driven grass, a cel-shaded gardener, water ripples, distant hills, foliage, and soft sunlight. The character is assembled and animated in code; it is not a finished externally authored/skinned game asset. Achieving the reference games' visual fidelity requires further asset production and art iteration.

The compact map uses analytic terrain, pond boundaries, tree collisions, and an arched bridge surface instead of Rapier. This fully supports the current fixed geometry; arbitrary imported collision meshes would require a physics integration. Camera tree occlusion is approximate. No combat, climbing, swimming, multiplayer, mobile touch controller, timeline, or private repository support is included.

See `IMPLEMENTATION_STATUS.md` for the second-pass audit and exact verification limits.

## Graphics and control update

Exploration now captures the mouse on entry/resume clicks: move the mouse to look, without holding a button. Escape releases capture and pauses. Menus and photo mode release the cursor automatically. After loading a public profile, click **Click to explore** if the browser requires a fresh gesture. Photo composition still uses drag-to-orbit so its controls remain clickable.

PR plants now have distinct geometry: draft = short leafy sprout; open = upright closed bud; merged = full colorful flower with a gold ground ring; closed-unmerged = smaller leaning, muted terracotta wildflower. The in-game legend explains these states. Replay Bloom is a historical animation: it temporarily closes the selected merged flower, frames it close-up, opens its petals, and restores exploration without altering GitHub data.

Gemini summaries now use canonical GitHub PR metadata, additions/deletions, and patches from up to 12 changed files (each patch is capped). The card shows a plain-language summary, change bullets, and coverage limitations. A configured `GEMINI_API_KEY` is still required for live model output. Without it, the card shows factual filenames and change counts. When GitHub data is unavailable, the card explicitly reports summary unavailability instead of inventing changes.
