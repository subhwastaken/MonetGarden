<div align="center">

# Monet Merge Garden

### Good things take growing.

Your pull requests, planted in a little world you can wander.

[**Step into the garden ↗**](https://monetgarden.vercel.app/)

<br />

<img src="public/monet-giverny.jpg" alt="Claude Monet’s The Water-Lily Pond, Giverny (1899): a green Japanese bridge over a pond of water lilies" width="680" />

<sub>Claude Monet · <em>The Water-Lily Pond</em> · 1899<br />
The painting that started this garden. <a href="https://artsandculture.google.com/usergallery/impressionism-monet-s-lily-garden-in-giverny/ggKyII_ttwaVIA">Explore the inspiration</a>.</sub>

<br /><br />

**NO SCORES. NO STREAKS. JUST GROWTH.**

</div>

---

## A different way to look at your work

A draft you almost abandoned. A fix that finally merged. A small contribution to someone else’s project.

Monet Merge Garden gives those moments a place. Enter a GitHub username, step through the painting, and walk among flowers grown from public pull requests. Cross the bridge. Find a familiar change. Stay until the fireflies come out.

You can also explore the sample garden without a token or account.

## What grows here

| Your contribution | Its place in the garden |
| :--- | :--- |
| Draft pull request | A small leafy sprout |
| Open pull request | A closed bud, still becoming |
| Merged pull request | A full bloom with a golden glow |
| Closed without merging | A muted wildflower—still part of the story |

Each public pull request gets one plant, up to 1,000 per garden. Plants gather around their repository boards, so projects become places you can return to.

## Take the long way around

- **Through the frame.** Begin with Monet’s painting, then move into a playable 3D garden inspired by its bridge and pond.
- **A change, remembered.** Approach a flower to revisit its pull request. Open the journal or replay a bloom.
- **Watch it grow.** Play a timeline of your contributions across the last 30 days or all available history.
- **After sunset.** Switch to night for fireflies and a quieter view of the water. Try the optional painterly filter in daylight.
- **Something to take home.** Compose a photograph and download a PNG of your garden.
- **A little music.** Turn on Tozan’s *Peaceful Tune 2*, with footsteps, splashes, and bloom chimes made in the browser.

## Find your footing

Built for a desktop browser with a keyboard, mouse, and WebGL2.

| Input | Action |
| :--- | :--- |
| WASD / arrow keys | Walk |
| Shift | Run |
| Space | Jump |
| Move mouse after clicking into the garden | Look around |
| Mouse wheel | Zoom |
| E | Open a nearby flower |
| M | Open the memory journal |
| P | Enter photo mode |
| Escape | Release the mouse / pause / close |

Photo mode uses drag-to-orbit. Sound starts muted; enable it in the HUD or settings. If the browser releases the pointer after loading a profile, click **Click to explore** to resume.

## Plant it on your machine

```sh
npm install
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite serves the frontend and proxies `/api` to Express on port 4317.

For live GitHub data or AI memories, copy the environment template:

```sh
cp .env.example .env
```

| Variable | What it does |
| :--- | :--- |
| `GITHUB_TOKEN` | Server-side PAT for public GitHub lookups with higher rate limits |
| `GEMINI_API_KEY` | Optional AI summaries of pull request changes |
| `GEMINI_MODEL` | Optional model override; defaults to `gemini-2.5-flash` |

**No GitHub sign-in is required.** Visitors enter a public username. There is no OAuth app or session password to configure. Keep tokens on the server; never prefix secrets with `VITE_`.

## The stories inside the flowers

GitHub supplies the pull request status, dates, and change details. With Gemini configured, the memory card adds a short AI-labeled summary based on canonical PR metadata and excerpts from up to 12 changed files.

Without Gemini, the card uses factual metadata and available file-change counts. Coverage is disclosed, patches may be truncated, and the original pull request remains the source of truth. If GitHub cannot supply the details, the card says so.

## Give it a home

### Vercel

The repository contains both halves of the deployment:

- Vite builds the frontend into `dist`.
- `api/index.ts` exports the Express backend as a Vercel Function.
- `vercel.json` routes `/api/*` to that function.

Set `GITHUB_TOKEN` in the Vercel project’s environment variables. Add the Gemini variables if you want AI memories, then deploy. `APP_ORIGIN`, OAuth credentials, and `SESSION_PASSWORD` are not needed.

Check `/api/health` for `{"ok":true}`, then try a GitHub username.

### A Node server

```sh
npm run build
NODE_ENV=production PORT=4317 npm start
```

Serve the app behind HTTPS. API caches and rate limits live in memory per process; multiple instances do not share them.

## Tend the garden

```sh
npm test
npm run build
```

Tests cover contribution data, garden placement, GitHub pagination, API behavior, error messages, and startup of the compiled API in plain Node.js.

For browser checks, start the development server, then run:

```sh
npx playwright install chromium
npm run test:browser
```

Or use an installed Chrome:

```sh
CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:browser
```

The browser script checks movement, sprinting, jumping, pause, bridge traversal, the journal, bloom replay, photo downloads, and fixture-based GitHub loading. Screenshots go to `/tmp/mergegarden-*.png`.

## Under the leaves

**React · TypeScript · Three.js · React Three Fiber · Zustand · Express · Vite**

The scenery and gardener are built from procedural geometry. Movement uses terrain and collision calculations for this garden’s fixed layout. This is a single-player desktop experience; private repositories and mobile touch controls are outside its current scope. GitHub can limit requests, and gardens include at most 1,000 public authored PRs.

## Acknowledgments

- **The painting:** Claude Monet’s *The Water-Lily Pond* (1899), shown above and used as the browser favicon. The original image stays in [`public/monet-giverny.jpg`](public/monet-giverny.jpg).
- **The music:** [*Peaceful Tune 2* by Tozan](https://opengameart.org/content/peaceful-tune-2), released under CC0.
- **The character and sounds:** original procedural character work and browser-synthesized sound effects. See [asset credits](public/CREDITS.md).

---

<div align="center">

*Every contribution leaves something beautiful.*

[Wander a while. ↗](https://monetgarden.vercel.app/)

</div>
