// Builds an ORIGINAL rigged adventurer GLB for Monet Garden.
// Geometry, colors, skeleton and animation clips are authored here (MIT / project license).
// This character is not derived from any existing game character.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import fs from "node:fs";
import path from "node:path";

// Minimal FileReader polyfill for GLTFExporter binary export in Node.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    result = null;
    onloadend = null;
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
      });
    }
  };
}

const scene = new T.Scene();
const bones = [];
const boneByName = {};
let rootBone;
function bone(name, parentName, x, y, z) {
  const b = new T.Bone();
  b.name = name;
  const parent = parentName ? boneByName[parentName] : null;
  if (parent) {
    b.position.set(x - parent.userData.wx, y - parent.userData.wy, z - parent.userData.wz);
    parent.add(b);
  } else {
    b.position.set(x, y, z);
    rootBone = b;
  }
  b.userData.wx = x;
  b.userData.wy = y;
  b.userData.wz = z;
  boneByName[name] = b;
  bones.push(b);
  return b;
}
// Rest pose skeleton (world-space helper coordinates).
bone("root", null, 0, 0, 0);
bone("hips", "root", 0, 0.96, 0);
bone("spine", "hips", 0, 1.12, 0);
bone("chest", "spine", 0, 1.36, 0);
bone("head", "chest", 0, 1.56, 0);
bone("hairL", "head", 0.105, 1.76, -0.03);
bone("hairR", "head", -0.105, 1.76, -0.03);
bone("hairBack", "head", 0, 1.76, -0.12);
bone("scarfL", "chest", -0.065, 1.48, -0.09);
bone("scarfR", "chest", 0.065, 1.48, -0.09);
for (const s of ["L", "R"]) {
  const m = s === "L" ? -1 : 1;
  bone("upperArm" + s, "chest", m * 0.22, 1.46, 0);
  bone("lowerArm" + s, "upperArm" + s, m * 0.30, 1.19, 0.02);
  bone("thigh" + s, "hips", m * 0.10, 0.93, 0);
  bone("shin" + s, "thigh" + s, m * 0.105, 0.52, 0);
  bone("foot" + s, "shin" + s, m * 0.105, 0.10, 0.02);
}
const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
const positions = [];
const normals = [];
const colors = [];
const skinIndices = [];
const skinWeights = [];
const tmpV = new T.Vector3();
const tmpN = new T.Vector3();
const tmpM = new T.Matrix4();
const tmpQ = new T.Quaternion();
const tmpS = new T.Vector3();
const tmpP = new T.Vector3();
const normalMatrix = new T.Matrix3();

function weightsFor(spec, x, y, z) {
  if (typeof spec === "function") return spec(x, y, z);
  if (typeof spec === "string") return [[spec, 1]];
  const [a, b, t] = spec;
  return [
    [a, 1 - t],
    [b, t],
  ];
}
function setSkin(spec, wx, wy, wz) {
  const w = weightsFor(spec, wx, wy, wz).filter(([, v]) => v > 0.001);
  const total = w.reduce((sum, [, v]) => sum + v, 0) || 1;
  const idx = [0, 0, 0, 0];
  const wt = [0, 0, 0, 0];
  w.slice(0, 4).forEach(([name, v], i) => {
    if (boneIndex.get(name) === undefined) throw Error("Unknown bone " + name);
    idx[i] = boneIndex.get(name);
    wt[i] = v / total;
  });
  skinIndices.push(...idx);
  skinWeights.push(...wt);
}
function addGeometry(
  geo,
  { color, color2, weight, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] },
) {
  const g = geo.clone();
  const c1 = new T.Color(color);
  const c2 = color2 ? new T.Color(color2) : null;
  tmpQ.setFromEuler(new T.Euler(rot[0], rot[1], rot[2]));
  tmpM.compose(tmpP.set(pos[0], pos[1], pos[2]), tmpQ, tmpS.set(scale[0], scale[1], scale[2]));
  normalMatrix.getNormalMatrix(tmpM);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const index = g.index;
  const count = index ? index.count : p.count;
  for (let i = 0; i < count; i++) {
    const vi = index ? index.getX(i) : i;
    tmpV.fromBufferAttribute(p, vi).applyMatrix4(tmpM);
    tmpN.fromBufferAttribute(n, vi).applyMatrix3(normalMatrix).normalize();
    positions.push(tmpV.x, tmpV.y, tmpV.z);
    normals.push(tmpN.x, tmpN.y, tmpN.z);
    setSkin(weight, tmpV.x, tmpV.y, tmpV.z);
    const c = c2
      ? c1.clone().lerp(c2, T.MathUtils.clamp((tmpV.y - 0.85) / 0.75, 0, 1))
      : c1;
    colors.push(c.r, c.g, c.b);
  }
  g.dispose();
}
const sphere = (w = 22, h = 16) => new T.SphereGeometry(1, w, h);
const capsule = (r = 0.5, len = 1, seg = 14) => new T.CapsuleGeometry(r, len, 7, seg);
const tubeAlong = (points, radius, radial = 7, segs = 12) =>
  new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    segs,
    radius,
    radial,
    false,
  );

