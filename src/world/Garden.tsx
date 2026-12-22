import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Sparkles, MeshReflectorMaterial } from "@react-three/drei";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import Character from "./Character";
import Flower from "./Flower";
import Flowers from "./Flowers";
import Fish from "./Fish";
import Butterflies from "./Butterflies";
import { playerPosition, worldFrame, butterflyTargets } from "../game/worldState";
import { captureMouse } from "../game/mouse";
import { updateAudio, footstep } from "../game/audio";
import {
  useGame,
  openMemory,
  chime,
  interactFish,
  collectPetal,
  setSelectedReviewer,
  finishTimelapse,
} from "../game/store";
import {
  random,
  terrain,
  ground,
  canWalk,
  flowerPositionMap,
  hash,
  petalSpots,
  baseTrees,
  worldLayout,
  worldRadius,
  pondRadius,
  type Contribution,
  type WorldLayout,
} from "../data/garden";
import { TIMELAPSE_DURATION } from "../data/timeline";

const green = "#5f9a55";

function surfaceTexture(wood = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const r = random(wood ? 31 : 78);
  const pixels = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const n = wood
        ? 125 + 30 * Math.sin(x * 0.5 + Math.sin(y * 0.08) * 2) + r() * 25
        : 100 + r() * 70;
      const i = (y * 128 + x) * 4;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = n;
      pixels.data[i + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function Terrain() {
  const quality = useGame((s) => s.quality);
  const geo = useMemo(() => {
    const size = 230;
    const seg = quality === "high" ? 230 : 150;
    const g = new T.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const colors: number[] = [];
    const c = new T.Color();
    const grass = new T.Color(green);
    const path = new T.Color("#bcb089");
    const sand = new T.Color("#cbbd93");
    const mud = new T.Color("#3e5c52");
    const deep = new T.Color("#27464a");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, terrain(x, z));
      const pr = pondRadius(x, z);
      const blend =
        Math.abs(z) > 6
          ? 1 - T.MathUtils.smoothstep(Math.abs(x - 3 * Math.sin(z * 0.12)), 1.5, 2.8)
          : 0;
      c.copy(grass).lerp(path, blend);
      if (pr < 1.24) {
        const shore = T.MathUtils.smoothstep(pr, 1.0, 1.24);
        c.lerp(sand, 1 - shore);
        if (pr < 1.04) c.lerp(mud, T.MathUtils.smoothstep(1.04 - pr, 0, 0.35));
        if (pr < 0.55) c.lerp(deep, ((0.55 - pr) / 0.55) * 0.85);
      }
      c.multiplyScalar(0.94 + 0.08 * Math.sin(x * 0.51) * Math.cos(z * 0.32));
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [quality]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

function Grass() {
  const mesh = useRef<T.InstancedMesh>(null);
  const shader = useRef<T.ShaderMaterial>(null);
  const quality = useGame((s) => s.quality);
  const reduced = useGame((s) => s.reduced);
  const count = useGame((s) => s.snapshot.contributions.length);
  const bladeCount = quality === "high" ? 10000 : 3500;
  const geom = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [-0.03, 0, 0, 0.03, 0, 0, 0.02, 0.38, 0, -0.02, 0.38, 0, 0.045, 0.78, 0],
        3,
      ),
    );
    g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geom.dispose(), [geom]);
  useEffect(() => {
    if (!mesh.current) return;
    const rng = random(12), dummy = new T.Object3D();
    const radius = Math.min(58, worldRadius(count) + 2);
    let i = 0, attempts = 0;
    while (i < bladeCount && attempts < bladeCount * 6) {
      attempts++;
      const x = (rng() - 0.5) * radius * 2,
        z = (rng() - 0.5) * radius * 2;
      const d = Math.hypot(x, z);
      if (d > radius) continue;
      if (pondRadius(x, z) < 1.17) continue;
      if (Math.abs(z) > 6 && Math.abs(x - 3 * Math.sin(z * 0.12)) < 2.7) continue;
      if (Math.abs(x) < 2.2 && Math.abs(z) < 7.5) continue;
      dummy.position.set(x, terrain(x, z), z);
      dummy.rotation.y = rng() * 6.28;
      dummy.scale.setScalar(0.52 + rng() * 0.66);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
      mesh.current.setColorAt(
        i,
        new T.Color().setHSL(0.24 + rng() * 0.055, 0.45 + rng() * 0.14, 0.34 + rng() * 0.14),
      );
      i++;
    }
    mesh.current.count = i;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [bladeCount, count]);
  useFrame(({ clock }) => {
    if (!shader.current) return;
    shader.current.uniforms.uTime.value = reduced ? 0 : clock.elapsedTime;
    shader.current.uniforms.uNight.value = worldFrame.nightProgress;
  });
  return (
    <instancedMesh ref={mesh} args={[geom, undefined, bladeCount]} frustumCulled={false}>
      <shaderMaterial
        ref={shader}
        side={T.DoubleSide}
        uniforms={{ uTime: { value: 0 }, uNight: { value: 0 } }}
        vertexShader={`uniform float uTime;uniform float uNight;varying vec3 bladeColor;varying float height;void main(){height=position.y/.78;bladeColor=vec3(.14+.1*sin(instanceMatrix[3].x),.42,.12);vec3 p=position;p.x+=sin(uTime*1.4+instanceMatrix[3].x*.5+instanceMatrix[3].z*.4)*p.y*p.y*.24;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`}
        fragmentShader={`uniform float uNight;varying vec3 bladeColor;varying float height;void main(){vec3 c=mix(vec3(.06,.19,.05),vec3(.25,.52,.13),height);c*=.82+bladeColor*.7;c=mix(c, c*vec3(.20,.27,.48)+vec3(.01,.02,.05), uNight);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`}
      />
    </instancedMesh>
  );
}

function Pond() {
  const ripple = useMemo(() => {
    const t = surfaceTexture(true);
    t.repeat.set(2, 2);
    return t;
  }, []);
  useEffect(() => () => ripple.dispose(), [ripple]);
  const material = useRef<any>(null);
  const reduced = useGame((s) => s.reduced);
  const quality = useGame((s) => s.quality);
  const dayWater = useMemo(() => new T.Color("#4f9bb2"), []);
  const nightWater = useMemo(() => new T.Color("#1b4a6a"), []);
  useFrame(({ clock }) => {
    if (!reduced) {
      ripple.offset.x = clock.elapsedTime * 0.011;
      ripple.offset.y = clock.elapsedTime * 0.006;
    }
    if (material.current?.color)
      material.current.color.lerpColors(dayWater, nightWater, worldFrame.nightProgress);
  });
  const lilies = useMemo(() => {
    const r = random(41);
    return Array.from({ length: 26 }, () => [
      (r() - 0.5) * 15,
      (r() - 0.5) * 9,
    ]).filter(
      ([x, z]) => Math.abs(x) > 2.0 && (x * x) / 7.35 ** 2 + (z * z) / 4.35 ** 2 < 1,
    );
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={[8.8, 5.9, 1]}>
        <circleGeometry args={[1, 96]} />
        <MeshReflectorMaterial
          ref={material}
          bumpMap={ripple}
          bumpScale={0.045}
          distortionMap={ripple}
          distortion={0.04}
          resolution={quality === "high" ? 384 : 128}
          blur={quality === "high" ? [110, 36] : [0, 0]}
          mixBlur={1.1}
          mixStrength={1.25}
          mirror={0.62}
          depthScale={1.1}
          minDepthThreshold={0.35}
          maxDepthThreshold={1.4}
          color="#4f9bb2"
          metalness={0.15}
          roughness={0.2}
          transparent
          opacity={0.68}
          depthWrite={false}
        />
      </mesh>
      {/* Soft shoreline foam */}
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0]} scale={[8.7, 5.8, 1]}>
        <mesh>
          <ringGeometry args={[0.982, 1.0, 96]} />
          <meshBasicMaterial color="#e5fbf8" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      </group>
      <Fish />
      {lilies.map(([x, z], i) => (
        <group key={i} position={[x, 0.06, z]}>
          <mesh rotation={[-Math.PI / 2, 0, i]}>
            <circleGeometry args={[0.26 + (i % 3) * 0.09, 18, 0.2, 5.8]} />
            <meshStandardMaterial color="#87ad62" roughness={0.85} />
          </mesh>
          {i % 3 === 0 && (
            <mesh position={[0, 0.09, 0]} scale={[1, 0.65, 1]}>
              <sphereGeometry args={[0.12, 8, 5]} />
              <meshStandardMaterial color="#f4c8c9" roughness={0.7} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

function Bridge() {
  const planks = Array.from({ length: 32 }, (_, i) => -6.9 + (i * 13.8) / 31);
  const wood = useMemo(() => surfaceTexture(true), []);
  useEffect(() => () => wood.dispose(), [wood]);
  return (
    <group>
      {planks.map((z, i) => (
        <mesh
          key={i}
          position={[0, ground(0, z) - 0.1, z]}
          rotation={[Math.sin(((z / 7) * Math.PI) / 2) * 0.26, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[3.2, 0.19, 0.44]} />
          <meshStandardMaterial
            color={i % 3 === 0 ? "#bdb381" : "#cfc291"}
            roughness={0.9}
            bumpMap={wood}
            bumpScale={0.03}
          />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          {[-6, -4, -2, 0, 2, 4, 6].map((z) => (
            <mesh key={z} position={[side * 1.65, ground(0, z) + 0.48, z]} castShadow>
              <boxGeometry args={[0.15, 1.25, 0.15]} />
              <meshStandardMaterial color="#738c72" roughness={0.9} />
            </mesh>
          ))}
          {planks.slice(0, -1).map((z, i) => (
            <mesh
              key={i}
              position={[side * 1.65, ground(0, z) + 1, z]}
              rotation={[Math.sin(((z / 7) * Math.PI) / 2) * 0.26, 0, 0]}
              castShadow
            >
              <boxGeometry args={[0.16, 0.15, 0.57]} />
              <meshStandardMaterial color="#7d987a" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

// --- Vegetation (shared merged geometries, instanced extras) ---
function paintGeometry(g: T.BufferGeometry, color: string) {
  const nonIndexed = g.index ? g.toNonIndexed() : g;
  nonIndexed.deleteAttribute("uv");
  const count = nonIndexed.attributes.position.count;
  const c = new T.Color(color);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute("color", new T.Float32BufferAttribute(arr, 3));
  return nonIndexed;
}
function buildTreeGeometries(high: boolean) {
  const canopyParts: T.BufferGeometry[] = [];
  const blob = (radius: number, detail: number, color: string, pos: number[], sy = 0.83) => {
    const g = new T.IcosahedronGeometry(radius, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n =
        1 + 0.09 * Math.sin(x * 5) * Math.cos(z * 5) + 0.06 * Math.sin(y * 7 + x);
      p.setXYZ(i, x * n, y * n * sy, z * n);
    }
    g.translate(pos[0], pos[1], pos[2]);
    g.computeVertexNormals();
    canopyParts.push(paintGeometry(g, color));
    g.dispose();
  };
  const detail = high ? 2 : 1;
  const colors = ["#79ad58", "#5e954d", "#91b960", "#689d4b", "#83b65c"];
  [
    [0, 1, 0, 2.7],
    [-1.9, 0, 0, 2.1],
    [1.9, 0.3, 0.5, 2.3],
    [0.3, -0.3, 1.8, 2.2],
    [0.4, 0.2, -1.8, 2],
  ].forEach(([a, b, c, r], i) => blob(r, detail, colors[i], [a, b, c]));
  const rng = random(77);
  for (let i = 0; i < 16; i++) {
    const angle = rng() * Math.PI * 2, rad = 1.5 + rng() * 1.5;
    blob(
      0.65 + rng() * 0.65,
      high ? 1 : 0,
      i % 2 ? "#639b49" : "#84af53",
      [Math.cos(angle) * rad, (rng() - 0.5) * 2, Math.sin(angle) * rad],
      0.68,
    );
  }
  const canopy = mergeGeometries(canopyParts, false)!;
  canopyParts.forEach((g) => g.dispose());
  const trunkParts: T.BufferGeometry[] = [];
  const trunk = new T.CylinderGeometry(0.23, 0.57, 5, 8);
  trunk.translate(0, 2.5, 0);
  trunkParts.push(paintGeometry(trunk, "#726b45"));
  trunk.dispose();
  for (const s of [-1, 1]) {
    const branch = new T.CylinderGeometry(0.14, 0.25, 2.6, 6);
    branch.rotateZ(-s * 0.52);
    branch.translate(s * 0.65, 3.6, 0);
    trunkParts.push(paintGeometry(branch, "#726b45"));
    branch.dispose();
  }
  const trunkGeo = mergeGeometries(trunkParts, false)!;
  trunkParts.forEach((g) => g.dispose());
  return { canopy, trunk: trunkGeo };
}
const treeGeoCache = new Map<string, { canopy: T.BufferGeometry; trunk: T.BufferGeometry }>();
function getTreeGeometries(high: boolean) {
  const key = high ? "high" : "low";
  let cached = treeGeoCache.get(key);
  if (!cached) {
    cached = buildTreeGeometries(high);
    treeGeoCache.set(key, cached);
  }
  return cached;
}

function BaseTree({
  x, z, size, canopy, trunk, seed, high,
}: {
  x: number; z: number; size: number;
  canopy: T.BufferGeometry; trunk: T.BufferGeometry; seed: number; high: boolean;
}) {
  const crown = useRef<T.Group>(null);
  const reduced = useGame((s) => s.reduced);
  useFrame(({ clock }) => {
    if (crown.current && !reduced)
      crown.current.rotation.z = Math.sin(clock.elapsedTime * 0.65 + x) * 0.018;
  });
  return (
    <group position={[x, terrain(x, z), z]} scale={size} rotation={[0, seed, 0]}>
      <mesh geometry={trunk} castShadow={high} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      <group ref={crown} position={[0, 5.8, 0]}>
        <mesh geometry={canopy} castShadow={high} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.88} />
        </mesh>
      </group>
    </group>
  );
}

function ExtraTrees({
  trees, canopy, trunk, high,
}: {
  trees: [number, number, number][];
  canopy: T.BufferGeometry; trunk: T.BufferGeometry; high: boolean;
}) {
  const canopyRef = useRef<T.InstancedMesh>(null);
  const trunkRef = useRef<T.InstancedMesh>(null);
  const cap = Math.max(trees.length, 1);
  // Layout effect fills every instance before the first painted frame.
  useLayoutEffect(() => {
    const dummy = new T.Object3D();
    trees.forEach(([x, z, size], i) => {
      const y = terrain(x, z);
      const seed = (hash(x + ":" + z) % 628) / 100;
      dummy.rotation.set(0, seed, 0);
      dummy.scale.setScalar(size);
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + 5.8 * size, z);
      dummy.updateMatrix();
      canopyRef.current?.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [canopyRef.current, trunkRef.current]) {
      if (!m) continue;
      m.count = trees.length;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    const canvas = document.querySelector("canvas");
    if (canvas) canvas.dataset.extraTrees = String(trees.length);
  }, [trees, canopy, trunk]);
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunk, undefined, cap]} frustumCulled={false} castShadow={high} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={canopyRef} args={[canopy, undefined, cap]} frustumCulled={false} castShadow={high} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.88} />
      </instancedMesh>
    </group>
  );
}

function BushesRocks({ layout }: { layout: WorldLayout }) {
  const high = useGame((s) => s.quality) === "high";
  const bushRef = useRef<T.InstancedMesh>(null);
  const rockRef = useRef<T.InstancedMesh>(null);
  const bushGeom = useMemo(() => new T.IcosahedronGeometry(1, 1), []);
  const rockGeom = useMemo(() => new T.DodecahedronGeometry(1, 0), []);
  useEffect(() => () => { bushGeom.dispose(); rockGeom.dispose(); }, [bushGeom, rockGeom]);
  const shore = useMemo<[number, number, number][]>(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const a = (i / 34) * Math.PI * 2;
        return [Math.cos(a) * 8.78, Math.sin(a) * 5.88, 0.3 + (i % 4) * 0.11];
      }),
    [],
  );
  const rocks = useMemo(() => [...shore, ...layout.rocks], [shore, layout]);
  useLayoutEffect(() => {
    const dummy = new T.Object3D();
    const c = new T.Color();
    layout.bushes.forEach(([x, z, size], i) => {
      dummy.position.set(x, terrain(x, z) + size * 0.45, z);
      dummy.rotation.set(0, (hash(x + ":" + z) % 628) / 100, 0);
      dummy.scale.set(size * 1.15, size * 0.85, size * 1.05);
      dummy.updateMatrix();
      bushRef.current?.setMatrixAt(i, dummy.matrix);
      bushRef.current?.setColorAt(i, c.set(i % 3 === 0 ? "#5f8f4b" : i % 3 === 1 ? "#6f9c55" : "#7fa85d"));
    });
    if (bushRef.current) {
      bushRef.current.count = layout.bushes.length;
      bushRef.current.instanceMatrix.needsUpdate = true;
      if (bushRef.current.instanceColor) bushRef.current.instanceColor.needsUpdate = true;
    }
    rocks.forEach(([x, z, size], i) => {
      dummy.position.set(x, terrain(x, z) + size * 0.15, z);
      dummy.rotation.set(0.2, x, 0.1);
      dummy.scale.set(size, size * 0.65, size * 0.8);
      dummy.updateMatrix();
      rockRef.current?.setMatrixAt(i, dummy.matrix);
      rockRef.current?.setColorAt(i, c.set(i % 3 === 0 ? "#9cae92" : i % 3 === 1 ? "#8f9f88" : "#a7b59c"));
    });
    if (rockRef.current) {
      rockRef.current.count = rocks.length;
      rockRef.current.instanceMatrix.needsUpdate = true;
      if (rockRef.current.instanceColor) rockRef.current.instanceColor.needsUpdate = true;
    }
  }, [layout, rocks]);
  return (
    <group>
      <instancedMesh ref={bushRef} args={[bushGeom, undefined, Math.max(layout.bushes.length, 1)]} frustumCulled={false} castShadow={high}>
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={rockRef} args={[rockGeom, undefined, Math.max(rocks.length, 1)]} frustumCulled={false} castShadow={high} receiveShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.92} />
      </instancedMesh>
    </group>
  );
}

function Keepsakes() {
  const petals = useGame((s) => s.petals);
  const reduced = useGame((s) => s.reduced);
  return (
    <>
      {petalSpots.map(([x, z], i) =>
        petals.includes(i) ? null : (
          <Float key={i} speed={reduced ? 0 : 2} rotationIntensity={reduced ? 0 : 0.6} floatIntensity={reduced ? 0 : 0.4}>
            <mesh position={[x, ground(x, z) + 0.65, z]} rotation={[0.2, 0, 0.6]} scale={[0.1, 0.2, 0.06]}>
              <octahedronGeometry args={[1, 1]} />
              <meshBasicMaterial color="#ffe5a2" />
            </mesh>
          </Float>
        ),
      )}
    </>
  );
}

function GroveSigns() {
  const prs = useGame((s) => s.snapshot.contributions);
  const layout = useMemo(() => worldLayout(prs), [prs]);
  const repos = useMemo(
    () => [...layout.repoCenters.keys()].slice(0, 48),
    [layout],
  );
  const textures = useMemo(
    () =>
      repos.map((repo) => {
        const c = document.createElement("canvas");
        c.width = 512;
        c.height = 128;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = "#e4d4a5";
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = "#776847";
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, 502, 118);
        ctx.fillStyle = "#3f614b";
        ctx.textAlign = "center";
        ctx.font = repo.length > 26 ? "22px Georgia" : "28px Georgia";
        ctx.fillText(repo.slice(0, 34), 256, 57);
        ctx.font = "17px sans-serif";
        ctx.fillText("THE PROJECT GROVE", 256, 95);
        return new T.CanvasTexture(c);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repos.join("|")],
  );
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  return (
    <>
      {repos.map((repo, i) => {
        const center = layout.repoCenters.get(repo);
        if (!center) return null;
        const [x, , z] = center;
        return (
          <group
            key={repo}
            position={[x, terrain(x, z), z]}
            rotation={[0, Math.atan2(-x, -z), 0]}
          >
            <mesh position={[0, 0.8, 0]} castShadow>
              <boxGeometry args={[0.09, 1.6, 0.09]} />
              <meshStandardMaterial color="#776847" roughness={0.95} />
            </mesh>
            <mesh position={[0, 1.42, 0]}>
              <boxGeometry args={[2, 0.58, 0.06]} />
              <meshStandardMaterial color="#776847" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.42, 0.06]}>
              <boxGeometry args={[1.9, 0.5, 0.05]} />
              <meshBasicMaterial map={textures[i]} />
            </mesh>
            <mesh position={[0, 1.42, -0.06]} rotation={[0, Math.PI, 0]}>
              <boxGeometry args={[1.9, 0.5, 0.05]} />
              <meshBasicMaterial map={textures[i]} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function SkyDome() {
  const mat = useRef<T.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uNight: { value: 0 },
      uSunDir: { value: new T.Vector3(80, 55, -50).normalize() },
      uMoonDir: { value: new T.Vector3(-60, 60, -45).normalize() },
    }),
    [],
  );
  useFrame(() => {
    if (mat.current) mat.current.uniforms.uNight.value = worldFrame.nightProgress;
  });
  return (
    <mesh frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[380, 32, 20]} />
      <shaderMaterial
        ref={mat}
        side={T.BackSide}
        depthWrite={false}
        fog={false}
        uniforms={uniforms}
        vertexShader={`varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`}
        fragmentShader={`uniform float uNight;uniform vec3 uSunDir;uniform vec3 uMoonDir;varying vec3 vDir;
float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec3 d=normalize(vDir);float h=clamp(d.y,-0.3,1.0);
vec3 top=mix(vec3(.20,.47,.82),vec3(.015,.035,.12),uNight);
vec3 hor=mix(vec3(.76,.87,.90),vec3(.06,.14,.32),uNight);
vec3 low=mix(vec3(.50,.65,.58),vec3(.02,.04,.09),uNight);
vec3 col=mix(hor,top,smoothstep(0.0,.72,h));col=mix(low,col,smoothstep(-.08,.03,h));
float s=max(dot(d,normalize(uSunDir)),0.0);
col+=vec3(1.0,.93,.72)*(pow(s,400.0)*2.4+pow(s,16.0)*.25)*(1.0-uNight);
float mo=max(dot(d,normalize(uMoonDir)),0.0);
col+=vec3(.80,.87,1.0)*(smoothstep(.9993,.9997,mo)*1.4+pow(mo,40.0)*.22)*uNight;
if(uNight>.01&&d.y>-.02){vec3 sp=d*170.0;vec3 cell=floor(sp);float r=hash(cell);vec3 f=fract(sp)-0.5;float star=smoothstep(.34,.04,length(f))*step(.996,r);float tw=.65+.35*sin(r*120.0);col+=vec3(.82,.88,1.0)*star*tw*uNight*smoothstep(-.02,.2,d.y)*1.7;}
gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}
      />
    </mesh>
  );
}

function Fireflies() {
  const COUNT = 110;
  const mat = useRef<T.PointsMaterial>(null);
  const sprite = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,235,1)");
    g.addColorStop(0.35, "rgba(228,255,150,0.8)");
    g.addColorStop(1, "rgba(228,255,150,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }, []);
  useEffect(() => () => sprite.dispose(), [sprite]);
  const data = useMemo(() => {
    const rng = random(909);
    const base = Array.from({ length: COUNT }, () => ({
      x: (rng() - 0.5) * 66,
      y: 0.7 + rng() * 3.4,
      z: (rng() - 0.5) * 66,
      p: rng() * 6.28,
      s: 0.35 + rng() * 0.9,
    }));
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
    return { g, base };
  }, []);
  useEffect(() => () => data.g.dispose(), [data]);
  useFrame(({ clock }) => {
    const n = worldFrame.nightProgress;
    if (mat.current) {
      mat.current.opacity = n * 0.95;
      mat.current.visible = n > 0.02;
    }
    if (n <= 0.02) return;
    const t = clock.elapsedTime;
    const attr = data.g.attributes.position as T.BufferAttribute;
    data.base.forEach((b, i) => {
      attr.setXYZ(
        i,
        b.x + Math.sin(t * b.s * 0.6 + b.p) * 1.2,
        b.y + Math.sin(t * b.s + b.p * 1.7) * 0.55,
        b.z + Math.cos(t * b.s * 0.5 + b.p) * 1.2,
      );
    });
    attr.needsUpdate = true;
  });
  return (
    <points geometry={data.g} frustumCulled={false}>
      <pointsMaterial
        ref={mat}
        map={sprite}
        color="#e7ff9a"
        size={0.6}
        transparent
        opacity={0}
        depthWrite={false}
        blending={T.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

const DAY_POS = new T.Vector3(20, 35, 12);
const NIGHT_POS = new T.Vector3(-26, 32, -16);
const DAY_FOG = new T.Color("#c3d9c5");
const NIGHT_FOG = new T.Color("#0b1834");
const DAY_AMB = new T.Color("#d6e6da");
const NIGHT_AMB = new T.Color("#6f86c7");
const DAY_SKY = new T.Color("#c5e1ec");
const NIGHT_SKY = new T.Color("#33508f");
const DAY_GROUND = new T.Color("#7d8b4b");
const NIGHT_GROUND = new T.Color("#1c2438");
const DAY_SUN = new T.Color("#fff0c8");
const NIGHT_MOON = new T.Color("#9fb7ff");

function NightEnvironment() {
  const high = useGame((s) => s.quality) === "high";
  const fogRef = useRef<T.Fog>(null);
  const amb = useRef<T.AmbientLight>(null);
  const hemi = useRef<T.HemisphereLight>(null);
  const dir = useRef<T.DirectionalLight>(null);
  useFrame((_, delta) => {
    const st = useGame.getState();
    const target = st.night ? 1 : 0;
    const p = worldFrame.nightProgress;
    if (p !== target) {
      const step = st.reduced ? 1 : Math.min(delta, 0.05) / 2;
      worldFrame.nightProgress = p + Math.sign(target - p) * Math.min(Math.abs(target - p), step);
    }
    const n = worldFrame.nightProgress;
    if (fogRef.current) {
      fogRef.current.color.lerpColors(DAY_FOG, NIGHT_FOG, n);
      fogRef.current.near = T.MathUtils.lerp(42, 26, n);
      fogRef.current.far = T.MathUtils.lerp(165, 135, n);
    }
    if (amb.current) {
      amb.current.intensity = T.MathUtils.lerp(0.6, 0.3, n);
      amb.current.color.lerpColors(DAY_AMB, NIGHT_AMB, n);
    }
    if (hemi.current) {
      hemi.current.intensity = T.MathUtils.lerp(0.7, 0.45, n);
      hemi.current.color.lerpColors(DAY_SKY, NIGHT_SKY, n);
      hemi.current.groundColor.lerpColors(DAY_GROUND, NIGHT_GROUND, n);
    }
    if (dir.current) {
      dir.current.intensity = T.MathUtils.lerp(2.0, 0.72, n);
      dir.current.color.lerpColors(DAY_SUN, NIGHT_MOON, n);
      dir.current.position.lerpVectors(DAY_POS, NIGHT_POS, n);
    }
  });
  return (
    <>
      <fog attach="fog" args={["#c3d9c5", 42, 165]} ref={fogRef} />
      <ambientLight ref={amb} intensity={0.6} color="#d6e6da" />
      <hemisphereLight ref={hemi} args={["#c5e1ec", "#7d8b4b", 0.7]} />
      <directionalLight
        ref={dir}
        position={[20, 35, 12]}
        intensity={2}
        color="#fff0c8"
        castShadow={high}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-bias={-0.001}
      />
    </>
  );
}

function SkyClouds({ reduced }: { reduced: boolean }) {
  const group = useRef<T.Group>(null);
  const clouds = useMemo(
    () => [
      { pos: [-26, 36, -68] as [number, number, number], s: 1.25 },
      { pos: [42, 42, -56] as [number, number, number], s: 1.0 },
      { pos: [-64, 39, 34] as [number, number, number], s: 1.1 },
      { pos: [60, 38, 48] as [number, number, number], s: 0.95 },
    ],
    [],
  );
  // Real 3D puffy clusters (not billboards) so clouds never spin or pop when turning the camera.
  const puffs = useMemo(
    () => [
      { p: [0, 0, 0] as [number, number, number], r: [7.5, 2.8, 4.8] as [number, number, number] },
      { p: [-5.8, -0.5, 0.8] as [number, number, number], r: [5.4, 2.2, 4.0] as [number, number, number] },
      { p: [5.6, -0.6, -0.6] as [number, number, number], r: [5.8, 2.3, 4.2] as [number, number, number] },
      { p: [1.8, 1.5, -0.5] as [number, number, number], r: [4.6, 2.4, 3.6] as [number, number, number] },
    ],
    [],
  );
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    group.current.rotation.y += Math.min(delta, 0.05) * 0.004;
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.s} rotation={[0, i * 1.1, 0]}>
          {puffs.map((puff, j) => (
            <mesh key={j} position={puff.p} scale={puff.r}>
              <icosahedronGeometry args={[1, 2]} />
              <meshStandardMaterial color="#fbf6eb" roughness={1} metalness={0} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Scenery() {
  const reduced = useGame((s) => s.reduced);
  const prs = useGame((s) => s.snapshot.contributions);
  const high = useGame((s) => s.quality) === "high";
  const layout = useMemo(() => worldLayout(prs), [prs]);
  const canopies = useMemo(() => getTreeGeometries(high), [high]);
  return (
    <>
      <SkyDome />
      <NightEnvironment />
      <Terrain />
      <Grass />
      <Pond />
      <Bridge />
      {baseTrees.map(([x, z, size], i) => (
        <BaseTree
          key={i}
          x={x}
          z={z}
          size={size}
          canopy={canopies.canopy}
          trunk={canopies.trunk}
          seed={(hash("tree" + i) % 628) / 100}
          high={high}
        />
      ))}
      <ExtraTrees trees={layout.trees} canopy={canopies.canopy} trunk={canopies.trunk} high={high} />
      <BushesRocks layout={layout} />
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 85, -6, Math.sin(a) * 85]} scale={[14 + (i % 3) * 5, 10 + (i % 4) * 5, 16]}>
            <icosahedronGeometry args={[1, 2]} />
            <meshStandardMaterial color={i % 2 ? "#8ba996" : "#a1b8a0"} roughness={1} />
          </mesh>
        );
      })}
      <SkyClouds reduced={reduced} />
      <Sparkles count={40} size={2} scale={[35, 7, 35]} position={[0, 3, 0]} speed={reduced ? 0 : 0.2} color="#fff5ce" />
      <Fireflies />
      {[-1, 1].map((s, i) => (
        <Float key={s} speed={reduced ? 0 : 1} floatIntensity={reduced ? 0 : 0.4}>
          <group position={[s * 5, 1.5, 8 + i * 3]}>
            {[-1, 1].map((w) => (
              <mesh key={w} rotation={[0, 0, w * 0.5]} position={[w * 0.08, 0, 0]} scale={[0.12, 0.18, 0.025]}>
                <sphereGeometry args={[1, 6, 5]} />
                <meshStandardMaterial color={i ? "#f4cf8d" : "#d3b4dc"} roughness={0.7} />
              </mesh>
            ))}
          </group>
        </Float>
      ))}
    </>
  );
}

function TimelapseDriver() {
  const lastPush = useRef(0);
  useFrame(() => {
    const s = useGame.getState();
    if (s.mode !== "timelapse" || !s.timelapse) return;
    const elapsed = performance.now() - s.timelapse.startedAt;
    const t = Math.min(1, Math.max(0, elapsed / TIMELAPSE_DURATION));
    const date = s.timelapse.start + (s.timelapse.end - s.timelapse.start) * t;
    worldFrame.timelapseActive = true;
    worldFrame.timelapseDate = date;
    if (performance.now() - lastPush.current > 80) {
      lastPush.current = performance.now();
      useGame.setState({ timelapseDate: date });
    }
    if (t >= 1) finishTimelapse();
  });
  return null;
}

function Player() {
  const body = useRef<T.Group>(null);
  const facing = useRef<T.Group>(null);
  const speedRef = useRef(0);
  const airborne = useRef(false);
  const phase = useRef(0);
  const keys = useRef(new Set<string>());
  const yaw = useRef(0),
    pitch = useRef(0.22),
    distance = useRef(8.5);
  const velocity = useRef(0);
  const position = useRef(new T.Vector3(0, 0, 17));
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, gl } = useThree();
  const mode = useGame((s) => s.mode);
  const login = useGame((s) => s.snapshot.profile.login);
  const idsKey = useGame((s) =>
    s.snapshot.contributions.map((c) => c.id + ":" + c.repository).join("|"),
  );
  const map = useMemo(
    () => flowerPositionMap(useGame.getState().snapshot.contributions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idsKey],
  );
  const scenery = useMemo(
    () => worldLayout(useGame.getState().snapshot.contributions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idsKey],
  );
  const treeList = useMemo<[number, number, number][]>(
    () => [...baseTrees, ...scenery.trees],
    [scenery],
  );
  const boundary = scenery.boundary;
  const raycaster = useMemo(() => new T.Raycaster(), []);
  const ndc = useMemo(() => new T.Vector2(), []);
  useEffect(() => {
    position.current.set(0, 0, 17);
    velocity.current = 0;
    yaw.current = 0;
    pitch.current = 0.22;
  }, [login]);
  const lastMode = useRef(mode);
  const bloomTime = useRef(0);
  const jump = useRef(false);
  const hoverTimer = useRef(0);
  const look = useMemo(() => new T.Vector3(), []);
  const desired = useMemo(() => new T.Vector3(), []);
  const tmpWorld = useMemo(() => new T.Vector3(), []);
  const tmpDir = useMemo(() => new T.Vector3(), []);
  const tmpAt = useMemo(() => new T.Vector3(), []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      const s = useGame.getState();
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === "Escape" && s.mode !== "landing") {
        if (s.mode === "timelapse") {
          finishTimelapse();
          return;
        }
        if (s.mode === "review") {
          setSelectedReviewer(null);
          return;
        }
        // In exploring mode, Esc simply frees the cursor (browser exits pointer lock).
        if (s.mode === "exploring") return;
        s.set({ mode: "exploring", bloom: null });
        return;
      }
      if (e.code === "KeyM" && ["exploring", "journal"].includes(s.mode)) {
        s.set({ mode: s.mode === "journal" ? "exploring" : "journal" });
        return;
      }
      if (e.code === "KeyP" && ["exploring", "photo"].includes(s.mode)) {
        s.set({ mode: s.mode === "photo" ? "exploring" : "photo" });
        return;
      }
      if (e.code === "KeyE" && s.mode === "exploring") {
        if (s.near) {
          openMemory(s.near);
          return;
        }
        if (s.nearPetal != null) {
          collectPetal(s.nearPetal);
          return;
        }
        if (s.nearFish) {
          interactFish();
          return;
        }
      }
      keys.current.add(e.code);
      if (e.code === "Space") jump.current = true;
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const clear = () => {
      keys.current.clear();
      jump.current = false;
    };
    const blur = () => {
      clear();
    };
    const mouse = (e: MouseEvent) => {
      const locked = document.pointerLockElement === gl.domElement;
      if (!locked) {
        pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
      }
      if (
        (e.buttons === 1 || e.buttons === 2 || locked) &&
        ["exploring", "photo"].includes(useGame.getState().mode)
      ) {
        // Calm mouse-look sensitivity and clamp single-frame pointer-lock spikes.
        const mx = T.MathUtils.clamp(e.movementX, -120, 120);
        const my = T.MathUtils.clamp(e.movementY, -120, 120);
        yaw.current -= mx * 0.0018;
        pitch.current = T.MathUtils.clamp(pitch.current + my * 0.0014, -0.05, 1.05);
      }
    };
    const wheel = (e: WheelEvent) => {
      distance.current = T.MathUtils.clamp(distance.current + e.deltaY * 0.008, 3, 12);
    };
    const context = (e: Event) => e.preventDefault();
    const lockChange = () => {
      clear();
    };
    const pickButterfly = (e: PointerEvent) => {
      const s = useGame.getState();
      const locked = document.pointerLockElement === gl.domElement;
      if (locked || (s.mode !== "photo" && s.mode !== "exploring")) return;
      const el = e.target as HTMLElement | null;
      if (el && el.closest && el.closest("button,a,input,select,textarea,label,.modal,.scrim,.photo-controls,[role='dialog']")) return;
      if (butterflyTargets.length) {
        ndc.set(
          (e.clientX / window.innerWidth) * 2 - 1,
          -(e.clientY / window.innerHeight) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(butterflyTargets.map((t) => t.object), true);
        if (hits.length) {
          let obj: T.Object3D | null = hits[0].object;
          while (obj) {
            const target = butterflyTargets.find((t) => t.object === obj);
            if (target) {
              setSelectedReviewer({ login: target.login, pr: target.pr });
              return;
            }
            obj = obj.parent;
          }
        }
      }
      // Clicked empty garden space while unlocked in exploring mode: re-enter mouse-look cleanly.
      if (s.mode === "exploring") captureMouse(e);
    };
    document.addEventListener("pointerlockchange", lockChange);
    document.addEventListener("pointerdown", pickButterfly);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("mousemove", mouse);
    gl.domElement.addEventListener("wheel", wheel);
    gl.domElement.addEventListener("contextmenu", context);
    return () => {
      document.removeEventListener("pointerlockchange", lockChange);
      document.removeEventListener("pointerdown", pickButterfly);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("mousemove", mouse);
      gl.domElement.removeEventListener("wheel", wheel);
      gl.domElement.removeEventListener("contextmenu", context);
    };
  }, [gl, camera, raycaster, ndc]);
  useEffect(() => {
    keys.current.clear();
    jump.current = false;
    if (mode !== "exploring" && document.pointerLockElement === gl.domElement)
      document.exitPointerLock();
    if (mode !== "exploring") {
      const s = useGame.getState();
      if (s.near || s.nearFish || s.nearPetal != null)
        s.set({ near: null, nearFish: false, nearPetal: null });
    }
  }, [mode, gl]);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.04),
      s = useGame.getState(),
      p = position.current;
    let speed = 0;
    const nearWater = Math.max(0, 1 - Math.hypot(p.x, p.z) / 18);
    updateAudio(
      !s.muted && ["exploring", "photo", "bloom", "review", "timelapse"].includes(s.mode),
      s.volume,
      nearWater,
    );
    if (s.mode === "exploring") {
      const k = keys.current;
      let x = Number(k.has("KeyD") || k.has("ArrowRight")) - Number(k.has("KeyA") || k.has("ArrowLeft"));
      let z = Number(k.has("KeyS") || k.has("ArrowDown")) - Number(k.has("KeyW") || k.has("ArrowUp"));
      const length = Math.hypot(x, z);
      speed = length ? (k.has("ShiftLeft") || k.has("ShiftRight") ? 6.8 : 3.5) : 0;
      if (length && s.cameraFocus) s.set({ cameraFocus: null });
      if (length) {
        x /= length;
        z /= length;
        const dx = (x * Math.cos(yaw.current) + z * Math.sin(yaw.current)) * speed * dt;
        const dz = (-x * Math.sin(yaw.current) + z * Math.cos(yaw.current)) * speed * dt;
        const blocked = (nx: number, nz: number) =>
          !canWalk(nx, nz, boundary) ||
          treeList.some(([tx, tz, sz]) => Math.hypot(nx - tx, nz - tz) < sz * 0.62 + 0.3);
        if (!blocked(p.x + dx, p.z)) p.x += dx;
        if (!blocked(p.x, p.z + dz)) p.z += dz;
        const a = Math.atan2(dx, dz);
        facing.current!.rotation.y +=
          Math.atan2(Math.sin(a - facing.current!.rotation.y), Math.cos(a - facing.current!.rotation.y)) *
          Math.min(1, dt * 14);
      }
      const floor = ground(p.x, p.z);
      if (jump.current && p.y <= floor + 0.08) velocity.current = 6;
      jump.current = false;
      velocity.current -= 16 * dt;
      p.y = Math.max(floor, p.y + velocity.current * dt);
      if (p.y === floor) {
        velocity.current = 0;
        if (speed && !s.muted) footstep(speed, s.volume);
      }
      airborne.current = p.y > floor + 0.05;
      // Keepsake petals
      let nearestPetal: number | null = null;
      let petalDist = 2.2;
      for (let i = 0; i < petalSpots.length; i++) {
        if (s.petals.includes(i)) continue;
        const [px, pz] = petalSpots[i];
        const d = Math.hypot(p.x - px, p.z - pz);
        if (d < 0.65) {
          collectPetal(i);
        } else if (d < petalDist) {
          petalDist = d;
          nearestPetal = i;
        }
      }
      if (s.nearPetal !== nearestPetal) s.set({ nearPetal: nearestPetal });
      // Flowers: clear prompt when spacing is comfortable.
      let closest: Contribution | null = null;
      let dist = 1.55;
      for (const pr of s.snapshot.contributions) {
        const pos = map.get(pr.id);
        if (!pos) continue;
        const d = Math.hypot(p.x - pos[0], p.z - pos[2]);
        if (d < dist) {
          dist = d;
          closest = pr;
        }
      }
      if (s.near?.id !== closest?.id) s.set({ near: closest });
      // Fish near the pond edge
      const pr = pondRadius(p.x, p.z);
      const nearFish = pr > 1.0 && pr < 1.72 && Math.abs(p.x) > 1.6;
      if (s.nearFish !== nearFish) s.set({ nearFish });
    }
    // Butterfly hover only when the cursor is visible (photo mode or unlocked view).
    hoverTimer.current += dt;
    if (hoverTimer.current > 0.12) {
      hoverTimer.current = 0;
      const locked = document.pointerLockElement === gl.domElement;
      if (!locked && (s.mode === "photo" || s.mode === "exploring") && butterflyTargets.length) {
        ndc.set(pointer.current.x, pointer.current.y);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(butterflyTargets.map((t) => t.object), true);
        let found: { login: string; prId: number } | null = null;
        if (hits.length) {
          let obj: T.Object3D | null = hits[0].object;
          while (obj && !found) {
            const target = butterflyTargets.find((t) => t.object === obj);
            if (target) found = { login: target.login, prId: target.pr.id };
            obj = obj.parent;
          }
        }
        const cur = worldFrame.hoverButterfly;
        if (cur?.login !== found?.login || cur?.prId !== found?.prId)
          worldFrame.hoverButterfly = found;
      } else if (worldFrame.hoverButterfly) {
        worldFrame.hoverButterfly = null;
      }
    }
    speedRef.current = T.MathUtils.lerp(speedRef.current, speed, dt * 10);
    phase.current += dt * (speed > 4 ? 13 : 8);
    Object.assign(playerPosition, { x: p.x, y: p.y, z: p.z });
    body.current!.position.copy(p);
    body.current!.position.y += speed ? Math.sin(phase.current * 2) * 0.025 : 0;
    let snapCamera = false;
    if (s.mode === "landing") {
      // Exact side-profile bridge framing matching Monet's 1899 Water-Lily Pond painting,
      // then a single continuous silky glide ending seamlessly at the landing drift start.
      const enterAt = worldFrame.paintingEnterAt;
      if (enterAt > 0 && !s.reduced) {
        const elapsed = (performance.now() - enterAt) / 1000;
        const hold = 2.0;
        const glide = 6.2;
        if (elapsed < hold + glide) {
          const u = T.MathUtils.clamp((elapsed - hold) / glide, 0, 1);
          const ease = u * u * u * (u * (u * 6 - 15) + 10); // smootherstep: zero velocity jerk
          const angle = ease * (Math.PI * 0.5);
          const xStart = 11.8, zEnd = 23.2, xEnd = 4.0;
          const arcX = Math.cos(angle) * xStart + (1 - Math.cos(angle)) * xEnd;
          desired.set(
            arcX,
            T.MathUtils.lerp(2.05, 5.8, ease),
            T.MathUtils.lerp(0.4, zEnd, Math.sin(angle)),
          );
          look.set(
            T.MathUtils.lerp(0, p.x * 0.65, ease),
            T.MathUtils.lerp(1.55, p.y + 1.45, ease),
            T.MathUtils.lerp(0, p.z * 0.85, ease),
          );
          if (elapsed < 0.25) snapCamera = true;
        } else {
          const t = (elapsed - hold - glide) * 0.025;
          desired.set(4 + Math.sin(t) * 3, 5.8 + (Math.cos(t) - 1) * 0.4, 23.2 + (Math.cos(t) - 1) * 1.2);
          look.set(p.x * 0.65, p.y + 1.45, p.z * 0.85);
        }
      } else {
        desired.set(11.8, 2.05, 0.4);
        look.set(0, 1.55, 0);
        snapCamera = true;
      }
    } else if (s.mode === "bloom" && s.bloom) {
      if (lastMode.current !== "bloom") {
        bloomTime.current = 0;
        chime();
      }
      bloomTime.current += dt;
      const pos = map.get(s.bloom.id) || flowerPositionFallback(s.bloom.id);
      // Frame the bloom from the far side of the flower, swung to one side so
      // the player stands beside the bloom and we look down into the petals.
      let bx = pos[0] - p.x, bz = pos[2] - p.z;
      let bl = Math.hypot(bx, bz);
      if (bl < 0.01) {
        bx = 0.7;
        bz = 0.7;
        bl = Math.hypot(bx, bz);
      }
      const swing = 0.6;
      const cs = Math.cos(swing), sn = Math.sin(swing);
      const fx = (bx * cs - bz * sn) / bl, fz = (bx * sn + bz * cs) / bl;
      const gy = terrain(pos[0], pos[2]);
      desired.set(pos[0] + fx * 1.75, gy + 2.05, pos[2] + fz * 1.75);
      look.set(pos[0], gy + 1.08, pos[2]);
      if (bloomTime.current > (s.reduced ? 5 : 9)) s.set({ mode: "exploring", bloom: null });
    } else if (s.mode === "timelapse") {
      const a = state.clock.elapsedTime * 0.1;
      const radius = Math.max(26, Math.min(52, boundary * 0.62));
      desired.set(Math.cos(a) * radius, 21 + Math.sin(a * 0.7) * 3, Math.sin(a) * radius);
      look.set(0, 1.4, 0);
      speed = 0;
    } else if (s.mode === "exploring" && s.cameraFocus) {
      const f = s.cameraFocus;
      const d = 4.6;
      desired.set(
        f.x + Math.sin(yaw.current) * Math.cos(pitch.current + 0.1) * d,
        f.y + 0.35 + Math.sin(pitch.current + 0.1) * d,
        f.z + Math.cos(yaw.current) * Math.cos(pitch.current + 0.1) * d,
      );
      desired.y = Math.max(desired.y, ground(desired.x, desired.z) + 0.6);
      look.set(f.x, f.y, f.z);
    } else {
      const dist = distance.current;
      desired.set(
        p.x + Math.sin(yaw.current) * Math.cos(pitch.current) * dist,
        p.y + 1.3 + Math.sin(pitch.current) * dist,
        p.z + Math.cos(yaw.current) * Math.cos(pitch.current) * dist,
      );
      desired.y = Math.max(desired.y, ground(desired.x, desired.z) + 0.6);
      look.set(p.x, p.y + 1.35, p.z);
      for (const [tx, tz, sz] of treeList) {
        tmpDir.copy(desired).sub(look);
        const len = tmpDir.length();
        if (len < 0.001) continue;
        tmpDir.divideScalar(len);
        const along = (tx - look.x) * tmpDir.x + (tz - look.z) * tmpDir.z;
        if (along > 0 && along < len) {
          tmpAt.copy(look).addScaledVector(tmpDir, along);
          if (Math.hypot(tmpAt.x - tx, tmpAt.z - tz) < sz * 0.8 + 0.35)
            desired.copy(look).addScaledVector(tmpDir, Math.max(1.2, along - sz));
        }
      }
    }
    camera.position.lerp(desired, s.reduced || snapCamera ? 1 : 1 - Math.exp(-dt * 5));
    camera.lookAt(look);
    lastMode.current = s.mode;
    const firstButterfly = butterflyTargets[0];
    let butterflyLabel = "", butterflyX = "", butterflyY = "";
    if (firstButterfly) {
      firstButterfly.object.getWorldPosition(tmpWorld);
      tmpWorld.project(camera);
      butterflyLabel = firstButterfly.login;
      butterflyX = String(Math.round(((tmpWorld.x + 1) / 2) * window.innerWidth));
      butterflyY = String(Math.round(((1 - tmpWorld.y) / 2) * window.innerHeight));
    }
    Object.assign(gl.domElement.dataset, {
      x: p.x.toFixed(2),
      y: p.y.toFixed(2),
      z: p.z.toFixed(2),
      mode: s.mode,
      yaw: yaw.current.toFixed(3),
      locked: String(document.pointerLockElement === gl.domElement),
      flowers: String(s.snapshot.contributions.length),
      night: String(s.night),
      near: s.near ? String(s.near.id) : "",
      nearFish: String(s.nearFish),
      timelapse: String(Boolean(s.timelapse)),
      bloom: s.bloom ? String(s.bloom.id) : "",
      butterfly: butterflyLabel,
      butterflyX,
      butterflyY,
    });
  });
  return (
    <group ref={body}>
      <group ref={facing} rotation={[0, Math.PI, 0]}>
        <Character speed={speedRef} airborne={airborne} />
      </group>
    </group>
  );
}
function flowerPositionFallback(id: number): [number, number, number] {
  return [0, 0, 12 + (id % 5)];
}

function WorldReadyGate() {
  const { gl, scene, camera } = useThree();
  const login = useGame((s) => s.snapshot.profile.login);
  const count = useGame((s) => s.snapshot.contributions.length);
  const quality = useGame((s) => s.quality);
  useEffect(() => {
    let cancelled = false;
    let raf2 = 0;
    useGame.setState({ worldReady: false });
    try {
      gl.compile(scene, camera);
    } catch {}
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (!cancelled) useGame.setState({ worldReady: true });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [login, count, quality, gl, scene, camera]);
  return null;
}

function MonetPainterPass() {
  const { gl, scene, camera, size } = useThree();
  const painting = useGame((s) => s.painting);
  const quality = useGame((s) => s.quality);

  const target = useMemo(
    () =>
      new T.WebGLRenderTarget(1, 1, {
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        type: T.UnsignedByteType,
      }),
    [],
  );
  const post = useMemo(() => {
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new T.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: target.texture },
        uTexel: { value: new T.Vector2(1 / 1280, 1 / 720) },
        uRadius: { value: 1.5 },
        uNight: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uTexel;
        uniform float uRadius;
        uniform float uNight;
        varying vec2 vUv;

        // Lightweight hash for subtle linen canvas weave & impasto dab texture.
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        // Fast 4-sector painterly filter: averages into soft Impressionist brush strokes
        // while keeping bridge, flower, and character silhouettes crisp.
        vec3 painterly(vec2 uv, vec2 t) {
          vec3 c0 = texture2D(tDiffuse, uv).rgb;
          vec3 m[4];
          vec3 s[4];
          vec2 dirs[4];
          dirs[0] = vec2(-1.0, -1.0);
          dirs[1] = vec2( 1.0, -1.0);
          dirs[2] = vec2(-1.0,  1.0);
          dirs[3] = vec2( 1.0,  1.0);
          float r = uRadius;
          for (int k = 0; k < 4; k++) {
            vec2 d = dirs[k] * t * r;
            vec3 a = texture2D(tDiffuse, uv + d * 0.55).rgb;
            vec3 b = texture2D(tDiffuse, uv + d * 1.15).rgb;
            vec3 cc = texture2D(tDiffuse, uv + vec2(d.x * 1.25, d.y * 0.35)).rgb;
            vec3 mean = (c0 + a + b + cc) * 0.25;
            vec3 var = (
              (c0 - mean) * (c0 - mean) +
              (a  - mean) * (a  - mean) +
              (b  - mean) * (b  - mean) +
              (cc - mean) * (cc - mean)
            ) * 0.25;
            m[k] = mean;
            s[k] = var;
          }
          float minV = 1e9;
          vec3 outCol = c0;
          for (int k = 0; k < 4; k++) {
            float lumV = s[k].r + s[k].g + s[k].b;
            if (lumV < minV) {
              minV = lumV;
              outCol = m[k];
            }
          }
          return mix(c0, outCol, 0.72);
        }

        void main() {
          vec2 uv = vUv;
          vec3 raw = texture2D(tDiffuse, uv).rgb;
          float paintAmt = 1.0 - smoothstep(0.0, 0.85, uNight);

          // Gentle brushstroke UV ripple keyed to canvas coordinates (static, zero flicker).
          float dab = sin(uv.x * 260.0 + uv.y * 140.0) * cos(uv.y * 230.0 - uv.x * 110.0);
          vec2 warped = uv + vec2(dab, -dab * 0.7) * uTexel * 0.55;

          vec3 col = painterly(warped, uTexel);

          // Monet Giverny daytime harmony: sage/blue-lilac shadows & creamy sunlit highlights.
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col * vec3(0.84, 0.90, 0.98), col * vec3(1.06, 1.04, 0.94), smoothstep(0.18, 0.82, lum));
          col = max(col, vec3(0.05, 0.08, 0.07));
          float g = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(g), col, 1.14);

          // Soft canvas linen weave & impasto grain.
          vec2 px = gl_FragCoord.xy;
          float weave = sin(px.x * 1.15) * 0.5 + 0.5;
          float weft = sin(px.y * 1.2) * 0.5 + 0.5;
          float grain = (hash(floor(px * 0.85)) - 0.5) * 0.035;
          col += (weave * 0.012 + weft * 0.010 - 0.011) + grain;

          // Delicate gallery-painting edge softening.
          vec2 edge = (uv - 0.5) * vec2(1.05, 1.1);
          col *= 1.0 - smoothstep(0.55, 1.02, length(edge)) * 0.22;

          // Blend seamlessly to crisp un-filtered render in night mode.
          col = mix(raw, clamp(col, 0.0, 1.0), paintAmt);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    const sc = new T.Scene();
    sc.add(quad);
    return { cam, mat, sc, quad };
  }, [target]);

  useEffect(() => {
    const scale = quality === "high" ? 0.92 : 0.72;
    const dpr = Math.min(gl.getPixelRatio(), quality === "high" ? 1.5 : 1);
    const w = Math.max(1, Math.round(size.width * dpr * scale));
    const h = Math.max(1, Math.round(size.height * dpr * scale));
    target.setSize(w, h);
    post.mat.uniforms.uTexel.value.set(1 / w, 1 / h);
    post.mat.uniforms.uRadius.value = quality === "high" ? 1.75 : 1.1;
  }, [gl, size.width, size.height, quality, target, post]);

  useEffect(
    () => () => {
      target.dispose();
      post.quad.geometry.dispose();
      post.mat.dispose();
    },
    [target, post],
  );

  // Priority 1 owns the render loop; bypass Monet filter completely in dark/night mode.
  useFrame(() => {
    const n = worldFrame.nightProgress;
    if (!painting || n >= 0.99) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }
    post.mat.uniforms.uNight.value = n;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.render(post.sc, post.cam);
  }, 1);

  return null;
}

export default function Garden() {
  const prs = useGame((s) => s.snapshot.contributions);
  const quality = useGame((s) => s.quality);
  const bloom = useGame((s) => s.bloom);
  const map = useMemo(() => flowerPositionMap(prs), [prs]);
  const bloomPos = bloom ? map.get(bloom.id) : undefined;
  return (
    <Canvas
      shadows={quality === "high"}
      dpr={quality === "high" ? [1, 1.5] : 1}
      camera={{ position: [16, 10, 22], fov: 55, near: 0.1, far: 700 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
    >
      <Scenery />
      <GroveSigns />
      <Keepsakes />
      <Flowers prs={prs} />
      {bloom && bloomPos ? <Flower key={bloom.id} pr={bloom} position={bloomPos} /> : null}
      <Butterflies />
      <Suspense fallback={null}>
        <Player />
      </Suspense>
      <TimelapseDriver />
      <WorldReadyGate />
      <MonetPainterPass />
    </Canvas>
  );
}
