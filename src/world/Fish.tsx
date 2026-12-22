import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { playerPosition, worldFrame } from "../game/worldState";
import { random } from "../data/garden";
import { useGame } from "../game/store";

type FishState = {
  x: number;
  z: number;
  angle: number;
  target: number;
  phase: number;
  speed: number;
  color: string;
  turn: number;
};
const RX = 6.9;
const RZ = 4.3;
export default function Fish() {
  const root = useRef<T.Group>(null);
  const reduced = useGame((s) => s.reduced);
  const fish = useMemo<FishState[]>(() => {
    const rng = random(73);
    const colors = ["#edb15d", "#d8c7ad", "#d48053", "#e8a34e", "#cf8a5a"];
    return Array.from({ length: 16 }, (_, i) => {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 0.78;
      return {
        x: Math.cos(a) * RX * r,
        z: Math.sin(a) * RZ * r,
        angle: rng() * Math.PI * 2,
        target: rng() * Math.PI * 2,
        phase: i * 0.9,
        speed: 0.4 + rng() * 0.3,
        color: colors[i % colors.length],
        turn: rng() * Math.PI * 2,
      };
    });
  }, []);
  const lastFeed = useRef(0);
  const ripple = useRef<T.Mesh>(null);
  const rippleStart = useRef(-1);
  useEffect(
    () => () => {
      const grp = root.current;
      if (grp) grp.clear();
    },
    [],
  );
  useFrame(({ clock }, delta) => {
    if (!root.current) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    let max = 0;
    fish.forEach((f, i) => {
      const dxp = playerPosition.x - f.x;
      const dzp = playerPosition.z - f.z;
      const d = Math.hypot(dxp, dzp);
      const flee = d < 3.6 && playerPosition.y < 1.2;
      const now = performance.now();
      const fed = worldFrame.feedFishAt && now - worldFrame.feedFishAt < 1500;
      if (fed) rippleStart.current = worldFrame.feedFishAt;
      // Natural wandering: slowly drifting heading targets, occasional turns.
      f.turn += dt * (0.35 + (i % 3) * 0.08);
      if (Math.sin(f.turn * 0.7 + f.phase) > 0.985 || Math.random() < dt * 0.08)
        f.target = f.angle + (Math.random() - 0.5) * 2.6;
      let wanted = f.target + Math.sin(t * 0.5 + f.phase) * 0.25;
      if (flee) wanted = Math.atan2(f.x - playerPosition.x, f.z - playerPosition.z);
      else if (fed && d < 6) {
        const toPlayer = Math.atan2(playerPosition.x - f.x, playerPosition.z - f.z);
        const orbit = toPlayer + (i % 2 ? 0.9 : -0.9);
        wanted = orbit;
      }
      // Steer back when approaching the shoreline.
      const ellipse = Math.sqrt((f.x * f.x) / (RX * RX) + (f.z * f.z) / (RZ * RZ));
      if (ellipse > 0.8) {
        const inward = Math.atan2(-f.x, -f.z);
        const k = Math.min(1, (ellipse - 0.8) / 0.18);
        const diff = Math.atan2(Math.sin(inward - wanted), Math.cos(inward - wanted));
        wanted += diff * k;
      }
      const turnGap = Math.atan2(Math.sin(wanted - f.angle), Math.cos(wanted - f.angle));
      f.angle += turnGap * Math.min(1, dt * (flee ? 6 : 1.8));
      const boost = flee ? 2.6 : fed ? 1.15 : 1;
      const speed = reduced ? 0.18 : f.speed * boost * (flee ? 1 : 0.85 + 0.15 * Math.sin(t + f.phase));
      f.x += Math.sin(f.angle) * speed * dt;
      f.z += Math.cos(f.angle) * speed * dt;
      // Hard containment inside the pond water.
      const r = Math.sqrt((f.x * f.x) / (RX * RX) + (f.z * f.z) / (RZ * RZ));
      if (r > 0.98) {
        f.x /= r;
        f.z /= r;
        f.target = Math.atan2(-f.x, -f.z);
      }
      max = Math.max(max, r);
      const g = root.current!.children[i];
      if (!g) return;
      const depth = -1.55 + 1.35 * (r * r) * 0.55;
      const y = Math.max(depth + 0.18, -0.24) + Math.sin(t * 1.4 + f.phase) * 0.035;
      g.position.set(f.x, y, f.z);
      g.rotation.y = f.angle + Math.sin(t * 6 + f.phase) * (flee ? 0.08 : 0.03);
      g.rotation.z = T.MathUtils.clamp(-turnGap * 0.35, -0.35, 0.35);
      const tail = g.children[1];
      if (tail) tail.rotation.y = Math.sin(t * (flee ? 20 : 9) + i) * 0.55 * (reduced ? 0.4 : 1);
      const body = g.children[0];
      if (body) body.rotation.x = Math.sin(t * 2 + f.phase) * 0.05;
    });
    if (ripple.current) {
      if (rippleStart.current >= 0) {
        const p = (performance.now() - rippleStart.current) / 1200;
        if (p >= 1) rippleStart.current = -1;
        else {
          ripple.current.visible = true;
          ripple.current.scale.setScalar(0.3 + p * 2.2);
          (ripple.current.material as T.MeshBasicMaterial).opacity = 0.5 * (1 - p);
        }
        if (rippleStart.current < 0) ripple.current.visible = false;
      }
    }
    (root.current.parent as any)?.userData;
    const canvas = document.querySelector("canvas");
    if (canvas) canvas.dataset.fishRadius = max.toFixed(3);
  });
  void lastFeed;
  return (
    <group>
      <group ref={root}>
        {fish.map((f, i) => (
          <group key={i}>
            <mesh scale={[0.1, 0.08, 0.3]}>
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial color={f.color} roughness={0.45} emissive={f.color} emissiveIntensity={0.18} />
            </mesh>
            <group position={[0, 0, -0.28]}>
              <mesh rotation={[0, 0, Math.PI / 2]} scale={[0.12, 0.018, 0.14]}>
                <coneGeometry args={[1, 1, 3]} />
                <meshStandardMaterial color={f.color} side={T.DoubleSide} roughness={0.5} />
              </mesh>
            </group>
            <mesh position={[0, 0.075, 0]} scale={[0.02, 0.06, 0.12]}>
              <coneGeometry args={[1, 1, 3]} />
              <meshStandardMaterial color="#c27747" side={T.DoubleSide} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.065, 0.025, 0.14]}>
                <sphereGeometry args={[0.015, 6, 5]} />
                <meshBasicMaterial color="#252a27" />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, 0.045, 2.2]} visible={false}>
        <ringGeometry args={[0.45, 0.5, 32]} />
        <meshBasicMaterial color="#eafcff" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