// Original palette: warm skin, auburn hair, teal jacket, moss vest, ochre scarf.
const skin = "#e6b58d";
const skinShade = "#d39d78";
const skinLight = "#f0c7a2";
const hair = "#5c3524";
const hairLight = "#7a4a31";
const hairTip = "#96603f";
const jacket = "#356f69";
const jacketDark = "#285a55";
const jacketLight = "#44847b";
const shirt = "#e8dcc0";
const moss = "#3a6650";
const scarf = "#c78d3f";
const scarfLight = "#e0ab55";
const straw = "#c2a15c";
const strawDark = "#a38444";
const leather = "#7c5233";
const leatherLight = "#a06d42";
const leatherDark = "#593823";
const cream = "#d9c9a3";
const trousers = "#4c4a5e";
const trousersDark = "#3c3b4c";
const boots = "#6e4a32";
const sole = "#3f2b1e";
const gold = "#d8b05a";

// ---- Torso, layered clothing and explorer gear ----
const torsoW = (_x, y) => {
  if (y < 1.02) return [["hips", 0.7], ["spine", 0.3]];
  if (y < 1.22) return [["spine", 0.75], ["chest", 0.25]];
  return [["chest", 0.85], ["spine", 0.15]];
};
addGeometry(sphere(), { color: trousers, weight: "hips", pos: [0, 0.95, 0], scale: [0.165, 0.125, 0.115] });
addGeometry(sphere(), { color: jacketDark, color2: jacket, weight: torsoW, pos: [0, 1.15, 0], scale: [0.172, 0.175, 0.118] });
addGeometry(sphere(), { color: jacket, color2: jacketLight, weight: torsoW, pos: [0, 1.34, 0], scale: [0.205, 0.165, 0.13] });
addGeometry(sphere(), { color: jacket, weight: "chest", pos: [0, 1.445, 0], scale: [0.225, 0.09, 0.125] });
// Shirt front and open jacket layers
addGeometry(sphere(), { color: shirt, weight: torsoW, pos: [0, 1.33, 0.102], scale: [0.062, 0.135, 0.034] });
addGeometry(sphere(), { color: jacketLight, weight: "chest", pos: [-0.062, 1.46, 0.062], rot: [0.15, 0.2, 0.35], scale: [0.055, 0.06, 0.035] });
addGeometry(sphere(), { color: jacketLight, weight: "chest", pos: [0.062, 1.46, 0.062], rot: [0.15, -0.2, -0.35], scale: [0.055, 0.06, 0.035] });
for (const s of [-1, 1]) {
  addGeometry(sphere(), { color: moss, weight: torsoW, pos: [s * 0.105, 1.33, 0.092], rot: [0.05, 0, s * -0.14], scale: [0.046, 0.145, 0.035] });
  addGeometry(sphere(), { color: jacketDark, weight: torsoW, pos: [s * 0.168, 1.24, -0.01], scale: [0.062, 0.175, 0.095] });
  // Jacket hem / coat tails
  addGeometry(sphere(), { color: jacketDark, weight: torsoW, pos: [s * 0.10, 0.93, -0.065], rot: [0.14, 0, s * 0.08], scale: [0.078, 0.2, 0.08] });
}
addGeometry(sphere(), { color: jacketDark, weight: "hips", pos: [0, 0.99, 0.068], scale: [0.14, 0.075, 0.058] });
// Buttons
for (let i = 0; i < 3; i++)
  addGeometry(sphere(10, 8), { color: gold, weight: torsoW, pos: [0, 1.34 - i * 0.075, 0.132 - i * 0.008], scale: [0.014, 0.014, 0.01] });
