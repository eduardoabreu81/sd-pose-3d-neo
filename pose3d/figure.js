// Pose 3D for Forge Neo - the figure: a skeleton of THREE.Bone joints and one skinned body over it.
// The body is MakeHuman's base mesh shaped by the body's measures (pose3d/mhbody.js). MakeHuman models it in an A-pose,
// the panel's joints rest in a T-pose: the bones are bound to the mesh turned to the mesh's own pose, so a joint's
// rotation of zero puts it back in the T-pose and every pose keeps its meaning.

import * as THREE from "../vendor/three/three.module.js";
import { DATA, shapeBody } from "./mhbody.js";
import { BONE, BONES, DEG, FINGERS, POSABLE, handRotations, normalizeBody } from "./rig.js";

export const FIGURE_COLORS = ["#d8b878", "#8fb4d8", "#d89aa8", "#9cc48c"];

// the skin's tint while a joint is picked: the joint itself, and what it moves
const HIGHLIGHT = [0.62, 0.78, 1.3];
const CHAIN = [0.8, 0.88, 1.1];
const PLAIN = [1, 1, 1];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// the rotation that takes the frame (dir, ref) to the frame (dir2, ref2): dir onto dir2, then ref as close to ref2
function frameTo(dir, ref, dir2, ref2) {
    const frame = (d, r) => {
        const x = d.clone().normalize();
        const z = r.clone().addScaledVector(x, -r.dot(x)).normalize();
        return new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z);
    };
    return new THREE.Quaternion().setFromRotationMatrix(frame(dir2, ref2).multiply(frame(dir, ref).transpose()));
}

// the shortest turn from a to b, after q
const turn = (a, b, q) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()).multiply(q);

// Each bone's world rotation in the mesh's pose: the arms down and forward, the hands and fingers as modelled, the legs
// a little apart. Spine, neck, head, collarbones and feet are taken as they are (they rest as in the T-pose).
function bindRotations(J) {
    const Q = {};
    for (const b of BONES) Q[b.name] = new THREE.Quaternion();
    const dir = (a, b) => J[b].clone().sub(J[a]);
    for (const side of ["l", "r"]) {
        const sx = side === "l" ? 1 : -1;
        const n = (name) => `${name}_${side}`;
        const upper = dir(n("upperarm"), n("forearm"));
        const fore = dir(n("forearm"), n("hand"));
        Q[n("upperarm")] = frameTo(V(sx, 0, 0), V(0, 0, 1), upper, V(0, 0, 1));
        Q[n("forearm")] = turn(upper, fore, Q[n("upperarm")]);
        Q[n("hand")] = frameTo(V(sx, 0, 0), V(0, 0, 1), dir(n("hand"), n("middle1")), dir(n("pinky1"), n("index1")));
        const back = V(0, 1, 0).applyQuaternion(Q[n("hand")]);
        for (const f of FINGERS) {
            const seg = [1, 2, 3].map((i) => n(`${f.name}${i}`));
            const ds = [dir(seg[0], seg[1]), dir(seg[1], seg[2]), dir(seg[2], n(`${f.name}_tip`))];
            const canon = V(...BONE[seg[0]].tip);
            Q[seg[0]] = frameTo(canon, V(0, 1, 0), ds[0], back);
            Q[seg[1]] = turn(ds[0], ds[1], Q[seg[0]]);
            Q[seg[2]] = turn(ds[1], ds[2], Q[seg[1]]);
        }
        const thigh = dir(n("thigh"), n("shin"));
        Q[n("thigh")] = frameTo(V(0, -1, 0), V(0, 0, 1), thigh, V(0, 0, 1));
        Q[n("shin")] = turn(thigh, dir(n("shin"), n("foot")), Q[n("thigh")]);
    }
    return Q;
}

export class Figure {
    constructor(state, index = 0) {
        this.state = state;
        this.index = index;
        this.root = new THREE.Group();
        this.root.name = "pose3d-figure";
        this.bones = {};
        this.meshes = [];
        this.markers = {};
        this.highlighted = null;
        this.build();
    }

    get color() {
        return this.state.color || FIGURE_COLORS[this.index % FIGURE_COLORS.length];
    }

