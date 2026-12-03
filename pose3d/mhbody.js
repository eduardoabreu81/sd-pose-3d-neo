// Pose 3D for Forge Neo - the figure's body: MakeHuman's base mesh (CC0, makehumancommunity.org), shaped by its body
// targets, with its skin weights mapped onto the panel's bones. tools/mh_convert.py makes pose3d/mh/body.json and
// body.bin from a MakeHuman checkout; this module loads them and shapes a body: gender, age, weight, head size, height.

import * as THREE from "../vendor/three/three.module.js";

const DIR = new URL("./mh/", import.meta.url);
const STAMP = new URL(import.meta.url).search; // the loader's cache stamp, so an update reaches the browser

async function load() {
    const [meta, bin] = await Promise.all([
        fetch(new URL(`body.json${STAMP}`, DIR)).then((r) => r.json()),
        fetch(new URL(`body.bin${STAMP}`, DIR)).then((r) => r.arrayBuffer()),
    ]);
    const nAll = meta.vertices;
    const nBody = meta.bodyVertices;
    let o = 0;
    const base = new Float32Array(bin, o, nAll * 3);
    o += nAll * 12;
    const index = new Uint16Array(bin, o, meta.triangles * 3);
    o += meta.triangles * 6;
    const skinBones = new Uint8Array(bin, o, nBody * 4);
    o += nBody * 4;
    const skinWeights = new Uint8Array(bin, o, nBody * 4);
    const targets = {};
    for (const [name, t] of Object.entries(meta.targets)) {
        targets[name] = {
            ids: new Uint16Array(bin, t.offset, t.count),
            d: new Int16Array(bin, t.offset + t.count * 2, t.count * 3),
        };
    }
    return { meta, nAll, nBody, base, index, skinBones, skinWeights, targets, face: facePoints(meta, base, nBody) };
}

// the nose tip and the ears (for OpenPose): vertices picked on the neutral mesh, around the eyes
function facePoints(meta, p, nBody) {
    const mean = (ids) => [0, 1, 2].map((k) => ids.reduce((s, i) => s + p[i * 3 + k], 0) / ids.length);
    const eye = mean(meta.joints.eye_l);
    let nose = 0;
    let earL = 0;
    let earR = 0;
    for (let i = 0; i < nBody; i++) {
        const x = p[i * 3];
        const y = p[i * 3 + 1];
        const z = p[i * 3 + 2];
        if (Math.abs(x) < 0.05 && y < eye[1] && y > eye[1] - 1 && z > p[nose * 3 + 2]) nose = i;
        if (Math.abs(y - eye[1] + 0.25) < 0.35 && z < eye[2] - 0.6 && z > eye[2] - 1.6) {
            if (x > p[earL * 3]) earL = i;
            if (x < p[earR * 3]) earR = i;
        }
    }
    return { nose, ear_l: earL, ear_r: earR };
}

export const DATA = await load();

// -------------------------------------------------------------------------------------------------- shaping a body

// 0..1 around 0.5 -> the weights of MakeHuman's min / average / max targets
function three(v) {
    return v < 0.5 ? { min: (0.5 - v) * 2, average: 1 - (0.5 - v) * 2, max: 0 } : { min: 0, average: 1 - (v - 0.5) * 2, max: (v - 0.5) * 2 };
}

export function targetWeights(b) {
    const w = [];
    const sexes = { female: 1 - b.gender, male: b.gender };
    const ages = { young: b.age, child: 1 - b.age };
    const f = three(b.weight);
    for (const [sex, sw] of Object.entries(sexes)) {
        for (const [age, aw] of Object.entries(ages)) {
            const g = sw * aw;
            if (g < 1e-4) continue;
            w.push([`caucasian-${sex}-${age}`, g]);
            // average muscle; the average weight is the shape as it is
            w.push([`universal-${sex}-${age}-averagemuscle-minweight`, g * f.min]);
            w.push([`universal-${sex}-${age}-averagemuscle-maxweight`, g * f.max]);
        }
    }
    return w.filter(([, x]) => x > 1e-4);
}

// The shaped body, in meters, standing on y = 0: { pos (the body's vertices), joints: {name: Vector3}, face }
export function shapeBody(b) {
    const D = DATA;
    const p = Float32Array.from(D.base);
    for (const [name, wt] of targetWeights(b)) {
        const t = D.targets[name];
        if (!t) continue;
        const k = wt * 2e-4;
        for (let j = 0; j < t.ids.length; j++) {
            const o = t.ids[j] * 3;
            p[o] += t.d[j * 3] * k;
            p[o + 1] += t.d[j * 3 + 1] * k;
            p[o + 2] += t.d[j * 3 + 2] * k;
        }
    }
    const at = (ids) => {
        const v = new THREE.Vector3();
        for (const i of ids) v.x += p[i * 3], v.y += p[i * 3 + 1], v.z += p[i * 3 + 2];
        return v.divideScalar(ids.length);
    };
    const joints = {};
    for (const [name, ids] of Object.entries(D.meta.joints)) joints[name] = at(ids);
    const face = {};
    for (const [name, i] of Object.entries(D.face)) face[name] = new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    face.eye_l = joints.eye_l.clone();
    face.eye_r = joints.eye_r.clone();

    // a bigger or smaller head: the skin that follows the head grows around the head's joint
    if (b.head !== 1) {
        const c = joints.head;
        const hb = D.meta.bones.indexOf("head");
        const nb = D.meta.bones.indexOf("neck");
        for (let i = 0; i < D.nBody; i++) {
            let w = 0;
            for (let s = 0; s < 4; s++) {
                const bi = D.skinBones[i * 4 + s];
                if (bi === hb) w += D.skinWeights[i * 4 + s] / 255;
                else if (bi === nb) w += (0.3 * D.skinWeights[i * 4 + s]) / 255;
            }
            if (!w) continue;
            const k = 1 + (b.head - 1) * w;
            for (let a = 0; a < 3; a++) p[i * 3 + a] = c.getComponent(a) + (p[i * 3 + a] - c.getComponent(a)) * k;
        }
        for (const v of [joints.head_top, ...Object.values(face)]) v.sub(c).multiplyScalar(b.head).add(c);
    }

    // decimeters -> meters at the body's height, feet on the floor
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < D.nBody; i++) {
        lo = Math.min(lo, p[i * 3 + 1]);
        hi = Math.max(hi, p[i * 3 + 1]);
    }
    const s = b.height / 100 / (hi - lo);
    const pos = new Float32Array(D.nBody * 3);
    for (let i = 0; i < D.nBody * 3; i += 3) {
        pos[i] = p[i] * s;
        pos[i + 1] = (p[i + 1] - lo) * s;
        pos[i + 2] = p[i + 2] * s;
    }
    const fix = (v) => v.set(v.x * s, (v.y - lo) * s, v.z * s);
    Object.values(joints).forEach(fix);
    Object.values(face).forEach(fix);
    return { pos, joints, face };
}
