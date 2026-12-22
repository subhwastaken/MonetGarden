import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { useGame } from "../game/store";
import { worldFrame } from "../game/worldState";
import {
  flowerPositionMap,
  terrain,
  hash,
  eventDate,
  random,
  type Contribution,
} from "../data/garden";
import {
  centerGeometry,
  headGeometry,
  leafGeometry,
  stemGeometry,
  type HeadKind,
} from "./flowerModel";

type Entry = {
  pr: Contribution;
  x: number;
  y: number;
  z: number;
  time: number;
  status: Contribution["status"];
  height: number;
  kind: HeadKind | "none";
  yaw: number;
  leanX: number;
  leanZ: number;
  droop: number;
  headScale: number;
  leafCount: number;
  leafScale: number;
  seed: number;
};
const palette = [
  "#fff8e8",
  "#fff6df",
  "#fdf1cf",
  "#fffbe8",
  "#f8e08f",
  "#a9d3ec",
  "#c9b9ee",
  "#f7c9d4",
  "#ffe9b8",
];
const HEADS: HeadKind[] = ["bloom", "cup", "bud"];

function FlowersInner({ entries }: { entries: Entry[] }) {
  const n = Math.max(entries.length, 1);
  const quality = useGame((s) => s.quality);
  const reduced = useGame((s) => s.reduced);
  const high = quality === "high";
  const geom = useMemo(
    () => ({
      stem: stemGeometry(high),
      leaf: leafGeometry(high),
      bloom: headGeometry("bloom", high),
      cup: headGeometry("cup", high),
      bud: headGeometry("bud", high),
      center: centerGeometry(high),
    }),
    [high],
  );
  useEffect(
    () => () => {
      Object.values(geom).forEach((g) => g.dispose());
    },
    [geom],
  );
  const stems = useRef<T.InstancedMesh>(null);
  const leaves = useRef<T.InstancedMesh>(null);
  const bloomRef = useRef<T.InstancedMesh>(null);
  const cupRef = useRef<T.InstancedMesh>(null);
  const budRef = useRef<T.InstancedMesh>(null);
  const centers = useRef<T.InstancedMesh>(null);
  const bloomMat = useRef<T.MeshStandardMaterial>(null);
  const cupMat = useRef<T.MeshStandardMaterial>(null);
  const budMat = useRef<T.MeshStandardMaterial>(null);
  const centerMat = useRef<T.MeshStandardMaterial>(null);
  const leafMat = useRef<T.MeshStandardMaterial>(null);
  const glowMat = useRef<T.PointsMaterial>(null);

  // Soft radial golden halo texture shared by all fully bloomed (merged) flowers.
  const glow = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255, 224, 130, 0.95)");
    g.addColorStop(0.35, "rgba(255, 200, 96, 0.45)");
    g.addColorStop(0.7, "rgba(244, 178, 84, 0.12)");
    g.addColorStop(1, "rgba(244, 178, 84, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(c);
    const positions = new Float32Array(n * 3);
    const geomGlow = new T.BufferGeometry();
    geomGlow.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    return { tex, geomGlow };
  }, [n]);
  useEffect(
    () => () => {
      glow.tex.dispose();
      glow.geomGlow.dispose();
    },
    [glow],
  );

  const headMesh = (kind: HeadKind) =>
    kind === "bloom" ? bloomRef.current : kind === "cup" ? cupRef.current : budRef.current;

  const buckets = useRef<Int8Array>(new Int8Array(n).fill(0));
  const visible = useRef<Uint8Array>(new Uint8Array(n).fill(1));
  const growStart = useRef<Map<number, number>>(new Map());
  const dirty = useRef({ heads: true, leaves: true, centers: true, stems: true });
  const lastCam = useRef(new T.Vector3(999, 999, 999));
  const lodTimer = useRef(0);
  const lastTimelapse = useRef<{ active: boolean; date: number | null }>({ active: false, date: null });
  const dummy = useMemo(() => new T.Object3D(), []);
  const euler = useMemo(() => new T.Euler(), []);
  const qPlant = useMemo(() => new T.Quaternion(), []);
  const qExtra = useMemo(() => new T.Quaternion(), []);
  const qHead = useMemo(() => new T.Quaternion(), []);
  const qYaw = useMemo(() => new T.Quaternion(), []);
  const qTilt = useMemo(() => new T.Quaternion(), []);
  const qLeaf = useMemo(() => new T.Quaternion(), []);
  const axisY = useMemo(() => new T.Vector3(0, 1, 0), []);
  const axisX = useMemo(() => new T.Vector3(1, 0, 0), []);
  const top = useMemo(() => new T.Vector3(), []);
  const leafPos = useMemo(() => new T.Vector3(), []);

  const hide = (mesh: T.InstancedMesh | null, index: number) => {
    if (!mesh) return;
    dummy.position.set(0, 0, 0);
    dummy.quaternion.set(0, 0, 0, 1);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };

  const applyFlower = (i: number, bucket: number, grow: number, show: boolean) => {
    const e = entries[i];
    const s = show ? grow : 0;
    const h = Math.max(0.001, e.height * s);
    euler.set(e.leanX, e.yaw, e.leanZ);
    qPlant.setFromEuler(euler);
    // Stem
    if (!show) hide(stems.current, i);
    else {
      dummy.position.set(e.x, e.y, e.z);
      dummy.quaternion.copy(qPlant);
      dummy.scale.set(s || 0.0001, h, s || 0.0001);
      dummy.updateMatrix();
      stems.current?.setMatrixAt(i, dummy.matrix);
    }
    // Top of the stem in world space
    top.set(0, h + 0.01, 0).applyQuaternion(qPlant);
    top.x += e.x;
    top.y += e.y;
    top.z += e.z;
    // Head rotation: plant lean plus a soft droop for closed buds.
    euler.set(e.droop, 0, 0);
    qExtra.setFromEuler(euler);
    qHead.copy(qPlant).multiply(qExtra);
    for (const kind of HEADS) {
      const mesh = headMesh(kind);
      if (!mesh) continue;
      if (!show || e.kind !== kind) {
        hide(mesh, i);
        continue;
      }
      const hs = s * e.headScale;
      dummy.position.copy(top);
      dummy.quaternion.copy(qHead);
      dummy.scale.set(hs, hs, hs);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    // Seed centre
    if (!show || (e.kind !== "bloom" && e.kind !== "cup")) hide(centers.current, i);
    else if (centers.current) {
      const cs = s * e.headScale * (e.kind === "bloom" ? 1 : 0.55);
      dummy.position.copy(top);
      dummy.quaternion.copy(qHead);
      dummy.scale.set(cs, cs, cs);
      dummy.updateMatrix();
      centers.current.setMatrixAt(i, dummy.matrix);
    }
    // Subtle golden halo for fully bloomed (merged) flowers.
    const gPos = glow.geomGlow.attributes.position as T.BufferAttribute;
    if (show && e.status === "merged" && e.kind === "bloom") {
      gPos.setXYZ(i, top.x, top.y + 0.06, top.z);
    } else {
      gPos.setXYZ(i, 0, -9999, 0);
    }
    // Leaves
    for (let k = 0; k < 3; k++) {
      const idx = i * 3 + k;
      if (!show || k >= e.leafCount || bucket === 2) {
        hide(leaves.current, idx);
        continue;
      }
      const ly = h * (e.kind === "none" ? 0.24 + k * 0.15 : 0.12 + k * 0.26);
      const yaw = k * 2.5 + e.seed;
      qYaw.setFromAxisAngle(axisY, yaw);
      qTilt.setFromAxisAngle(axisX, 0.48 + k * 0.14);
      qLeaf.copy(qPlant).multiply(qYaw).multiply(qTilt);
      leafPos
        .set(Math.sin(yaw) * 0.02, ly, Math.cos(yaw) * 0.02)
        .applyQuaternion(qPlant);
      const ls = s * e.leafScale * (e.kind === "none" ? 0.8 : 1);
      dummy.position.set(e.x + leafPos.x, e.y + leafPos.y, e.z + leafPos.z);
      dummy.quaternion.copy(qLeaf);
      dummy.scale.set(ls, ls, ls);
      dummy.updateMatrix();
      leaves.current?.setMatrixAt(idx, dummy.matrix);
    }
    dirty.current.stems = true;
    dirty.current.heads = true;
    dirty.current.leaves = true;
    dirty.current.centers = true;
  };

  // Initial colors and matrices
  useEffect(() => {
    const c = new T.Color();
    const base = new T.Color();
    const closedTint = new T.Color("#e2d2aa");
    entries.forEach((e, i) => {
      const r = random(hash("flower-color:" + e.pr.id + ":" + e.pr.repository));
      const v1 = r() - 0.5;
      const v2 = r() - 0.5;
      const raw =
        e.status === "closed"
          ? "#d8c598"
          : e.status === "draft"
            ? "#86b45c"
            : palette[hash(e.pr.id + ":" + e.pr.repository) % palette.length];
      base.set(raw);
      if (e.status !== "closed") base.offsetHSL(v1 * 0.02, v2 * 0.05, v2 * 0.04);
      else base.lerp(closedTint, 0.3);
      for (const kind of HEADS) {
        const mesh = headMesh(kind);
        if (!mesh) continue;
        mesh.setColorAt(i, c.copy(base));
      }
      if (stems.current) {
        c.set(e.status === "closed" ? "#8f9a63" : e.status === "draft" ? "#79a856" : "#5c8a45");
        c.offsetHSL(v1 * 0.015, 0, v2 * 0.05);
        stems.current.setColorAt(i, c);
      }
      if (leaves.current) {
        c.set(e.status === "closed" ? "#9fae72" : e.status === "draft" ? "#86b45c" : "#6fa24e");
        c.offsetHSL(v1 * 0.018, 0, v2 * 0.055);
        for (let k = 0; k < 3; k++) leaves.current.setColorAt(i * 3 + k, c);
      }
      if (centers.current) {
        c.set(e.status === "open" ? "#e3b043" : "#f2c14e");
        c.offsetHSL(0, 0, v2 * 0.05);
        centers.current.setColorAt(i, c);
      }
    });
    const meshes = [bloomRef.current, cupRef.current, budRef.current, stems.current, leaves.current, centers.current];
    meshes.forEach((m) => {
      if (m && m.instanceColor) m.instanceColor.needsUpdate = true;
    });
    // Place all flowers before the first paint.
    entries.forEach((_, i) => {
      buckets.current[i] = 0;
      visible.current[i] = 1;
      applyFlower(i, 0, 1, true);
    });
    flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, quality]);

  function flush() {
    if (stems.current && dirty.current.stems) stems.current.instanceMatrix.needsUpdate = true;
    if (leaves.current && dirty.current.leaves) leaves.current.instanceMatrix.needsUpdate = true;
    if (bloomRef.current && dirty.current.heads) bloomRef.current.instanceMatrix.needsUpdate = true;
    if (cupRef.current && dirty.current.heads) cupRef.current.instanceMatrix.needsUpdate = true;
    if (budRef.current && dirty.current.heads) budRef.current.instanceMatrix.needsUpdate = true;
    if (centers.current && dirty.current.centers) centers.current.instanceMatrix.needsUpdate = true;
    glow.geomGlow.attributes.position.needsUpdate = true;
    dirty.current = { heads: false, leaves: false, centers: false, stems: false };
    for (const m of [bloomRef.current, cupRef.current, budRef.current, centers.current, leaves.current, stems.current]) {
      if (m) m.boundingSphere = null as unknown as T.Sphere;
    }
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const tl = worldFrame.timelapseActive;
    const tlDate = worldFrame.timelapseDate ?? Infinity;
    const last = lastTimelapse.current;
    const modeChanged = tl !== last.active || (tl && tlDate !== last.date);
    if (modeChanged) {
      let changed = false;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const show = !tl || e.time <= tlDate;
        if (Boolean(visible.current[i]) !== show) {
          visible.current[i] = show ? 1 : 0;
          const b = buckets.current[i] >= 0 ? buckets.current[i] : 0;
          if (show && tl && !reduced) {
            growStart.current.set(i, now);
            applyFlower(i, b, 0.08, true);
          } else {
            growStart.current.delete(i);
            applyFlower(i, b, 1, show);
          }
          changed = true;
        }
      }
      if (changed) flush();
      last.active = tl;
      last.date = tl && Number.isFinite(tlDate) ? tlDate : null;
    }
    // Grow animations for newly appeared time-lapse flowers.
    if (growStart.current.size) {
      for (const [i, start] of growStart.current) {
        const t = Math.min(1, (now - start) / 500);
        const eased = 1 - Math.pow(1 - t, 3);
        applyFlower(i, buckets.current[i] >= 0 ? buckets.current[i] : 0, 0.08 + 0.92 * eased, true);
        if (t >= 1) growStart.current.delete(i);
      }
      flush();
    }
    // Distance LOD updates, throttled.
    lodTimer.current += dt;
    const camera = state.camera.position;
    if (lodTimer.current > 0.35 && camera.distanceToSquared(lastCam.current) > 4) {
      lodTimer.current = 0;
      lastCam.current.copy(camera);
      let changed = false;
      for (let i = 0; i < entries.length; i++) {
        if (!visible.current[i]) continue;
        const e = entries[i];
        const d = Math.hypot(e.x - camera.x, e.z - camera.z);
        const b = d < 16 ? 0 : d < 34 ? 1 : 2;
        if (b !== buckets.current[i]) {
          buckets.current[i] = b;
          applyFlower(i, b, 1, true);
          changed = true;
        }
      }
      if (changed) flush();
    }
    // Keep petal emissive subtle so each flower's real colors & petal creases stay crisp at night.
    // Warm golden centers provide the luminous night glow.
    const night = worldFrame.nightProgress;
    if (bloomMat.current) bloomMat.current.emissiveIntensity = 0.03 + night * 0.05;
    if (cupMat.current) cupMat.current.emissiveIntensity = night * 0.04;
    if (budMat.current) budMat.current.emissiveIntensity = night * 0.03;
    if (centerMat.current) centerMat.current.emissiveIntensity = 0.14 + night * 0.95;
    if (leafMat.current) leafMat.current.emissiveIntensity = night * 0.06;
    if (glowMat.current) {
      const pulse = 0.92 + Math.sin(state.clock.elapsedTime * 1.4) * 0.08;
      glowMat.current.opacity = (0.28 + night * 0.34) * pulse;
    }
    void state.clock;
  });

  return (
    <group>
      <instancedMesh ref={stems} args={[geom.stem, undefined, n]} frustumCulled={false} castShadow={high}>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[geom.leaf, undefined, n * 3]} frustumCulled={false}>
        <meshStandardMaterial
          ref={leafMat}
          color="#ffffff"
          vertexColors
          roughness={0.8}
          side={T.DoubleSide}
          emissive="#2a4a1d"
          emissiveIntensity={0}
        />
      </instancedMesh>
      <instancedMesh ref={bloomRef} args={[geom.bloom, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial
          ref={bloomMat}
          color="#ffffff"
          vertexColors
          roughness={0.62}
          metalness={0}
          side={T.DoubleSide}
          emissive="#c9c2df"
          emissiveIntensity={0.03}
        />
      </instancedMesh>
      <instancedMesh ref={cupRef} args={[geom.cup, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial
          ref={cupMat}
          color="#ffffff"
          vertexColors
          roughness={0.62}
          metalness={0}
          side={T.DoubleSide}
          emissive="#c9c2df"
          emissiveIntensity={0}
        />
      </instancedMesh>
      <instancedMesh ref={budRef} args={[geom.bud, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial
          ref={budMat}
          color="#ffffff"
          vertexColors
          roughness={0.66}
          metalness={0}
          side={T.DoubleSide}
          emissive="#c9c2df"
          emissiveIntensity={0}
        />
      </instancedMesh>
      <instancedMesh ref={centers} args={[geom.center, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial
          ref={centerMat}
          color="#ffffff"
          roughness={0.72}
          emissive="#ffd166"
          emissiveIntensity={0.1}
        />
      </instancedMesh>
      <points geometry={glow.geomGlow} frustumCulled={false}>
        <pointsMaterial
          ref={glowMat}
          map={glow.tex}
          color="#ffe08a"
          size={0.95}
          sizeAttenuation
          transparent
          opacity={0.28}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </points>
    </group>
  );
}

export default function Flowers({ prs }: { prs: Contribution[] }) {
  const bloomId = useGame((s) => s.bloom?.id ?? 0);
  const entries = useMemo<Entry[]>(() => {
    const map = flowerPositionMap(prs);
    return prs.map((pr) => {
      const p = map.get(pr.id) || [0, 0, 0];
      const x = p[0], z = p[2];
      const rng = random(hash("flower:" + pr.id));
      const seed = rng() * Math.PI * 2;
      const status = pr.status;
      const kind: HeadKind | "none" =
        status === "draft" ? "none" : status === "merged" ? "bloom" : status === "open" ? "cup" : "bud";
      const baseHeight = status === "draft" ? 0.5 : status === "closed" ? 0.82 : status === "open" ? 1.02 : 1.12;
      const height = baseHeight * (0.9 + rng() * 0.2);
      const yaw = rng() * Math.PI * 2;
      const lean = rng() - 0.5;
      const leanZ = lean * (status === "closed" ? 0.34 : 0.13);
      const leanX = (rng() - 0.5) * 0.08;
      const droop = status === "closed" ? 0.33 + rng() * 0.3 : 0;
      const headScale =
        (status === "merged" ? 1.18 : status === "open" ? 1.06 : 0.92) * (0.9 + rng() * 0.2);
      const leafCount = status === "draft" ? 3 : 2;
      return {
        pr,
        x,
        y: terrain(x, z),
        z,
        time: eventDate(pr),
        status,
        height,
        kind,
        yaw,
        leanX,
        leanZ,
        droop,
        headScale,
        leafCount,
        leafScale: 0.95 + rng() * 0.3,
        seed,
      };
    });
  }, [prs]);
  // Hide the single detailed bloom flower from the instanced field.
  const visibleEntries = useMemo(
    () => (bloomId ? entries.filter((e) => e.pr.id !== bloomId) : entries),
    [entries, bloomId],
  );
  return (
    <FlowersInner
      key={`${prs.length}-${visibleEntries.length ? visibleEntries[0]?.pr.id : 0}-${useGame.getState().quality}-${bloomId}`}
      entries={visibleEntries}
    />
  );
}