// Belt, buckle, hip pouch
addGeometry(new T.TorusGeometry(0.17, 0.024, 8, 26), { color: leather, weight: "spine", pos: [0, 1.035, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.8, 1] });
addGeometry(new T.BoxGeometry(0.07, 0.058, 0.026), { color: gold, weight: "spine", pos: [0.005, 1.035, 0.146] });
addGeometry(sphere(), { color: leather, weight: "spine", pos: [-0.165, 0.985, 0.045], rot: [0, 0.3, 0], scale: [0.05, 0.065, 0.045] });
// Leather satchel, flap, buckle and shoulder strap
addGeometry(sphere(), { color: leather, color2: leatherLight, weight: "spine", pos: [0.205, 0.95, -0.015], rot: [0, 0.25, 0], scale: [0.082, 0.105, 0.062] });
addGeometry(sphere(), { color: leatherLight, weight: "spine", pos: [0.205, 1.015, -0.008], rot: [0, 0.25, 0], scale: [0.085, 0.045, 0.066] });
addGeometry(new T.BoxGeometry(0.03, 0.035, 0.02), { color: gold, weight: "spine", pos: [0.195, 0.975, 0.05] });
addGeometry(new T.TorusGeometry(0.215, 0.014, 6, 30), { color: leather, weight: torsoW, pos: [0, 1.28, 0], rot: [0.12, 0.3, 1.02], scale: [1, 0.84, 1] });
// Rolled blanket strapped across the lower back
addGeometry(new T.CylinderGeometry(0.052, 0.052, 0.3, 16), { color: cream, weight: "spine", pos: [0, 1.075, -0.155], rot: [0, 0, Math.PI / 2] });
for (const x of [-0.085, 0.085]) {
  addGeometry(new T.TorusGeometry(0.053, 0.01, 6, 16), { color: leather, weight: "spine", pos: [x, 1.075, -0.155], rot: [0, Math.PI / 2, 0] });
}

// ---- Neck and scarf ----
addGeometry(sphere(), { color: shirt, weight: "chest", pos: [0, 1.515, 0], scale: [0.092, 0.045, 0.082] });
addGeometry(new T.CylinderGeometry(0.047, 0.052, 0.1, 16), { color: skinShade, weight: "head", pos: [0, 1.55, 0.008] });
addGeometry(new T.TorusGeometry(0.096, 0.04, 10, 24), { color: scarf, weight: "chest", pos: [0, 1.535, 0.004], rot: [Math.PI / 2, 0, 0], scale: [1, 0.86, 1] });
addGeometry(new T.TorusGeometry(0.102, 0.03, 8, 24), { color: scarfLight, weight: "chest", pos: [0, 1.495, 0.006], rot: [Math.PI / 2 + 0.12, 0, 0.1], scale: [1, 0.86, 1] });
addGeometry(sphere(), { color: scarf, weight: "chest", pos: [-0.055, 1.475, 0.1], rot: [0, 0, 0.4], scale: [0.045, 0.04, 0.036] });
// Flowing scarf tails (animated by scarfL / scarfR)
const scarfTailW = (boneSide) => (_x, y) => {
  if (y > 1.43) return [["chest", 0.55], [boneSide, 0.45]];
  return [["chest", 0.15], [boneSide, 0.85]];
};
addGeometry(
  tubeAlong([
    [0.045, 1.49, -0.03],
    [0.10, 1.43, -0.1],
    [0.135, 1.28, -0.155],
    [0.125, 1.1, -0.14],
  ], 0.034, 7, 12),
  { color: scarf, color2: scarfLight, weight: scarfTailW("scarfR") },
);
addGeometry(
  tubeAlong([
    [-0.05, 1.49, -0.03],
    [-0.11, 1.42, -0.095],
    [-0.15, 1.29, -0.14],
    [-0.155, 1.13, -0.125],
  ], 0.03, 7, 12),
  { color: scarfLight, color2: scarf, weight: scarfTailW("scarfL") },
);
addGeometry(sphere(12, 8), { color: scarfLight, weight: "scarfR", pos: [0.125, 1.085, -0.14], rot: [0.2, 0, 0.2], scale: [0.036, 0.055, 0.03] });
addGeometry(sphere(12, 8), { color: scarf, weight: "scarfL", pos: [-0.158, 1.115, -0.125], rot: [0.2, 0, -0.2], scale: [0.032, 0.052, 0.028] });

