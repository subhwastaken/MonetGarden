import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as T from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

import { useGame } from "../game/store";

export const CHARACTER_MODEL = "/models/adventurer_new.glb?v=6";
let gradient: T.DataTexture | undefined;
function toonGradient() {
  if (!gradient) {
    gradient = new T.DataTexture(new Uint8Array([55, 105, 160, 212, 255]), 5, 1, T.RedFormat);
    gradient.minFilter = T.LinearFilter;
    gradient.magFilter = T.LinearFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

/**
 * Original rigged adventurer (see public/CREDITS.md). Loads the GLB, applies
 * cel shading and soft inverted-hull outlines, and blends idle/walk/run/jump.
 */
export default function Character({
  speed,
  airborne,
}: {
  speed: React.RefObject<number>;
  airborne: React.RefObject<boolean>;
}) {
  const quality = useGame((s) => s.quality);
  const gltf = useGLTF(CHARACTER_MODEL) as unknown as {
    scene: T.Group;
    animations: T.AnimationClip[];
  };
  const model = useMemo(() => {
    const root = cloneSkinned(gltf.scene);
    const cel = new T.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    const outlineMat = new T.MeshBasicMaterial({ color: 0x34312d, side: T.BackSide });
    const outlineMeshes: T.SkinnedMesh[] = [];
    const clonedGeos: T.BufferGeometry[] = [];
    const skinned: T.SkinnedMesh[] = [];
    root.traverse((obj) => {
      const mesh = obj as T.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      if (!mesh.isSkinnedMesh) return;
      mesh.material = cel;
      skinned.push(mesh);
    });
    // Soft inverted-hull outline meshes share the same skeleton.
    for (const mesh of skinned) {
      const outlineGeo = mesh.geometry.clone();
      clonedGeos.push(outlineGeo);
      const pos = outlineGeo.attributes.position;
      const nor = outlineGeo.attributes.normal;
      if (pos && nor) {
        for (let i = 0; i < pos.count; i++) {
          const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
          pos.setXYZ(i, pos.getX(i) + nx * 0.0085, pos.getY(i) + ny * 0.0085, pos.getZ(i) + nz * 0.0085);
        }
        pos.needsUpdate = true;
      }
      const outline = new T.SkinnedMesh(outlineGeo, outlineMat);
      outline.frustumCulled = false;
      outline.castShadow = false;
      outline.bind(mesh.skeleton, mesh.bindMatrix);
      mesh.parent?.add(outline);
      outlineMeshes.push(outline);
    }
    root.scale.setScalar(0.98);
    return { root, outlineMeshes, clonedGeos, cel, outlineMat };
  }, [gltf]);
  const mixerRef = useRef<T.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, T.AnimationAction>>({});
  const current = useRef("Idle");
  useEffect(() => {
    const mixer = new T.AnimationMixer(model.root);
    const actions: Record<string, T.AnimationAction> = {};
    for (const clip of gltf.animations || []) {
      const action = mixer.clipAction(clip);
      if (clip.name === "Jump") {
        action.setLoop(T.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      actions[clip.name] = action;
    }
    actions.Idle?.play();
    mixerRef.current = mixer;
    actionsRef.current = actions;
    current.current = "Idle";
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(model.root);
    };
  }, [gltf, model]);
  useEffect(
    () => {
      const showOutline = quality === "high";
      model.outlineMeshes.forEach((m) => (m.visible = showOutline));
    },
    [model, quality],
  );
  useEffect(
    () => () => {
      model.clonedGeos.forEach((g) => g.dispose());
      model.cel.dispose();
      model.outlineMat.dispose();
    },
    [model],
  );
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const spd = speed.current || 0;
    const air = Boolean(airborne.current);
    const next = air ? "Jump" : spd > 4.4 ? "Run" : spd > 0.25 ? "Walk" : "Idle";
    if (next !== current.current) {
      const actions = actionsRef.current;
      if (actions[next]) {
        actions[next].reset().setEffectiveWeight(1).fadeIn(0.22).play();
      }
      if (actions[current.current]) actions[current.current].fadeOut(0.24);
      current.current = next;
    }
    const actions = actionsRef.current;
    if (current.current === "Walk" && actions.Walk)
      actions.Walk.timeScale = T.MathUtils.clamp(spd / 3.3, 0.65, 1.45);
    if (current.current === "Run" && actions.Run)
      actions.Run.timeScale = T.MathUtils.clamp(spd / 6.4, 0.7, 1.35);
    mixerRef.current?.update(dt);
  });
  return <primitive object={model.root} />;
}
useGLTF.preload(CHARACTER_MODEL);
