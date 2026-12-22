import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as T from "three";
import { useGame } from "../game/store";
import { worldFrame } from "../game/worldState";
import {
  flowerPosition,
  terrain,
  hash,
  type Contribution,
} from "../data/garden";
import {
  centerGeometry,
  headGeometry,
  leafGeometry,
  type HeadKind,
} from "./flowerModel";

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

export default function Flower({
  pr,
  position,
}: {
  pr: Contribution;
  position?: [number, number, number];
}) {
  const bloom = useGame((s) => s.bloom);
  const reduced = useGame((s) => s.reduced);
  const plant = useRef<T.Group>(null);
  const head = useRef<T.Group>(null);
  const center = useRef<T.Mesh>(null);
  const time = useRef(0);

  const pos = useMemo(() => {
    const p = position ? ([...position] as [number, number, number]) : flowerPosition(pr.id);
    p[1] = terrain(p[0], p[2]);
    return p;
  }, [position, pr.id]);

  const active = bloom?.id === pr.id;
  const merged = pr.status === "merged";
  const closed = pr.status === "closed";
  const draft = pr.status === "draft";
  const openStatus = pr.status === "open";
  const kind: HeadKind | "none" = draft ? "none" : merged ? "bloom" : openStatus ? "cup" : "bud";

  const color = useMemo(() => {
    if (closed) return "#d8c598";
    return palette[hash(String(pr.id) + pr.repository) % palette.length];
  }, [closed, pr.id, pr.repository]);

  const height = (draft ? 0.52 : closed ? 0.9 : openStatus ? 1.08 : 1.2) *
    (0.94 + (hash("h:" + pr.id) % 1000) / 1000 * 0.14);
  const openTarget = draft ? 0 : merged ? 1 : closed ? 0.05 : openStatus ? 0.42 : 0.6;
  const leafCount = draft ? 3 : 2;
  const seed = (hash("bloom:" + pr.id) % 628) / 100;

  const headGeo = useMemo(
    () => (kind === "none" ? null : headGeometry(kind, true, true)),
    [kind],
  );
  const leafGeo = useMemo(() => leafGeometry(true), []);
  const centerGeo = useMemo(() => centerGeometry(true), []);
  const stemGeo = useMemo(() => {
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(0, -0.1, 0),
      new T.Vector3(0.04, height * 0.3, 0.01),
      new T.Vector3(-0.02, height * 0.62, 0.03),
      new T.Vector3(0, height, 0.01),
    ]);
    return new T.TubeGeometry(curve, 22, 0.024, 8, false);
  }, [height]);

  useEffect(
    () => () => {
      headGeo?.dispose();
      leafGeo.dispose();
      centerGeo.dispose();
      stemGeo.dispose();
    },
    [headGeo, leafGeo, centerGeo, stemGeo],
  );

  const mats = useMemo(() => {
    const petal = new T.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.62,
      metalness: 0,
      side: T.DoubleSide,
      emissive: new T.Color("#000000"),
      emissiveIntensity: 0.06,
    });
    const stem = new T.MeshStandardMaterial({ color: "#5c8a45", roughness: 0.82 });
    const leaf = new T.MeshStandardMaterial({
      color: "#6fa24e",
      vertexColors: true,
      roughness: 0.8,
      side: T.DoubleSide,
      emissive: new T.Color("#2a4a1d"),
      emissiveIntensity: 0,
    });
    const centerMat = new T.MeshStandardMaterial({
      color: "#f2c14e",
      roughness: 0.72,
      emissive: new T.Color("#ffd166"),
      emissiveIntensity: 0.12,
    });
    return { petal, stem, leaf, center: centerMat };
  }, []);
  useEffect(
    () => () => {
      mats.petal.dispose();
      mats.stem.dispose();
      mats.leaf.dispose();
      mats.center.dispose();
    },
    [mats],
  );
  useEffect(() => {
    mats.petal.color.set(color);
    mats.petal.emissive.set(color);
    mats.stem.color.set(closed ? "#8f9a63" : draft ? "#79a856" : "#5c8a45");
    mats.leaf.color.set(closed ? "#9fae72" : draft ? "#86b45c" : "#6fa24e");
    mats.center.color.set(openStatus ? "#e3b043" : "#f2c14e");
  }, [color, closed, draft, openStatus, mats]);

  useFrame((state, dt) => {
    if (active) time.current += Math.min(dt, 0.04);
    else time.current = 0;
    const open = active
      ? T.MathUtils.smoothstep(time.current, 1.2, 4.9) * openTarget
      : openTarget;
    if (head.current) {
      // A closed bud unfurls into the layered bloom.
      const spread = 0.58 + 0.42 * open;
      head.current.scale.set(spread, 0.92 + 0.08 * open, spread);
      head.current.rotation.y = (1 - open) * 0.5;
      head.current.rotation.x = closed ? 0.28 : 0;
    }
    if (center.current) {
      const cs =
        closed || draft || kind === "none"
          ? 0.0001
          : (0.4 + 0.6 * open) * 1.3 * (kind === "cup" ? 0.6 : 1);
      center.current.scale.setScalar(cs);
    }
    if (plant.current) {
      plant.current.rotation.z = reduced
        ? closed
          ? 0.18
          : 0
        : (closed ? 0.18 : 0) + Math.sin(state.clock.elapsedTime * 1.1 + seed) * 0.03;
    }
    const night = worldFrame.nightProgress;
    mats.petal.emissiveIntensity = 0.04 + night * 0.14;
    mats.center.emissiveIntensity = 0.14 + night * 0.95;
    mats.leaf.emissiveIntensity = night * 0.06;
  });

  return (
    <group position={pos}>
      <group ref={plant}>
        <mesh geometry={stemGeo} material={mats.stem} castShadow />
        {Array.from({ length: leafCount }, (_, k) => {
          const yaw = k * 2.5 + seed;
          return (
            <group
              key={k}
              position={[0, height * (draft ? 0.14 + k * 0.14 : 0.12 + k * 0.26), 0]}
              rotation={[0, yaw, 0]}
            >
              <mesh
                geometry={leafGeo}
                material={mats.leaf}
                position={[0, 0, 0.02]}
                rotation={[0.48 + k * 0.14, 0, 0]}
                scale={draft ? 0.78 : 1.0 + k * 0.08}
                castShadow
              />
            </group>
          );
        })}
        {kind !== "none" && headGeo && (
          <group position={[0, height + 0.01, 0]}>
            <group ref={head}>
              <mesh geometry={headGeo} material={mats.petal} castShadow />
            </group>
            <mesh ref={center} geometry={centerGeo} material={mats.center} position={[0, 0.03, 0]} />
            <mesh position={[0, -0.07, 0]} material={mats.stem}>
              <coneGeometry args={[0.085, 0.16, 12, 1, true]} />
            </mesh>
          </group>
        )}
      </group>
      {active && (
        <Sparkles
          count={70}
          scale={[2.3, 2.6, 2.3]}
          size={4}
          speed={reduced ? 0 : 0.9}
          color="#ffe8a3"
          position={[0, height + 0.35, 0]}
        />
      )}
    </group>
  );
}