// ---- Head, face and explorer hat ----
addGeometry(sphere(26, 20), { color: skin, color2: skinLight, weight: "head", pos: [0, 1.685, 0.005], scale: [0.121, 0.146, 0.128] });
addGeometry(sphere(), { color: skin, weight: "head", pos: [0, 1.612, 0.03], scale: [0.08, 0.07, 0.082] });
for (const s of [-1, 1]) {
  addGeometry(sphere(), { color: skin, weight: "head", pos: [s * 0.12, 1.675, 0], scale: [0.023, 0.041, 0.02] });
  // Eyes: whites, hazel iris, pupil, catch-light, lid and brow
  addGeometry(sphere(14, 10), { color: "#fbf5e8", weight: "head", pos: [s * 0.046, 1.69, 0.116], rot: [0, 0, s * -0.05], scale: [0.027, 0.02, 0.012] });
  addGeometry(sphere(12, 8), { color: "#4f6b55", weight: "head", pos: [s * 0.046, 1.689, 0.125], scale: [0.015, 0.016, 0.008] });
  addGeometry(sphere(10, 8), { color: "#1d2320", weight: "head", pos: [s * 0.046, 1.689, 0.13], scale: [0.0075, 0.009, 0.004] });
  addGeometry(sphere(8, 6), { color: "#ffffff", weight: "head", pos: [s * 0.041, 1.696, 0.133], scale: [0.0035, 0.004, 0.002] });
  addGeometry(sphere(10, 6), { color: skinShade, weight: "head", pos: [s * 0.046, 1.705, 0.12], rot: [0, 0, s * 0.05], scale: [0.029, 0.006, 0.01] });
  addGeometry(sphere(10, 6), { color: hair, weight: "head", pos: [s * 0.048, 1.725, 0.119], rot: [0, 0, s * -0.1], scale: [0.033, 0.0065, 0.009] });
  addGeometry(sphere(8, 6), { color: "#dda183", weight: "head", pos: [s * 0.082, 1.648, 0.095], scale: [0.023, 0.012, 0.008] });
}
addGeometry(sphere(10, 8), { color: skinLight, weight: "head", pos: [0, 1.675, 0.126], scale: [0.017, 0.036, 0.022] });
addGeometry(sphere(10, 8), { color: skinShade, weight: "head", pos: [0, 1.65, 0.145], scale: [0.021, 0.019, 0.02] });
addGeometry(sphere(12, 6), { color: "#b97a68", weight: "head", pos: [0, 1.617, 0.115], scale: [0.028, 0.0065, 0.009] });
addGeometry(sphere(12, 6), { color: "#cf9382", weight: "head", pos: [0, 1.608, 0.114], scale: [0.023, 0.0075, 0.009] });
// Wide-brimmed straw explorer hat with a leather band and leaf pin
const hatTilt = [0.1, 0, 0.055];
addGeometry(new T.CylinderGeometry(0.32, 0.345, 0.02, 32), { color: straw, color2: strawDark, weight: "head", pos: [0.004, 1.79, -0.005], rot: hatTilt, scale: [1, 1, 0.93] });
addGeometry(sphere(26, 16), { color: straw, color2: strawDark, weight: "head", pos: [0.005, 1.83, -0.01], rot: hatTilt, scale: [0.152, 0.098, 0.152] });
addGeometry(sphere(20, 12), { color: straw, weight: "head", pos: [0.005, 1.872, -0.01], rot: hatTilt, scale: [0.105, 0.055, 0.105] });
addGeometry(new T.TorusGeometry(0.146, 0.02, 8, 28), { color: "#8f5a35", weight: "head", pos: [0.005, 1.812, -0.01], rot: [Math.PI / 2 + 0.1, 0, 0.055], scale: [1, 0.96, 1] });
addGeometry(sphere(12, 8), { color: moss, weight: "head", pos: [0.145, 1.865, -0.02], rot: [0.1, 0.2, -0.75], scale: [0.018, 0.085, 0.01] });
addGeometry(sphere(12, 8), { color: "#c7903f", weight: "head", pos: [0.158, 1.86, -0.025], rot: [0.1, 0.2, -0.35], scale: [0.013, 0.068, 0.009] });