    build() {
        this.disposeMeshes();
        this.root.clear();
        // built at the origin: the skin is bound to the bones as they are now
        this.root.position.set(0, 0, 0);
        this.root.rotation.set(0, 0, 0);
        this.root.updateMatrixWorld(true);
        this.bones = {};
        this.meshes = [];
        this.markers = {};
        const body = normalizeBody(this.state.body);
        this.state.body = body;
        const { pos, joints: J, face } = shapeBody(body);
        const Q = bindRotations(J);
        // the bones on the mesh's joints, each turned to the mesh's pose
        for (const bone of BONES) {
            const obj = new THREE.Bone();
            obj.name = bone.name;
            const parentQ = bone.parent ? Q[bone.parent] : new THREE.Quaternion();
            const inv = parentQ.clone().invert();
            const from = bone.parent ? J[bone.parent] : V(0, 0, 0);
            obj.position.copy(J[bone.name]).sub(from).applyQuaternion(inv);
            obj.quaternion.copy(inv).multiply(Q[bone.name]);
            (bone.parent ? this.bones[bone.parent] : this.root).add(obj);
            this.bones[bone.name] = obj;
        }
        // points for OpenPose: the face, and the finger tips
        const mark = (name, bone, p) => {
            const m = new THREE.Object3D();
            m.position.copy(p).sub(J[bone]).applyQuaternion(Q[bone].clone().invert());
            this.bones[bone].add(m);
            this.markers[name] = m;
        };
        for (const [name, p] of Object.entries(face)) mark(name, "head", p);
        for (const side of ["l", "r"]) for (const f of FINGERS) mark(`${f.name}_tip_${side}`, `${f.name}3_${side}`, J[`${f.name}_tip_${side}`]);
        this.root.updateMatrixWorld(true);

        const skel = new THREE.Skeleton(BONES.map((b) => this.bones[b.name]));
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setIndex(new THREE.BufferAttribute(DATA.index, 1));
        const idxOf = DATA.meta.bones.map((name) => BONES.findIndex((b) => b.name === name));
        const n = DATA.nBody;
        const si = new Uint16Array(n * 4);
        const sw = new Float32Array(n * 4);
        const dominant = new Uint16Array(n);
        for (let i = 0; i < n; i++) {
            let best = 0;
            for (let k = 0; k < 4; k++) {
                si[i * 4 + k] = idxOf[DATA.skinBones[i * 4 + k]];
                sw[i * 4 + k] = DATA.skinWeights[i * 4 + k] / 255;
                if (sw[i * 4 + k] > sw[i * 4 + best]) best = k;
            }
            dominant[i] = si[i * 4 + best];
        }
        geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
        geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
        geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        geo.userData.dominant = dominant;
        geo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.45, metalness: 0, vertexColors: true });
        const mesh = new THREE.SkinnedMesh(geo, mat);
        mesh.name = "body";
        mesh.frustumCulled = false;
        this.root.add(mesh);
        mesh.bind(skel);
        mesh.userData = { figure: this, skinned: true, part: "body" };
        this.meshes = [mesh];
        this.skins = [mesh];
        // the eyeballs (MakeHuman keeps them apart from the body), on the head
        const r = face.eye_l.distanceTo(face.eye_r) * 0.19;
        for (const side of ["l", "r"]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.3, metalness: 0 }));
            eye.position.copy(this.markers[`eye_${side}`].position);
            eye.userData = { figure: this, bone: "head" };
            this.bones.head.add(eye);
            this.meshes.push(eye);
        }
        this.skeleton = skel;
        this.applyPose();
        this.setHighlight(this.highlighted);
    }

    applyPose() {
        const pose = this.state.pose || {};
        for (const name of POSABLE) {
            const r = pose[name] || [0, 0, 0];
            this.bones[name].rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, "XYZ");
        }
        for (const side of ["l", "r"]) {
            const rots = handRotations(side, this.state.hands?.[side]);
            for (const [name, r] of Object.entries(rots)) this.bones[name].rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, "XYZ");
        }
        this.root.position.fromArray(this.state.position || [0, 0, 0]);
        this.root.updateMatrixWorld(true);
    }

    // read a joint's rotation back into the state (after the gizmo turned it)
    readJoint(name) {
        const e = new THREE.Euler().setFromQuaternion(this.bones[name].quaternion, "XYZ");
        this.state.pose = { ...this.state.pose, [name]: [e.x / DEG, e.y / DEG, e.z / DEG].map((v) => Math.round(v * 100) / 100) };
    }

    readPosition() {
        this.state.position = this.root.position.toArray().map((v) => Math.round(v * 10000) / 10000);
    }

    setColor(color) {
        this.state.color = color;
        for (const m of this.meshes) m.material.color.set(this.color);
    }

    // the bone a point of the skin follows most (for picking): the hit face's vertices vote
    boneOfHit(hit) {
        const m = hit.object;
        if (!m.userData.skinned) return m.userData.bone;
        const dom = m.geometry.userData.dominant;
        const votes = {};
        for (const i of [hit.face.a, hit.face.b, hit.face.c]) votes[dom[i]] = (votes[dom[i]] || 0) + 1;
        const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
        return this.skeleton.bones[Number(best)].name;
    }

    // the skin's bounds follow the pose only when asked (picking, framing, the floor)
    updateBounds() {
        this.root.updateMatrixWorld(true);
        for (const m of this.skins || []) {
            m.computeBoundingBox();
            m.computeBoundingSphere();
        }
    }

    setHighlight(boneName) {
        this.highlighted = boneName;
        const chain = new Set();
        if (boneName === "hips") Object.keys(this.bones).forEach((n) => chain.add(n));
        else if (boneName) {
            // the joint and everything it moves
            const stack = [this.bones[boneName]];
            while (stack.length) {
                const o = stack.pop();
                if (this.bones[o.name] === o) chain.add(o.name);
                stack.push(...o.children);
            }
        }
        for (const m of this.meshes) {
            if (m.userData.skinned) {
                // the skin is tinted per vertex, by the bone each vertex follows most
                const dom = m.geometry.userData.dominant;
                const col = m.geometry.attributes.color;
                for (let i = 0; i < dom.length; i++) {
                    const name = this.skeleton.bones[dom[i]].name;
                    const t = name === boneName ? HIGHLIGHT : chain.has(name) ? CHAIN : PLAIN;
                    col.setXYZ(i, t[0], t[1], t[2]);
                }
                col.needsUpdate = true;
                continue;
            }
            const on = chain.has(m.userData.bone);
            m.material.emissive.set(on ? (m.userData.bone === boneName ? "#3a5a8a" : "#1c2c44") : "#000000");
        }
    }

    // lowest point of the body, in world Y
    lowestY() {
        this.updateBounds();
        const box = new THREE.Box3();
        for (const m of this.meshes) box.expandByObject(m);
        return box.min.y;
    }

    dropToFloor() {
        this.root.position.y -= this.lowestY();
        this.readPosition();
        this.root.updateMatrixWorld(true);
    }

    box() {
        this.updateBounds();
        const box = new THREE.Box3();
        for (const m of this.meshes) box.expandByObject(m);
        return box;
    }

    world(obj) {
        return obj.getWorldPosition(new THREE.Vector3());
    }

    // COCO-18 body points and the 21 points of each hand, in world space
    keypoints() {
        this.root.updateMatrixWorld(true);
        const b = this.bones;
        const w = (o) => this.world(o);
        const shoulderR = w(b.upperarm_r);
        const shoulderL = w(b.upperarm_l);
        const body = [
            w(this.markers.nose),
            shoulderR.clone().add(shoulderL).multiplyScalar(0.5),
            shoulderR, w(b.forearm_r), w(b.hand_r),
            shoulderL, w(b.forearm_l), w(b.hand_l),
            w(b.thigh_r), w(b.shin_r), w(b.foot_r),
            w(b.thigh_l), w(b.shin_l), w(b.foot_l),
            w(this.markers.eye_r), w(this.markers.eye_l), w(this.markers.ear_r), w(this.markers.ear_l),
        ];
        const hand = (side) => {
            const pts = [w(b[`hand_${side}`])];
            for (const f of FINGERS) {
                for (let s = 1; s <= 3; s++) pts.push(w(b[`${f.name}${s}_${side}`]));
                pts.push(w(this.markers[`${f.name}_tip_${side}`]));
            }
            return pts;
        };
        return { body, handR: hand("r"), handL: hand("l") };
    }

    disposeMeshes() {
        for (const m of this.meshes) {
            m.geometry.dispose();
            m.material.dispose();
        }
        this.skeleton?.dispose();
        this.skeleton = null;
    }

    dispose() {
        this.disposeMeshes();
        this.root.removeFromParent();
    }
}
