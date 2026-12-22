import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type PetalSpec = {
  length: number;
  width: number;
  /** Outward bend along the petal length (radians at the tip). */
  bow?: number;
  /** Extra recurve near the tip. */
  flare?: number;
  /** Edge curl toward the flower axis. */
  cup?: number;
  ruffle?: number;
  rows?: number;
  cols?: number;
  baseShade?: number;
  tipShade?: number;
  twist?: number;
  tint?: number;
  /** Shifts the edge ruffle so petals vary around the flower. */
  phase?: number;
  leaf?: boolean;
  /** 0 = pointed oval tip, 1 = broad rounded daisy tip. */
  blunt?: number;
  /** Depth of the small dip at the petal tip. */
  notch?: number;
  /** Warm yellow tint that fades from the petal base to the tip. */
  warmBase?: number;
};

/**
 * A single curved petal / leaf surface. Origin at the base, grows along +Y,
 * bows outward toward +Z. Colors are a grayscale light gradient that is
 * multiplied by the flower color, so one material can tint many flowers.
 */
export function petalGeometry(spec: PetalSpec): T.BufferGeometry {
  const {
    length,
    width,
    bow = 0.7,
    flare = 0.3,
    cup = 0.7,
    ruffle = 0.025,
    rows = 6,
    cols = 4,
    baseShade = 0.62,
    tipShade = 1,
    twist = 0,
    tint = 1,
    phase = 0,
    leaf = false,
    blunt = 0,
    notch = 0,
    warmBase = 0,
  } = spec;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const cy: number[] = [0];
  const cz: number[] = [0];
  for (let i = 1; i <= rows; i++) {
    const t = (i - 0.5) / rows;
    const a = bow * (0.2 * t + 0.8 * t * t) + flare * Math.pow(t, 3.4);
    cy[i] = cy[i - 1] + (Math.cos(a) * length) / rows;
    cz[i] = cz[i - 1] + (Math.sin(a) * length) / rows;
  }
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    let w: number;
    if (leaf) {
      w =
        t < 0.16
          ? 0.5 + 0.5 * (t / 0.16)
          : Math.pow(1 - (t - 0.16) / 0.84, 0.85);
    } else {
      const root = 0.12 + 0.88 * Math.min(1, t / 0.2);
      const oval = Math.sqrt(Math.max(0, 1 - Math.pow(t, 3.2)));
      const round = Math.sqrt(Math.max(0, 1 - Math.pow(t, 9)));
      w = root * ((1 - blunt) * oval + blunt * round);
    }
    w *= width;
    const tw = twist * t;
    for (let j = 0; j <= cols; j++) {
      const s = -1 + (2 * j) / cols;
      const x0 = s * w * 0.5;
      let dz = leaf
        ? cup * (1 - Math.abs(s)) * w * 0.22
        : -cup * s * s * w * 0.34;
      dz += ruffle * Math.sin(t * Math.PI * 2.6 + s * 1.9 + phase) * s * s * w * 0.4;
      const rx = x0 * Math.cos(tw) - dz * Math.sin(tw);
      const rz = x0 * Math.sin(tw) + dz * Math.cos(tw);
      const dip =
        notch *
        T.MathUtils.smoothstep(t, 0.72, 1) *
        Math.pow(1 - Math.abs(s), 1.5) *
        length *
        0.22;
      pos.push(rx, cy[i] - dip, cz[i] + rz);
      const vein = leaf
        ? 0.07 * (1 - Math.abs(s)) * (0.4 + 0.6 * (1 - t))
        : 0.04 * (1 - Math.abs(s)) * (0.3 + 0.7 * (1 - t));
      const edge = -0.06 * Math.pow(Math.abs(s), 3) * t;
      const shade = T.MathUtils.clamp(
        (baseShade + (tipShade - baseShade) * Math.pow(t, 0.7) + vein + edge) * tint,
        0.2,
        1.16,
      );
      const warm = warmBase * (1 - Math.pow(t, 0.6));
      col.push(
        shade * (1 + 0.12 * warm),
        shade * (1 + 0.02 * warm),
        shade * (1 - 0.3 * warm),
      );
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export type PetalPlacement = {
  geometry: T.BufferGeometry;
  yaw: number;
  /** Lean away from the flower axis, in radians. */
  tilt?: number;
  radius?: number;
  y?: number;
  shade?: number;
};

/** Merge petals placed around the flower axis into one head geometry. */
export function mergeParts(parts: PetalPlacement[]): T.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const q = new T.Quaternion();
  const e = new T.Euler();
  const v = new T.Vector3();
  const n = new T.Vector3();
  let offset = 0;
  for (const part of parts) {
    const g = part.geometry;
    const p = g.attributes.position;
    const c = g.attributes.color;
    const ng = g.attributes.normal;
    e.set(part.tilt ?? 0, part.yaw, 0, "YXZ");
    q.setFromEuler(e);
    const r = part.radius || 0;
    const ox = Math.sin(part.yaw) * r;
    const oz = Math.cos(part.yaw) * r;
    const oy = part.y || 0;
    const sh = part.shade ?? 1;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyQuaternion(q);
      pos.push(v.x + ox, v.y + oy, v.z + oz);
      n.fromBufferAttribute(ng, i).applyQuaternion(q);
      nor.push(n.x, n.y, n.z);
      col.push(c.getX(i) * sh, c.getY(i) * sh, c.getZ(i) * sh);
    }
    const ind = g.index!;
    for (let k = 0; k < ind.count; k++) idx.push(ind.getX(k) + offset);
    offset += p.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

export type HeadKind = "bloom" | "cup" | "bud";

type CupSpec = {
  height: number;
  radius: number;
  lobes: number;
  /** Rim radius as a share of the widest radius. */
  top?: number;
  belly?: number;
  bulge?: number;
  depth?: number;
  flare?: number;
  twist?: number;
  phase?: number;
  baseShade?: number;
  tipShade?: number;
  tint?: number;
  grooves?: number;
  rows?: number;
  cols?: number;
};

/**
 * Smooth lobed cup. One closed-in silhouette with rounded petal tips at the
 * rim. Used for the folded bud.
 */
export function cupGeometry(spec: CupSpec): T.BufferGeometry {
  const {
    height: H,
    radius: R,
    lobes: L,
    top = 0.7,
    belly = 0.42,
    bulge = 0.09,
    depth = 0.16,
    flare = 0.14,
    twist = 0.3,
    phase = 0,
    baseShade = 0.46,
    tipShade = 1.08,
    tint = 1,
    grooves = 0.8,
    rows: Nv = 14,
    cols: Nt = 64,
  } = spec;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= Nv; i++) {
    const v = i / Nv;
    let prof: number;
    if (v < belly) {
      const u = v / belly;
      prof = 0.16 + 0.84 * Math.sin((u * Math.PI) / 2);
    } else {
      const u = (v - belly) / (1 - belly);
      const s = u * u * (3 - 2 * u);
      prof = 1 - (1 - top) * s;
    }
    prof += Math.pow(v, 6) * flare;
    for (let j = 0; j < Nt; j++) {
      const theta = (j / Nt) * Math.PI * 2;
      const c = Math.cos(L * (theta + twist * v) + phase);
      const petal = 0.5 + 0.5 * c;
      const seam = 1 - petal;
      const lift = Math.min(1, v * 1.8);
      const rad = R * prof * (1 + bulge * (petal - 0.42) * lift);
      const y = H * v * (1 - depth * Math.pow(seam, 1.2) * Math.pow(v, 3.5));
      pos.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
      const grad = baseShade + (tipShade - baseShade) * Math.pow(v, 0.78);
      const vein = 0.055 * Math.pow(petal, 2.5) * (0.25 + 0.75 * v);
      const groove = 1 - (1 - grooves) * Math.pow(seam, 4) * T.MathUtils.smoothstep(v, 0.2, 0.72);
      const shade = T.MathUtils.clamp((grad + vein) * groove * tint, 0.2, 1.16);
      col.push(shade, shade, shade);
    }
  }
  for (let i = 0; i < Nv; i++) {
    for (let j = 0; j < Nt; j++) {
      const j2 = (j + 1) % Nt;
      const a = i * Nt + j;
      const b = i * Nt + j2;
      const c = (i + 1) * Nt + j;
      const d = (i + 1) * Nt + j2;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Ghibli-style flower heads for the instanced field:
 * - bloom: open daisy bowl of broad cupped petals for merged PRs
 * - cup: half-open daisy for open PRs
 * - bud: tight folded bud for closed PRs
 */
export function headGeometry(kind: HeadKind, high = true, fine = false): T.BufferGeometry {
  const rows = fine ? 12 : high ? 9 : 5;
  const cols = fine ? 8 : high ? 6 : 4;
  const parts: PetalPlacement[] = [];
  const built: T.BufferGeometry[] = [];
  const make = (spec: PetalSpec) => {
    const g = petalGeometry({ ...spec, rows, cols });
    built.push(g);
    return g;
  };
  if (kind === "bloom") {
    // Outer ring of broad petals opens into a flat saucer with curled edges.
    const outer = fine ? 12 : high ? 10 : 8;
    for (let i = 0; i < outer; i++) {
      const yaw = (i / outer) * Math.PI * 2 + 0.12 * Math.sin(i * 2.1);
      parts.push({
        geometry: make({
          length: 0.5 * (0.94 + 0.08 * Math.sin(i * 1.7)),
          width: 0.3,
          blunt: 1,
          notch: 0.25,
          warmBase: 0.5,
          bow: 0,
          flare: 0.05,
          cup: 0.7,
          ruffle: 0.012,
          phase: i * 1.3,
          baseShade: 0.8,
          tipShade: 1.04,
        }),
        yaw,
        tilt: 1.15 + 0.05 * Math.sin(i * 2.6),
        y: 0.01,
      });
    }
    // Shorter inner petals lie flat around the golden heart.
    const inner = fine ? 8 : high ? 7 : 5;
    for (let i = 0; i < inner; i++) {
      const yaw = ((i + 0.5) / inner) * Math.PI * 2;
      parts.push({
        geometry: make({
          length: 0.3,
          width: 0.21,
          blunt: 1,
          notch: 0.15,
          warmBase: 0.65,
          bow: 0,
          flare: 0.02,
          cup: 0.75,
          ruffle: 0.01,
          phase: i * 2.3,
          baseShade: 0.76,
          tipShade: 1.02,
          tint: 0.98,
        }),
        yaw,
        tilt: 1 + 0.04 * Math.sin(i * 1.9),
        y: 0.02,
      });
    }
  } else if (kind === "cup") {
    // Half-open flower: petals hold a cupped bowl shape.
    const outer = fine ? 10 : high ? 8 : 7;
    for (let i = 0; i < outer; i++) {
      const yaw = (i / outer) * Math.PI * 2;
      parts.push({
        geometry: make({
          length: 0.4,
          width: 0.25,
          blunt: 0.95,
          notch: 0.2,
          warmBase: 0.5,
          bow: 0.03,
          flare: 0.04,
          cup: 0.8,
          ruffle: 0.01,
          phase: i * 1.6,
          baseShade: 0.78,
          tipShade: 1.04,
        }),
        yaw,
        tilt: 0.95 + 0.04 * Math.sin(i * 2.2),
        y: 0.01,
      });
    }
    const inner = fine ? 6 : high ? 5 : 4;
    for (let i = 0; i < inner; i++) {
      const yaw = ((i + 0.5) / inner) * Math.PI * 2;
      parts.push({
        geometry: make({
          length: 0.25,
          width: 0.18,
          blunt: 0.9,
          notch: 0.12,
          warmBase: 0.65,
          bow: 0.02,
          flare: 0.02,
          cup: 0.85,
          ruffle: 0.008,
          phase: i * 2.7,
          baseShade: 0.74,
          tipShade: 1.02,
          tint: 0.97,
        }),
        yaw,
        tilt: 0.8 + 0.03 * Math.sin(i * 1.8),
        y: 0.02,
      });
    }
  } else {
    const bud = cupGeometry({
      height: 0.46,
      radius: 0.2,
      lobes: 5,
      top: 0.2,
      belly: 0.48,
      bulge: 0.05,
      depth: 0.05,
      flare: 0.03,
      twist: 0.5,
      phase: 0.2,
      baseShade: 0.5,
      tipShade: 1.05,
      rows: fine ? 14 : high ? 8 : 5,
      cols: fine ? 40 : high ? 26 : 16,
    });
    built.push(bud);
    parts.push({ geometry: bud, yaw: 0, y: 0, shade: 1 });
  }
  const g = mergeParts(parts);
  built.forEach((b) => b.dispose());
  return g;
}

/** Gold seed dome with tiny anthers around it. */
export function centerGeometry(high = true): T.BufferGeometry {
  const pieces: T.BufferGeometry[] = [];
  const dome = new T.SphereGeometry(0.11, high ? 16 : 10, high ? 9 : 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  dome.scale(1, 0.7, 1);
  dome.translate(0, 0.09, 0);
  pieces.push(dome);
  const ring = high ? 12 : 7;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    const s = new T.SphereGeometry(0.018, 6, 5);
    s.translate(Math.cos(a) * 0.075, 0.146, Math.sin(a) * 0.075);
    pieces.push(s);
  }
  const inner = high ? 5 : 3;
  for (let i = 0; i < inner; i++) {
    const a = (i / inner) * Math.PI * 2 + 0.4;
    const s = new T.SphereGeometry(0.015, 6, 5);
    s.translate(Math.cos(a) * 0.035, 0.163, Math.sin(a) * 0.035);
    pieces.push(s);
  }
  const merged = mergeGeometries(pieces, false)!;
  pieces.forEach((p) => p.dispose());
  return merged;
}

/** Slender curved grass leaf blade. */
export function leafGeometry(high = true): T.BufferGeometry {
  return petalGeometry({
    length: 0.72,
    width: 0.115,
    bow: 0.72,
    flare: 0.34,
    cup: 0.7,
    ruffle: 0.02,
    rows: high ? 8 : 5,
    cols: high ? 4 : 3,
    baseShade: 0.52,
    tipShade: 1.08,
    leaf: true,
  });
}

/** Gentle S-curved stem, unit height, origin at the ground. */
export function stemGeometry(high = true): T.BufferGeometry {
  const rows = high ? 14 : 8;
  const radial = high ? 8 : 6;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const ox = 0.03 * Math.sin(t * Math.PI);
    const oz = 0.022 * Math.sin(t * Math.PI * 2);
    // Small green calyx flares at the top to cup the flower head.
    const r = 0.022 - 0.01 * t + Math.pow(T.MathUtils.smoothstep(t, 0.9, 1), 2) * 0.075;
    const shade = 0.68 + 0.32 * t;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      pos.push(ox + Math.cos(a) * r, t, oz + Math.sin(a) * r);
      col.push(shade, shade, shade);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + 1;
      const c = a + radial + 1;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