// ---- Flowing layered hair under the hat ----
addGeometry(sphere(), { color: hair, weight: "head", pos: [0, 1.74, -0.015], scale: [0.132, 0.105, 0.14] });
// Side-swept bangs
const bangW = (x, y) => (y > 1.72 ? [["head", 1]] : [["head", 1]]);
addGeometry(tubeAlong([[0.03, 1.79, 0.105], [0.07, 1.74, 0.128], [0.092, 1.675, 0.108]], 0.026, 7, 10), { color: hairLight, weight: bangW });
addGeometry(tubeAlong([[-0.015, 1.795, 0.11], [-0.055, 1.745, 0.127], [-0.078, 1.68, 0.112]], 0.024, 7, 10), { color: hair, weight: bangW });
addGeometry(tubeAlong([[0.01, 1.8, 0.112], [0.025, 1.755, 0.132], [0.018, 1.7, 0.125]], 0.02, 6, 9), { color: hairTip, weight: bangW });
// Side locks framing the face
for (const side of [-1, 1]) {
  const bn = side < 0 ? "hairL" : "hairR";
  const w = (_x, y) => (y > 1.72 ? [["head", 0.75], [bn, 0.25]] : [["head", 0.2], [bn, 0.8]]);
  for (let k = 0; k < 2; k++) {
    const x0 = side * (0.105 + k * 0.012);
    addGeometry(
      tubeAlong([
        [x0, 1.76, 0.015 - k * 0.03],
        [x0 + side * 0.032, 1.66, 0.02 - k * 0.03],
        [x0 + side * 0.036, 1.54, -0.005 - k * 0.025],
        [x0 + side * 0.02, 1.43, -0.02 - k * 0.02],
      ], 0.026 - k * 0.004, 6, 11),
      { color: k ? hairLight : hair, color2: hairTip, weight: w },
    );
  }
}
// Long back hair
for (let k = 0; k < 7; k++) {
  const t = (k - 3) / 3;
  const x = t * 0.11;
  const len = 0.48 - Math.abs(t) * 0.08;
  const w = (_x, y) => (y > 1.72 ? [["head", 0.6], ["hairBack", 0.4]] : [["head", 0.12], ["hairBack", 0.88]]);
  addGeometry(
    tubeAlong([
      [x, 1.76, -0.1],
      [x * 1.12, 1.62, -0.175],
      [x * 1.18, 1.76 - len * 0.72, -0.195],
      [x * 1.0, 1.76 - len - 0.02, -0.155],
    ], 0.032 - Math.abs(t) * 0.004, 6, 12),
    { color: k % 3 === 0 ? hairTip : k % 2 ? hair : hairLight, weight: w },
  );
}

// ---- Arms and hands ----
for (const s of [-1, 1]) {
  const side = s < 0 ? "L" : "R";
  const ua = "upperArm" + side;
  const la = "lowerArm" + side;
  addGeometry(sphere(), { color: jacket, weight: ua, pos: [s * 0.225, 1.445, 0], scale: [0.092, 0.085, 0.096] });
  addGeometry(sphere(), { color: moss, weight: ua, pos: [s * 0.245, 1.435, 0], rot: [0, 0, s * -0.2], scale: [0.08, 0.06, 0.085] });
  addGeometry(capsule(0.05, 0.15, 14), { color: jacket, color2: jacketDark, weight: ua, pos: [s * 0.25, 1.335, 0.005], rot: [0, 0, s * -0.14] });
  addGeometry(sphere(), { color: jacketDark, weight: la, pos: [s * 0.30, 1.19, 0.02], scale: [0.056, 0.06, 0.056] });
  addGeometry(capsule(0.043, 0.115, 14), { color: jacketLight, color2: jacket, weight: la, pos: [s * 0.313, 1.1, 0.026], rot: [0.05, 0, s * -0.1] });
  addGeometry(new T.TorusGeometry(0.046, 0.015, 8, 16), { color: shirt, weight: la, pos: [s * 0.322, 1.022, 0.031], rot: [Math.PI / 2, 0, 0] });
  addGeometry(sphere(), { color: skin, weight: la, pos: [s * 0.326, 0.962, 0.036], scale: [0.044, 0.058, 0.048] });
  addGeometry(sphere(12, 8), { color: skin, weight: la, pos: [s * 0.294, 0.972, 0.052], rot: [0.2, 0, s * 0.65], scale: [0.017, 0.032, 0.02] });
  addGeometry(sphere(10, 8), { color: skinShade, weight: la, pos: [s * 0.328, 0.925, 0.04], scale: [0.036, 0.022, 0.036] });
}

