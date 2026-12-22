import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { useGame, cacheReviews } from "../game/store";
import { butterflyTargets, playerPosition, worldFrame } from "../game/worldState";
import {
  flowerPositionMap,
  terrain,
  hash,
  type Contribution,
} from "../data/garden";

const inflight = new Set<number>();
const attempted = new Map<number, number>();
function prPath(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== "github.com") return null;
    const m = u.pathname.match(/^\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)$/);
    return m ? { owner: m[1], repo: m[2], number: m[3] } : null;
  } catch {
    return null;
  }
}
function isBot(login: string) {
  return /\[bot\]$/i.test(login) || /-bot$/i.test(login);
}
function butterflyColor(login: string) {
  const palette = ["#f6c667", "#e59cc4", "#9fd5ea", "#c6a7f0", "#f29b7e", "#bfe39a", "#fff1a8"];
  return palette[hash(login.toLowerCase()) % palette.length];
}
function Butterfly({
  pr,
  login,
  index,
  x,
  y,
  z,
}: {
  pr: Contribution;
  login: string;
  index: number;
  x: number;
  y: number;
  z: number;
}) {
  const group = useRef<T.Group>(null);
  const wingL = useRef<T.Group>(null);
  const wingR = useRef<T.Group>(null);
  const reduced = useGame((s) => s.reduced);
  const color = useMemo(() => butterflyColor(login), [login]);
  const phase = useMemo(() => hash(login + pr.id) % 628 / 100, [login, pr.id]);
  useEffect(() => {
    const target = { object: group.current!, login, pr };
    butterflyTargets.push(target);
    return () => {
      const i = butterflyTargets.indexOf(target);
      if (i >= 0) butterflyTargets.splice(i, 1);
    };
  }, [login, pr]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.elapsedTime * (reduced ? 0.25 : 1) + phase;
    const angle = t * 0.55 + index * 1.3;
    const orbit = 0.55 + (index % 3) * 0.12;
    group.current.position.set(
      x + Math.cos(angle) * orbit,
      y + 0.42 + Math.sin(t * 1.8 + index) * 0.12,
      z + Math.sin(angle) * orbit,
    );
    group.current.rotation.y = -angle + Math.PI / 2;
    const flap = Math.sin(t * 12 + index) * 0.85;
    if (wingL.current) wingL.current.rotation.y = -0.5 - flap * 0.6;
    if (wingR.current) wingR.current.rotation.y = 0.5 + flap * 0.6;
    const hovered =
      worldFrame.hoverButterfly?.login === login &&
      worldFrame.hoverButterfly?.prId === pr.id;
    const s = hovered ? 1.35 : 1;
    group.current.scale.setScalar(T.MathUtils.lerp(group.current.scale.x, s, 0.2));
  });
  const wingGeo = useMemo(() => {
    const shape = new T.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.16, 0.18, 0.3, 0.1, 0.26, -0.02);
    shape.bezierCurveTo(0.24, -0.12, 0.12, -0.16, 0.12, -0.22);
    shape.bezierCurveTo(0.08, -0.12, 0.02, -0.06, 0, 0);
    return new T.ShapeGeometry(shape, 6);
  }, []);
  useEffect(() => () => wingGeo.dispose(), [wingGeo]);
  return (
    <group ref={group}>
      <group ref={wingL}>
        <mesh geometry={wingGeo} rotation={[0, 0, 0]} position={[0, 0, 0]}>
          <meshBasicMaterial color={color} side={T.DoubleSide} transparent opacity={0.95} />
        </mesh>
      </group>
      <group ref={wingR} scale={[-1, 1, 1]}>
        <mesh geometry={wingGeo}>
          <meshBasicMaterial color={color} side={T.DoubleSide} transparent opacity={0.95} />
        </mesh>
      </group>
      <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.018, 0.14, 3, 6]} />
        <meshBasicMaterial color="#2f2a2a" />
      </mesh>
      {/* Generous invisible hit target for pointer-lock clicks. */}
      <mesh>
        <sphereGeometry args={[0.34, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function Butterflies() {
  const prs = useGame((s) => s.snapshot.contributions);
  const reviews = useGame((s) => s.reviews);
  const sample = useGame((s) => s.snapshot.sample);
  const timer = useRef(0);
  const cooldown = useRef<Map<number, number>>(new Map());
  useFrame((_, delta) => {
    if (sample) return;
    timer.current += delta;
    if (timer.current < 0.5) return;
    timer.current = 0;
    if (inflight.size >= 2) return;
    const now = performance.now();
    for (const pr of prs) {
      if (reviews[pr.id] !== undefined || inflight.has(pr.id)) continue;
      if ((cooldown.current.get(pr.id) || 0) > now) continue;
      const path = prPath(pr.url);
      if (!path) continue;
      const [x, , z] = flowerPositionsFor(prs).get(pr.id) || [0, 0, 0];
      const d = Math.hypot(playerPosition.x - x, playerPosition.z - z);
      if (d > 7) continue;
      inflight.add(pr.id);
      fetch(`/api/pr/${path.owner}/${path.repo}/${path.number}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((data) => {
          const author = (pr.author || "").toLowerCase();
          const list: string[] = Array.isArray(data?.reviewers) ? data.reviewers : [];
          const filtered = list
            .filter((v) => typeof v === "string" && v && !isBot(v) && v.toLowerCase() !== author)
            .slice(0, 5);
          cacheReviews(pr.id, [...new Set(filtered)]);
          attempted.set(pr.id, now);
        })
        .catch(() => {
          // Keep the garden alive on API errors/rate limits; retry later.
          cooldown.current.set(pr.id, now + 60000);
        })
        .finally(() => inflight.delete(pr.id));
      if (inflight.size >= 2) break;
    }
  });
  const map = useMemo(() => flowerPositionMap(prs), [prs]);
  const items: { pr: Contribution; login: string; index: number; x: number; y: number; z: number }[] = [];
  for (const pr of prs) {
    const list = reviews[pr.id];
    if (!list || !list.length) continue;
    const pos = map.get(pr.id);
    if (!pos) continue;
    list.slice(0, 5).forEach((login, index) => {
      items.push({
        pr,
        login,
        index,
        x: pos[0],
        y: terrain(pos[0], pos[2]) + 1.15,
        z: pos[2],
      });
    });
  }
  return (
    <group>
      {items.map((it) => (
        <Butterfly
          key={`${it.pr.id}-${it.login}`}
          pr={it.pr}
          login={it.login}
          index={it.index}
          x={it.x}
          y={it.y}
          z={it.z}
        />
      ))}
    </group>
  );
}
function flowerPositionsFor(prs: Contribution[]) {
  return flowerPositionMap(prs);
}
