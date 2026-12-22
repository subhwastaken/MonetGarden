import { captureMouse } from "../game/mouse";
import { worldFrame } from "../game/worldState";
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
const Garden = lazy(() => import("../world/Garden"));
import {
  useGame,
  openMemory,
  chime,
  startTimelapse,
  finishTimelapse,
  collectPetal,
  interactFish,
  setSelectedReviewer,
} from "../game/store";
import { buildTimeline } from "../data/timeline";
import {
  sample,
  flowerName,
  hash,
  newlyMerged,
  type Snapshot,
  type Contribution,
} from "../data/garden";
class WorldBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="world-error">
        This garden needs WebGL2. Try a browser with graphics acceleration
        enabled.<button onClick={() => location.reload()}>Try again</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function Icon({ name }: { name: string }) {
  return (
    <span aria-hidden="true">
      {(
        {
          leaf: "❧",
          sound: "♫",
          camera: "▣",
          book: "☷",
          pause: "Ⅱ",
          settings: "⚙",
          github: "⌘",
          arrow: "↗",
          moon: "☾",
          sun: "☀",
          grow: "❖",
          brush: "✎",
        } as Record<string, string>
      )[name] || name}
    </span>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <div className="scrim">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
          if (e.key === "Tab") {
            const els = ref.current?.querySelectorAll<HTMLElement>(
              "button,a,input,select",
            );
            if (!els?.length) return;
            const first = els[0],
              last = els[els.length - 1];
            if (
              e.shiftKey &&
              (document.activeElement === first ||
                document.activeElement === ref.current)
            ) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <button className="close" aria-label="Close" onClick={onClose}>
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
function Memory({ pr }: { pr: Contribution }) {
  const [details, setDetails] = useState<{
    changes?: string[];
    coverage?: string;
    stats?: { additions: number; deletions: number; changedFiles: number };
  }>({});
  const [memory, setMemory] = useState(""),
    [source, setSource] = useState("metadata"),
    [reviewers, setReviewers] = useState<string[]>([]);
  const sampleGarden = useGame((s) => s.snapshot.sample);
  useEffect(() => {
    const ctrl = new AbortController();
    setMemory("");
    setDetails({});
    setSource("metadata");
    setReviewers([]);
    if (sampleGarden) {
      setMemory(pr.description);
      return () => ctrl.abort();
    }
    const key =
      "mg-memory-v2-" +
      pr.id +
      "-" +
      pr.title +
      "-" +
      hash(pr.description+(pr.updated||pr.date));
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const value = JSON.parse(saved);
        setMemory(value.memory);
        setSource(value.source);
        setDetails(value);
        return () => ctrl.abort();
      }
    } catch {}
    fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: pr.title,
        repository: pr.repository,
        description: pr.description,
        url: pr.url || undefined,
      }),
      signal: ctrl.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        setMemory(data.memory);
        setSource(data.source);
        setDetails(data);
        try {
          localStorage.setItem(key, JSON.stringify(data));
        } catch {}
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setMemory(
            `Change summary unavailable. GitHub may be rate-limited. Open the original PR to read the changes.`,
          );
      });
    return () => ctrl.abort();
  }, [pr]);
  useEffect(() => {
    if (!pr.url) return;
    const ctrl = new AbortController();
    const url = new URL(pr.url);
    fetch("/api/pr" + url.pathname.replace("/pull/", "/"), {
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setReviewers(data?.reviewers || []))
      .catch(() => {});
    return () => ctrl.abort();
  }, [pr]);
  return (
    <>
      <p className="eyebrow">
        {sampleGarden ? "SAMPLE CONTRIBUTION" : "A CONTRIBUTION MEMORY"}{" "}
        <span className={"status status-" + pr.status}>
          {pr.status === "closed" ? "closed · unmerged" : pr.status}
        </span>
      </p>
      <div className={"flower-mark status-" + pr.status}>
        {pr.status === "merged"
          ? "✺"
          : pr.status === "open"
            ? "♧"
            : pr.status === "draft"
              ? "⚘"
              : "✾"}
      </div>
      <h2>{flowerName(pr)}</h2>
      <h3>{pr.title}</h3>
      <p className="repository">
        {pr.repository} ·{" "}
        {new Date(pr.date).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })}
      </p>
      <p className="memory-text">
        {sampleGarden ? pr.description : memory || "Gathering this memory…"}
      </p>
      <p className="summary-label">
        {source === "ai" ? "GEMINI · WHAT CHANGED" : "CHANGE DETAILS"}
      </p>
      {details.stats && (
        <p className="repository">
          {details.stats.changedFiles} files · +{details.stats.additions} / −
          {details.stats.deletions}
        </p>
      )}
      {details.changes && (
        <ul className="memory-changes">
          {details.changes.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
      {details.coverage && <small>{details.coverage}</small>}
      {source === "ai" && !sampleGarden && (
        <small>
          AI-written from GitHub metadata and patch excerpts. The original PR is
          the source of truth.
        </small>
      )}
      {reviewers.length > 0 && (
        <p className="repository">Reviewed by {reviewers.join(", ")}</p>
      )}
      <div className="actions">
        {pr.url && (
          <a className="primary" href={pr.url} target="_blank" rel="noreferrer">
            View pull request ↗
          </a>
        )}
        {pr.status === "merged" && (
          <button
            onClick={() =>
              useGame
                .getState()
                .set({ mode: "bloom", bloom: pr, bloomReplay: true })
            }
          >
            Replay bloom ✧
          </button>
        )}
      </div>
    </>
  );
}
export default function App() {
  const [mouseCaptured, setMouseCaptured] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 768px), (pointer: coarse) and (max-width: 1024px)").matches
      : false,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px), (pointer: coarse) and (max-width: 1024px)");
    const syncMobile = () => setIsMobile(mq.matches);
    mq.addEventListener("change", syncMobile);
    return () => mq.removeEventListener("change", syncMobile);
  }, []);
  useEffect(() => {
    const sync = () => setMouseCaptured(Boolean(document.pointerLockElement));
    document.addEventListener("pointerlockchange", sync);
    return () => document.removeEventListener("pointerlockchange", sync);
  }, []);
  const s = useGame();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState<{
    configured: boolean;
    login: string | null;
  }>({ configured: false, login: null });
  const request = useRef<AbortController | null>(null);
  const pending = useRef<Contribution[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [journalFilter, setJournalFilter] = useState("");
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [tlOpen, setTlOpen] = useState(false);
  const [tlMessage, setTlMessage] = useState("");
  const [intro, setIntro] = useState<"open" | "expanding" | "done">("open");
  useEffect(() => {
    if (intro !== "expanding") return;
    const t = window.setTimeout(() => setIntro("done"), s.reduced ? 0 : 1450);
    return () => window.clearTimeout(t);
  }, [intro, s.reduced]);
  useEffect(() => {
    fetch("/api/session")
      .then((r) => r.json())
      .then((data) => {
        setSession(data);
        if (data.login) setUsername(data.login);
      })
      .catch(() =>
        setNotice("GitHub service is offline. The sample garden is ready."),
      );
    const auth = new URLSearchParams(location.search).get("auth");
    if (auth === "failed")
      setError(
        "GitHub sign-in was cancelled or could not be completed. Please retry.",
      );
    if (auth === "unconfigured")
      setNotice(
        "GitHub sign-in needs an OAuth app. You can still explore any public profile.",
      );
    if (auth) history.replaceState({}, "", location.pathname);
  }, []);
  async function load(login: string) {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setBusy(true);
    setError("");
    setProgress({ loaded: 0, total: 0 });
    try {
      const r = await fetch("/api/garden/" + encodeURIComponent(login.trim()), {
        signal: ctrl.signal,
        headers: { Accept: "application/x-ndjson, application/json" },
      });
      const type = r.headers.get("content-type") || "";
      let data: Snapshot | null = null;
      if (type.includes("application/x-ndjson") && r.body) {
        const reader = r.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line) continue;
            let msg: any;
            try {
              msg = JSON.parse(line);
            } catch {
              continue;
            }
            if (msg.type === "progress") {
              const loaded = Number(msg.loaded) || 0;
              const total = Number(msg.total) || 0;
              setProgress({ loaded, total: Math.max(total, loaded) });
            } else if (msg.type === "done") {
              data = msg.snapshot as Snapshot;
            } else if (msg.type === "error") {
              throw Error(msg.error || "Could not load your garden.");
            }
          }
        }
      } else {
        const json = await r.json();
        if (!r.ok) throw Error(json.error || "Could not load your garden.");
        data = json as Snapshot;
      }
      if (!data) throw Error("GitHub returned an empty garden.");
      setProgress({ loaded: data.contributions.length, total: data.total });
      let discovered: number[] = [];
      try {
        discovered = JSON.parse(
          localStorage.getItem("mg-discovered-" + data.profile.login) || "[]",
        );
      } catch {}
      pending.current = [];
      s.set({
        snapshot: data,
        mode: "exploring",
        near: null,
        nearFish: false,
        nearPetal: null,
        selected: null,
        bloom: null,
        discovered,
        petals: [],
        reviews: {},
        timelapse: null,
        timelapseDate: null,
        cameraFocus: null,
        selectedReviewer: null,
      });
      setNotice(
        data.notice ||
          (data.contributions.length
            ? `Growing ${data.contributions.length} of ${data.total} public pull requests.`
            : "Your garden is ready. Public pull requests will grow here."),
      );
      chime();
    } catch (e) {
      if (!ctrl.signal.aborted) {
        setError((e as Error).message);
        setNotice("GitHub data could not be loaded. The garden is still available.");
      }
    } finally {
      if (request.current === ctrl) {
        setBusy(false);
        setProgress(null);
      }
    }
  }
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (s.snapshot.sample) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();
    let delay = 90000;
    async function poll() {
      if (document.hidden) {
        timer = setTimeout(poll, delay);
        return;
      }
      try {
        const r = await fetch(
          "/api/garden/" + encodeURIComponent(s.snapshot.profile.login),
          { signal: ctrl.signal },
        );
        if (!r.ok) throw Error();
        const next: Snapshot = await r.json();
        if (stopped) return;
        const current = useGame.getState();
        pending.current.push(
          ...newlyMerged(current.snapshot.contributions, next.contributions),
        );
        current.set({ snapshot: next });
        delay = 90000;
      } catch {
        delay = Math.min(delay * 2, 600000);
      }
      if (!stopped) timer = setTimeout(poll, delay);
    }
    timer = setTimeout(poll, delay);
    return () => {
      stopped = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [s.snapshot.profile.login, s.snapshot.sample]);
  useEffect(() => {
    if (s.mode === "exploring" && pending.current.length) {
      s.set({
        bloom: pending.current.shift()!,
        mode: "bloom",
        bloomReplay: false,
      });
    }
  }, [s.mode, s.snapshot]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 8000);
    return () => clearTimeout(t);
  }, [notice]);
  async function capture() {
    setCapturing(true);
    try {
      const source = document.querySelector("canvas");
      if (!source) throw Error("The garden is still loading.");
      const out = document.createElement("canvas");
      out.width = source.width;
      out.height = source.height;
      const ctx = out.getContext("2d")!;
      ctx.drawImage(source, 0, 0);
      ctx.font = `${Math.max(16, out.width / 65)}px Georgia`;
      ctx.fillStyle = "#fff8df";
      ctx.shadowColor = "#233a30";
      ctx.shadowBlur = 5;
      ctx.fillText(
        `Monet Merge Garden — Painted by ${s.snapshot.profile.login}`,
        out.width * 0.04,
        out.height * 0.94,
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error("Could not capture the garden.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mergegarden-${s.snapshot.profile.login}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Your garden photograph has been saved.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setCapturing(false);
    }
  }
  const close = () => s.set({ mode: "exploring" });
  if (isMobile) {
    return (
      <main className="desktop-only">
        <div className="monet-gallery-wall" />
        <div className="desktop-only-card">
          <div className="monet-frame desktop-only-frame">
            <img
              className="monet-painting"
              src="/monet-giverny.jpg"
              alt="Claude Monet's The Water-Lily Pond in Giverny (1899)"
            />
          </div>
          <p className="eyebrow">MONET MERGE GARDEN</p>
          <h1>Best experienced on a laptop or desktop.</h1>
          <p>
            This interactive 3D garden uses keyboard and mouse controls and
            isn’t optimized for mobile yet. Please open it on a laptop or
            desktop computer to step inside.
          </p>
        </div>
      </main>
    );
  }
  return (
    <main>
      <div className="world">
        <WorldBoundary>
          <Suspense
            fallback={<div className="world-error">Planting the garden…</div>}
          >
            <Garden />
          </Suspense>
        </WorldBoundary>
      </div>
      <div className="vignette" />
      {!s.worldReady && intro === "done" && (
        <div className="world-veil" role="status">
          <span>Planting the trees and flowers…</span>
        </div>
      )}
      {s.mode === "landing" && intro !== "done" && (
        <div
          className={`monet-intro ${intro === "expanding" ? "is-expanding" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="monet-intro-title"
        >
          <div className="monet-gallery-wall" />
          <div className="monet-stage">
            <button
              type="button"
              className="monet-frame-btn"
              aria-label="Step into the painting"
              onClick={() => {
                worldFrame.paintingEnterAt = performance.now();
                setIntro(s.reduced ? "done" : "expanding");
                chime();
              }}
            >
              <span className="monet-frame">
                <img
                  className="monet-painting"
                  src="/monet-giverny.jpg"
                  alt="Claude Monet's The Water-Lily Pond in Giverny (1899)"
                />
              </span>
            </button>
            <div className="monet-caption">
              <h2 id="monet-intro-title">MONET MERGE GARDEN</h2>
              <p className="monet-credit">
                after Claude Monet · <em>The Water-Lily Pond, 1899</em>
              </p>
              <button
                type="button"
                className="monet-intro-cta"
                onClick={() => {
                  worldFrame.paintingEnterAt = performance.now();
                  setIntro(s.reduced ? "done" : "expanding");
                  chime();
                }}
              >
                STEP INTO THE PAINTING
              </button>
              <small className="monet-prompt">
                Ready to enter the garden made by you?
              </small>
            </div>
          </div>
        </div>
      )}
      {s.mode === "landing" ? (
        <div className={`landing-layer ${intro === "done" ? "is-visible" : intro === "expanding" ? "is-revealing" : ""}`}>
          <header className="landing-header">
            <a className="brand" href="/">
              <span>Monet Merge Garden</span>
            </a>
            <span className="edition">A LITTLE WORLD, GROWN BY YOU</span>
          </header>
          <section className="landing">
            <p className="eyebrow">
              <span className="tiny-line" /> YOUR WORK. YOUR WORLD.
            </p>
            <h1>
              Good things
              <br />
              take <em>growing.</em>
            </h1>
            <p className="intro">
              Every contribution leaves something beautiful.
              <br />
              Step into a living garden of your open-source story.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void load(username);
              }}
            >
              <label htmlFor="username">PLANT YOUR GITHUB GARDEN</label>
              <div className="username">
                <span>@</span>
                <input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your-github-username"
                  autoComplete="username"
                  required
                  maxLength={39}
                />
                <button type="submit" disabled={busy}>
                  {busy
                    ? progress
                      ? `Growing… ${progress.loaded}/${progress.total || "…"}`
                      : "Growing…"
                    : "Enter garden ↗"}
                </button>
              </div>
            </form>
            {busy && progress && (
              <div className="loading-progress" role="status" aria-live="polite">
                <span>
                  Planting {progress.loaded} of {progress.total || "…"} pull requests
                </span>
                <div className="loading-track">
                  <i
                    style={{
                      width: `${progress.total ? Math.min(100, (progress.loaded / progress.total) * 100) : 8}%`,
                    }}
                  />
                </div>
              </div>
            )}
            <div className="entry-actions">
              <button
                className="text-button"
                onClick={() => {
                  s.set({
                    snapshot: sample,
                    mode: "exploring",
                    discovered: [],
                    petals: [],
                    reviews: {},
                    near: null,
                    timelapse: null,
                    timelapseDate: null,
                    cameraFocus: null,
                    selectedReviewer: null,
                    nearFish: false,
                    nearPetal: null,
                  });
                  captureMouse();
                  chime();
                }}
              >
                Explore the sample garden <span>→</span>
              </button>
              {session.login ? (
                <button
                  className="text-button"
                  onClick={() => load(session.login!)}
                >
                  Continue as {session.login}
                </button>
              ) : (
                <a href="/api/auth/login" className="text-button">
                  Sign in with GitHub ↗
                </a>
              )}
            </div>
            {!session.configured && (
              <small className="setup-note">
                Public gardens are ready. GitHub sign-in requires server
                configuration.
              </small>
            )}
            <small className="setup-note">
              Every pull request grows one plant. Music by Tozan (CC0).
            </small>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
          <footer className="landing-footer">
            <span>NO SCORES. NO STREAKS. JUST GROWTH.</span>
            <span>
              Wander a while. <i>Stay a little.</i>
            </span>
            <span>01 — THE GARDEN</span>
          </footer>
        </div>
      ) : (
        <>
          {s.mode !== "photo" && (
            <>
              <header className="hud">
                <button
                  className="brand text-button"
                  onClick={() => s.set({ mode: "paused" })}
                >
                  <span>Monet Merge Garden</span>
                </button>
                <div className="location">
                  <span>THE LILY GARDEN</span>
                  <small>
                    {s.snapshot.sample
                      ? "Sample garden"
                      : `Painted by ${s.snapshot.profile.login}`}
                  </small>
                </div>
                <div className="tools">
                  <button
                    aria-label={s.night ? "Switch to day garden" : "Switch to night garden"}
                    title={s.night ? "Day garden" : "Night garden"}
                    onClick={() => s.set({ night: !s.night })}
                  >
                    <Icon name={s.night ? "sun" : "moon"} />
                  </button>
                  <button
                    aria-label="Watch my garden grow"
                    title="Watch my garden grow (time-lapse)"
                    onClick={() => {
                      setTlMessage("");
                      setTlOpen(true);
                    }}
                  >
                    <Icon name="grow" />
                  </button>
                  <button
                    aria-label={s.muted ? "Unmute sound" : "Mute sound"}
                    title="Sound"
                    onClick={() => {
                      s.set({ muted: !s.muted });
                      chime();
                    }}
                  >
                    <Icon name={s.muted ? "♪" : "sound"} />
                    {s.muted && <sup>×</sup>}
                  </button>
                  <button
                    aria-label="Memory journal"
                    title="Memories (M)"
                    onClick={() => s.set({ mode: "journal" })}
                  >
                    <Icon name="book" />
                  </button>
                  <button
                    aria-label="Photo mode"
                    title="Photo mode (P)"
                    onClick={() => s.set({ mode: "photo" })}
                  >
                    <Icon name="camera" />
                  </button>
                  <button
                    aria-label="Settings"
                    title="Settings"
                    onClick={() => s.set({ mode: "paused" })}
                  >
                    <Icon name="settings" />
                  </button>
                </div>
              </header>
              <div className="plant-legend">
                <span>✺ Merged · full bloom</span>
                <span>♧ Open · bud</span>
                <span>⚘ Draft · sprout</span>
                <span>✾ Closed · wildflower</span>
              </div>
              <div className="compass">
                N<span>◇</span>S
              </div>
              <div className="garden-caption">
                <span className="eyebrow">A PLACE TO GROW</span>
                <h2>The Lily Garden</h2>
                <p>
                  {s.snapshot.contributions.length} of {s.snapshot.total} public
                  pull requests rooted · {s.snapshot.contributions.length}{" "}
                  plants
                </p>
              </div>
              <div className="controls">
                <span>
                  <kbd>W A S D</kbd> wander
                </span>
                <span>
                  <kbd>SHIFT</kbd> run
                </span>
                <span>
                  <kbd>SPACE</kbd> jump
                </span>
                <span>
                  <kbd>Esc</kbd> shows cursor · click butterflies
                </span>
              </div>
              <div className="discovered">
                ✧ {s.discovered.length} / {s.snapshot.contributions.length}
                <small>MEMORIES FOUND · {s.petals.length}/8 PETALS</small>
              </div>
            </>
          )}
          {s.mode === "exploring" && !mouseCaptured && (
            <button className="capture-mouse" onClick={() => captureMouse()}>
              Click to explore · capture mouse
            </button>
          )}
          {s.mode === "exploring" && (s.near || s.nearPetal != null || s.nearFish) && (
            <button
              className="interact"
              onClick={() => {
                if (s.near) openMemory(s.near);
                else if (s.nearPetal != null) collectPetal(s.nearPetal);
                else if (s.nearFish) interactFish();
              }}
            >
              <kbd>E</kbd>
              <span>
                {s.near
                  ? flowerName(s.near)
                  : s.nearPetal != null
                    ? "Golden petal"
                    : "Pond fish"}
                <small>
                  {s.near
                    ? "Discover a contribution"
                    : s.nearPetal != null
                      ? "Collect this keepsake"
                      : "Ripple the water and feed the fish"}
                </small>
              </span>
            </button>
          )}
          {tlOpen && s.mode === "exploring" && (
            <Modal title="Watch my garden grow" onClose={() => setTlOpen(false)}>
              <p className="eyebrow">A TIME-LAPSE OF YOUR GARDEN</p>
              <h2>Watch it grow.</h2>
              <p className="repository">
                {s.snapshot.contributions.length} pull requests replanted in date
                order over about 15 seconds.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  onClick={() => {
                    const plan = buildTimeline(s.snapshot.contributions, "30d");
                    if (plan.recentCount < 5) {
                      setTlMessage(
                        `Only ${plan.recentCount} pull request${plan.recentCount === 1 ? "" : "s"} in the last 30 days. Try All time instead.`,
                      );
                      return;
                    }
                    setTlOpen(false);
                    startTimelapse("30d");
                  }}
                >
                  Last 30 days
                </button>
                <button
                  onClick={() => {
                    setTlOpen(false);
                    startTimelapse("all");
                  }}
                >
                  All time
                </button>
              </div>
              {tlMessage && (
                <p className="error" role="status">
                  {tlMessage}{" "}
                  <button
                    className="text-button inline-link"
                    onClick={() => {
                      setTlMessage("");
                      setTlOpen(false);
                      startTimelapse("all");
                    }}
                  >
                    Play All time →
                  </button>
                </p>
              )}
            </Modal>
          )}
          {s.mode === "timelapse" && s.timelapse && s.timelapseDate != null && (
            <div className="timelapse-overlay" role="status" aria-live="polite">
              <p className="eyebrow">
                {s.timelapse.range === "30d" ? "LAST 30 DAYS" : "ALL TIME"} · WATCHING
                YOUR GARDEN GROW
              </p>
              <h2>
                {new Date(s.timelapseDate).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </h2>
              <div className="timelapse-track">
                <i
                  style={{
                    width: `${Math.max(0, Math.min(100, ((s.timelapseDate - s.timelapse.start) / Math.max(1, s.timelapse.end - s.timelapse.start)) * 100))}%`,
                  }}
                />
              </div>
              <button onClick={() => finishTimelapse()}>Skip time-lapse ⏭</button>
            </div>
          )}
          {s.mode === "review" && s.selectedReviewer && (
            <Modal title="Pull request reviewer" onClose={() => setSelectedReviewer(null)}>
              <p className="eyebrow">REVIEWER BUTTERFLY</p>
              <h2>@{s.selectedReviewer.login}</h2>
              <p className="repository">
                Reviewed “{s.selectedReviewer.pr.title}” in{" "}
                {s.selectedReviewer.pr.repository}.
              </p>
              <div className="actions">
                <a
                  className="primary"
                  href={`https://github.com/${s.selectedReviewer.login}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View {s.selectedReviewer.login}'s GitHub profile ↗
                </a>
                <button onClick={() => setSelectedReviewer(null)}>
                  Back to garden
                </button>
              </div>
            </Modal>
          )}
          {s.mode === "memory" && s.selected && (
            <Modal title="Contribution memory" onClose={close}>
              <Memory pr={s.selected} />
            </Modal>
          )}
          {s.mode === "journal" && (
            <Modal title="Memory journal" onClose={close}>
              <p className="eyebrow">YOUR OPEN-SOURCE STORY</p>
              <h2>A book of little things.</h2>
              <p className="repository">
                Showing {s.snapshot.contributions.length} of {s.snapshot.total}{" "}
                public pull requests. Recent updates first.
              </p>
              <input
                className="journal-search"
                aria-label="Search memories"
                placeholder="Find a contribution or repository…"
                value={journalFilter}
                onChange={(e) => setJournalFilter(e.target.value)}
              />
              <div className="journal">
                {s.snapshot.contributions
                  .filter((p) =>
                    (p.title + " " + p.repository)
                      .toLowerCase()
                      .includes(journalFilter.toLowerCase()),
                  )
                  .map((p) => (
                    <button key={p.id} onClick={() => openMemory(p)}>
                      <span className="journal-flower">✳</span>
                      <span>
                        <strong>{p.title}</strong>
                        <small>
                          {p.repository} · {p.status}
                        </small>
                      </span>
                      <span>↗</span>
                    </button>
                  ))}
                {!s.snapshot.contributions.length && (
                  <p>
                    Your first public pull request will find a home here. Enjoy
                    the garden in the meantime.
                  </p>
                )}
              </div>
            </Modal>
          )}
          {s.mode === "paused" && (
            <Modal title="Garden settings" onClose={close}>
              <p className="eyebrow">TAKE YOUR TIME</p>
              <h2>A moment of quiet.</h2>
              <div className="settings">
                <label>
                  Sound{" "}
                  <input
                    type="checkbox"
                    checked={!s.muted}
                    onChange={(e) => {
                      s.set({ muted: !e.target.checked });
                      chime();
                    }}
                  />
                </label>
                <label>
                  Volume{" "}
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".05"
                    value={s.volume}
                    onChange={(e) => s.set({ volume: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Reduced motion{" "}
                  <input
                    type="checkbox"
                    checked={s.reduced}
                    onChange={(e) => s.set({ reduced: e.target.checked })}
                  />
                </label>
                <label>
                  Night garden{" "}
                  <input
                    type="checkbox"
                    checked={s.night}
                    onChange={(e) => s.set({ night: e.target.checked })}
                  />
                </label>
                <label>
                  <span>
                    Canvas finish{" "}
                    {s.night && <small>(light mode only)</small>}
                  </span>
                  <input
                    type="checkbox"
                    checked={s.painting && !s.night}
                    disabled={s.night}
                    onChange={(e) => s.set({ painting: e.target.checked })}
                  />
                </label>
                <label>
                  Graphics{" "}
                  <select
                    value={s.quality}
                    onChange={(e) =>
                      s.set({ quality: e.target.value as "high" | "low" })
                    }
                  >
                    <option value="high">Lush</option>
                    <option value="low">Lightweight</option>
                  </select>
                </label>
              </div>
              <div className="actions">
                <button
                  onClick={() => {
                    s.set({ mode: "exploring" });
                    setTlMessage("");
                    setTlOpen(true);
                  }}
                >
                  Watch my garden grow ❖
                </button>
              </div>
              <div className="actions">
                <button className="primary" onClick={close}>
                  Back to the garden →
                </button>
                <button onClick={() => s.set({ mode: "landing", near: null })}>
                  Change garden
                </button>
                {session.login && (
                  <button
                    onClick={async () => {
                      const r = await fetch("/api/auth/logout", {
                        method: "POST",
                      });
                      if (r.ok) {
                        setSession({ ...session, login: null });
                        s.set({ mode: "landing" });
                      } else setNotice("Sign-out failed. Please retry.");
                    }}
                  >
                    Sign out of GitHub
                  </button>
                )}
              </div>
              <p className="repository">
                Move: WASD · Run: Shift · Jump: Space
                <br />
                Look: move mouse (click garden to capture) · Memories: M ·
                Photo: P · Pause: Esc
                <br />
                Music: “Peaceful Tune 2” by Tozan (CC0, OpenGameArt).
                Character: original Monet Merge Garden adventurer.
              </p>
            </Modal>
          )}
          {s.mode === "photo" && (
            <div className="photo-controls">
              <span>
                PHOTO MODE <small>Drag to compose · scroll to zoom · click a butterfly for reviewers</small>
              </span>
              <button onClick={capture} disabled={capturing}>
                {capturing ? "Saving…" : "Capture painting ↗"}
              </button>
              <button onClick={close}>Return · P</button>
            </div>
          )}
          {s.mode === "bloom" && (
            <div className="bloom-caption">
              <p className="eyebrow">
                {s.bloomReplay
                  ? "A BLOOM, REMEMBERED · REPLAY"
                  : "SOMETHING BEAUTIFUL HAS GROWN"}
              </p>
              <h2>{s.bloom?.title}</h2>
              <p>{s.bloom?.repository} · Merged contribution</p>
              <button onClick={() => s.set({ mode: "exploring", bloom: null })}>
                Return to garden →
              </button>
            </div>
          )}
        </>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </main>
  );
}