// ---- Legs, trousers and boots ----
for (const s of [-1, 1]) {
  const side = s < 0 ? "L" : "R";
  const th = "thigh" + side;
  const sh = "shin" + side;
  const ft = "foot" + side;
  addGeometry(capsule(0.07, 0.17, 14), { color: trousers, color2: trousersDark, weight: th, pos: [s * 0.1, 0.76, 0] });
  addGeometry(sphere(), { color: trousersDark, weight: sh, pos: [s * 0.105, 0.53, 0.004], scale: [0.068, 0.07, 0.07] });
  addGeometry(sphere(12, 8), { color: leatherLight, weight: sh, pos: [s * 0.105, 0.535, 0.062], scale: [0.042, 0.05, 0.014] });
  addGeometry(capsule(0.057, 0.135, 14), { color: trousersDark, weight: sh, pos: [s * 0.108, 0.39, 0.004] });
  addGeometry(new T.TorusGeometry(0.063, 0.02, 8, 18), { color: leatherLight, weight: sh, pos: [s * 0.108, 0.295, 0.006], rot: [Math.PI / 2, 0, 0] });
  addGeometry(capsule(0.058, 0.09, 14), { color: boots, color2: leatherDark, weight: sh, pos: [s * 0.108, 0.23, 0.01] });
  for (let l = 0; l < 2; l++)
    addGeometry(new T.BoxGeometry(0.05, 0.007, 0.012), { color: leatherDark, weight: sh, pos: [s * 0.108, 0.205 - l * 0.028, 0.066] });
  addGeometry(sphere(20, 14), { color: boots, weight: ft, pos: [s * 0.108, 0.072, 0.06], scale: [0.074, 0.06, 0.142] });
  addGeometry(sphere(), { color: leatherDark, weight: ft, pos: [s * 0.108, 0.058, 0.16], scale: [0.054, 0.04, 0.048] });
  addGeometry(sphere(), { color: sole, weight: ft, pos: [s * 0.108, 0.028, 0.055], scale: [0.078, 0.022, 0.15] });
  addGeometry(sphere(), { color: sole, weight: ft, pos: [s * 0.108, 0.014, 0.14], scale: [0.06, 0.016, 0.055] });
}

// ---- Assemble SkinnedMesh ----
const geo = new T.BufferGeometry();
geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(skinIndices, 4));
geo.setAttribute("skinWeight", new T.Float32BufferAttribute(skinWeights, 4));
geo.computeBoundingSphere();
geo.computeBoundingBox();
const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
const mesh = new T.SkinnedMesh(geo, material);
mesh.name = "AdventurerBody";
scene.add(rootBone);
scene.add(mesh);
scene.updateMatrixWorld(true);
// Skeleton inverses must be calculated after the rest pose is positioned.
const skeleton = new T.Skeleton(bones);
mesh.bind(skeleton, new T.Matrix4());
scene.updateMatrixWorld(true);

// ---- Animation clips ----
function quatTracks(keys) {
  const tracks = [];
  const e = new T.Euler();
  const q = new T.Quaternion();
  for (const key of keys) {
    if (key.euler) {
      const values = [];
      for (const r of key.euler) {
        e.set(r[0], r[1], r[2]);
        q.setFromEuler(e);
        values.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new T.QuaternionKeyframeTrack(`${key.name}.quaternion`, key.times, values));
    }
    if (key.positions) {
      const values = [];
      for (const p of key.positions) values.push(p[0], p[1], p[2]);
      tracks.push(new T.VectorKeyframeTrack(`${key.name}.position`, key.times, values));
    }
  }
  return tracks;
}
const hipsRest = [0, 0.96, 0];
function hipsKeys(times, ys) {
  return {
    name: "hips",
    times,
    positions: ys.map((y) => [hipsRest[0], hipsRest[1] + y, hipsRest[2]]),
  };
}
const idleTimes = [0, 1, 2, 3, 4];
const idle = quatTracks([
  hipsKeys(idleTimes, [0, 0.006, 0, 0.006, 0]),
  { name: "spine", times: idleTimes, euler: [[0.02, 0, 0], [0.035, 0, 0.015], [0.02, 0, 0], [0.035, 0, -0.015], [0.02, 0, 0]] },
  { name: "chest", times: idleTimes, euler: [[0, 0, 0], [0.015, 0.03, 0], [0, 0, 0], [0.015, -0.03, 0], [0, 0, 0]] },
  { name: "head", times: idleTimes, euler: [[0.02, 0, 0], [0.03, 0.06, 0.02], [0.02, 0, 0], [0.03, -0.06, -0.02], [0.02, 0, 0]] },
  { name: "upperArmL", times: idleTimes, euler: [[0.05, 0, -0.06], [0.09, 0, -0.08], [0.05, 0, -0.06], [0.09, 0, -0.04], [0.05, 0, -0.06]] },
  { name: "upperArmR", times: idleTimes, euler: [[0.05, 0, 0.06], [0.09, 0, 0.04], [0.05, 0, 0.06], [0.09, 0, 0.08], [0.05, 0, 0.06]] },
  { name: "lowerArmL", times: idleTimes, euler: [[-0.18, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0]] },
  { name: "lowerArmR", times: idleTimes, euler: [[-0.18, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0]] },
  { name: "hairL", times: idleTimes, euler: [[0, 0, 0.04], [0.02, 0, 0.09], [0, 0, 0.04], [0.02, 0, 0.07], [0, 0, 0.04]] },
  { name: "hairR", times: idleTimes, euler: [[0, 0, -0.04], [0.02, 0, -0.07], [0, 0, -0.04], [0.02, 0, -0.09], [0, 0, -0.04]] },
  { name: "hairBack", times: idleTimes, euler: [[0.05, 0, 0], [0.1, 0.03, 0], [0.05, 0, 0], [0.1, -0.03, 0], [0.05, 0, 0]] },
  { name: "scarfL", times: idleTimes, euler: [[0.04, 0, 0.05], [0.1, 0.02, 0.1], [0.04, 0, 0.05], [0.09, -0.02, 0.08], [0.04, 0, 0.05]] },
  { name: "scarfR", times: idleTimes, euler: [[0.05, 0, -0.05], [0.11, -0.02, -0.09], [0.05, 0, -0.05], [0.1, 0.02, -0.07], [0.05, 0, -0.05]] },
]);
const clipIdle = new T.AnimationClip("Idle", 4, idle);

function locomotion(name, duration, speed, leg, arm, lean, bob, hairSway) {
  const n = 9;
  const times = Array.from({ length: n }, (_, i) => (i / (n - 1)) * duration);
  const ph = (i) => (i / (n - 1)) * Math.PI * 2;
  const keys = [];
  keys.push(hipsKeys(times, times.map((_, i) => -Math.abs(Math.sin(ph(i))) * bob + bob * 0.4)));
  keys.push({ name: "spine", times, euler: times.map((_, i) => [lean * 0.6, Math.sin(ph(i)) * 0.06 * speed, 0]) });
  keys.push({ name: "chest", times, euler: times.map((_, i) => [lean, -Math.sin(ph(i)) * 0.1 * speed, 0]) });
  keys.push({ name: "head", times, euler: times.map((_, i) => [-lean * 0.5, Math.sin(ph(i)) * 0.03, 0]) });
  for (const side of [-1, 1]) {
    const s = side < 0 ? "L" : "R";
    const phase = side < 0 ? 0 : Math.PI;
    keys.push({ name: "thigh" + s, times, euler: times.map((_, i) => [-Math.sin(ph(i) + phase) * leg, 0, 0]) });
    keys.push({ name: "shin" + s, times, euler: times.map((_, i) => [Math.max(0, Math.sin(ph(i) + phase + 1.3)) * leg * 1.25, 0, 0]) });
    keys.push({ name: "foot" + s, times, euler: times.map((_, i) => [Math.sin(ph(i) + phase + 0.5) * leg * 0.25, 0, 0]) });
    keys.push({ name: "upperArm" + s, times, euler: times.map((_, i) => [Math.sin(ph(i) + phase) * arm, 0, side * 0.05]) });
    keys.push({ name: "lowerArm" + s, times, euler: times.map((_, i) => [-Math.max(0.1, 0.35 + Math.sin(ph(i) + phase) * 0.25) * speed * 0.8 - (speed > 1 ? 0.4 : 0), 0, 0]) });
  }
  keys.push({ name: "hairL", times, euler: times.map((_, i) => [Math.sin(ph(i)) * hairSway, 0, 0.06 + hairSway * 0.5]) });
  keys.push({ name: "hairR", times, euler: times.map((_, i) => [Math.sin(ph(i) + 0.3) * hairSway, 0, -0.06 - hairSway * 0.5]) });
  keys.push({ name: "hairBack", times, euler: times.map((_, i) => [0.08 + Math.sin(ph(i) * 2) * hairSway * 1.4, 0, 0]) });
  keys.push({ name: "scarfL", times, euler: times.map((_, i) => [0.12 + Math.sin(ph(i) + 1.2) * hairSway * 2.2, 0, 0.08]) });
  keys.push({ name: "scarfR", times, euler: times.map((_, i) => [0.14 + Math.sin(ph(i) + 1.8) * hairSway * 2.4, 0, -0.08]) });
  return new T.AnimationClip(name, duration, quatTracks(keys));
}
const clipWalk = locomotion("Walk", 1.0, 0.75, 0.52, 0.42, 0.045, 0.03, 0.08);
const clipRun = locomotion("Run", 0.66, 1.25, 0.92, 0.85, 0.2, 0.055, 0.16);
const jumpTimes = [0, 0.12, 0.3, 0.52, 0.72, 0.85];
const jump = quatTracks([
  hipsKeys(jumpTimes, [0, -0.06, 0.1, 0.08, -0.05, 0]),
  { name: "spine", times: jumpTimes, euler: [[0, 0, 0], [0.18, 0, 0], [-0.05, 0, 0], [0.02, 0, 0], [0.15, 0, 0], [0, 0, 0]] },
  { name: "chest", times: jumpTimes, euler: [[0, 0, 0], [0.12, 0, 0], [-0.1, 0, 0], [0, 0, 0], [0.1, 0, 0], [0, 0, 0]] },
  { name: "head", times: jumpTimes, euler: [[0, 0, 0], [0.1, 0, 0], [-0.12, 0, 0], [-0.05, 0, 0], [0.08, 0, 0], [0, 0, 0]] },
  { name: "thighL", times: jumpTimes, euler: [[0, 0, 0], [-0.55, 0, 0], [-0.65, 0, 0], [-0.35, 0, 0], [-0.45, 0, 0], [0, 0, 0]] },
  { name: "thighR", times: jumpTimes, euler: [[0, 0, 0], [-0.55, 0, 0], [-0.25, 0, 0], [-0.15, 0, 0], [-0.45, 0, 0], [0, 0, 0]] },
  { name: "shinL", times: jumpTimes, euler: [[0, 0, 0], [0.85, 0, 0], [1.0, 0, 0], [0.5, 0, 0], [0.7, 0, 0], [0, 0, 0]] },
  { name: "shinR", times: jumpTimes, euler: [[0, 0, 0], [0.85, 0, 0], [0.55, 0, 0], [0.35, 0, 0], [0.7, 0, 0], [0, 0, 0]] },
  { name: "footL", times: jumpTimes, euler: [[0, 0, 0], [-0.2, 0, 0], [0.25, 0, 0], [0.2, 0, 0], [-0.15, 0, 0], [0, 0, 0]] },
  { name: "footR", times: jumpTimes, euler: [[0, 0, 0], [-0.2, 0, 0], [0.2, 0, 0], [0.15, 0, 0], [-0.15, 0, 0], [0, 0, 0]] },
  { name: "upperArmL", times: jumpTimes, euler: [[0.05, 0, -0.06], [0.45, 0, -0.25], [-1.5, 0, -0.45], [-1.3, 0, -0.5], [0.35, 0, -0.2], [0.05, 0, -0.06]] },
  { name: "upperArmR", times: jumpTimes, euler: [[0.05, 0, 0.06], [0.45, 0, 0.25], [-1.5, 0, 0.45], [-1.3, 0, 0.5], [0.35, 0, 0.2], [0.05, 0, 0.06]] },
  { name: "lowerArmL", times: jumpTimes, euler: [[-0.18, 0, 0], [-0.5, 0, 0], [-0.25, 0, 0], [-0.3, 0, 0], [-0.5, 0, 0], [-0.18, 0, 0]] },
  { name: "lowerArmR", times: jumpTimes, euler: [[-0.18, 0, 0], [-0.5, 0, 0], [-0.25, 0, 0], [-0.3, 0, 0], [-0.5, 0, 0], [-0.18, 0, 0]] },
  { name: "hairL", times: jumpTimes, euler: [[0, 0, 0.04], [0.1, 0, 0.1], [0.55, 0, 0.35], [0.45, 0, 0.3], [0.1, 0, 0.1], [0, 0, 0.04]] },
  { name: "hairR", times: jumpTimes, euler: [[0, 0, -0.04], [0.1, 0, -0.1], [0.55, 0, -0.35], [0.45, 0, -0.3], [0.1, 0, -0.1], [0, 0, -0.04]] },
  { name: "hairBack", times: jumpTimes, euler: [[0.05, 0, 0], [0.15, 0, 0], [0.5, 0, 0], [0.42, 0, 0], [0.12, 0, 0], [0.05, 0, 0]] },
  { name: "scarfL", times: jumpTimes, euler: [[0.08, 0, 0.06], [0.2, 0, 0.1], [0.55, 0, 0.22], [0.45, 0, 0.18], [0.15, 0, 0.08], [0.08, 0, 0.06]] },
  { name: "scarfR", times: jumpTimes, euler: [[0.08, 0, -0.06], [0.2, 0, -0.1], [0.6, 0, -0.2], [0.5, 0, -0.16], [0.15, 0, -0.08], [0.08, 0, -0.06]] },
]);
const clipJump = new T.AnimationClip("Jump", 0.85, jump);

const exporter = new GLTFExporter();
const buffer = await exporter.parseAsync(scene, {
  binary: true,
  animations: [clipIdle, clipWalk, clipRun, clipJump],
  onlyVisible: true,
});
const out = path.resolve("public/models/adventurer.glb");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(buffer));
console.log(
  JSON.stringify({
    output: out,
    bytes: buffer.byteLength,
    vertices: positions.length / 3,
    bones: bones.length,
    clips: [clipIdle, clipWalk, clipRun, clipJump].map((c) => ({ name: c.name, duration: c.duration })),
  }),
);
