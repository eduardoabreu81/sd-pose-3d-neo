// Dev helper for tools/harness.html: write a pose by where the limbs point instead of by joint angles.
//
//   (await import("./pose_author.js")).author({
//       joints: { hips: [0, 20, 0], spine2: [10, 0, 0] },          // joint angles, as in a preset
//       arm_l: { upper: [0.3, -1, 0.4], lower: [0, 0.2, 1] },     // directions, in the chest's frame
//       leg_r: { upper: [-0.4, 0, 1], lower: [0.9, 0, 0.3] },    // directions, in the hips' frame
//   })
//
// Frames: x is the figure's left, y up, z the way it faces. "upper" is the upper arm or the thigh, "lower" the forearm
// or the shin; the elbow and knee bend in the plane of the two. Returns the pose (joint angles, rounded), ready to paste
// into POSE_PRESETS, and shows it on figure 1.

import * as THREE from "../vendor/three/three.module.js";
import { BONE, DEG, clampRotation, jointLimits } from "../pose3d/rig.js";

const V = (a) => new THREE.Vector3(...a).normalize();

function frameTo(dir, ref, dir2, ref2) {
    const frame = (d, r) => {
        const x = d.clone().normalize();
        const z = r.clone().addScaledVector(x, -r.dot(x)).normalize();
        return new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z);
    };
    return new THREE.Quaternion().setFromRotationMatrix(frame(dir2, ref2).multiply(frame(dir, ref).transpose()));
}

const worldQ = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const qOf = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG, "XYZ"));

// The joint angles inside the joint's limits that point the upper bone along d1 and, with the lower joint bent by
// `angle`, the lower bone along d2 as closely as they can (when the exact answer is outside the limits).
function search(name, parentQ, tip, d1, d2, lowerRot, angle) {
    const lim = jointLimits(name);
    const q2 = qOf(lowerRot(angle));
    let best = null;
    let bestErr = Infinity;
    for (let x = lim[0][0]; x <= lim[0][1]; x += 5) {
        for (let y = lim[1][0]; y <= lim[1][1]; y += 5) {
            for (let z = lim[2][0]; z <= lim[2][1]; z += 5) {
                const q = parentQ.clone().multiply(qOf([x, y, z]));
                const a = tip.clone().applyQuaternion(q);
                const b = tip.clone().applyQuaternion(q.clone().multiply(q2));
                const err = a.angleTo(d1) + b.angleTo(d2);
                if (err < bestErr) {
                    bestErr = err;
                    best = [x, y, z];
                }
            }
        }
    }
    console.log(name, "outside its limits; closest inside:", best, "off by", Math.round(bestErr / DEG), "degrees");
    return best;
}

export function author(spec, figure = window.pose3d.viewport.figures[0]) {
    const pose = { ...(spec.joints || {}) };
    figure.state.pose = pose;
    figure.applyPose();
    const b = figure.bones;
    const euler = (q) => {
        const e = new THREE.Euler().setFromQuaternion(q, "XYZ");
        return [e.x, e.y, e.z].map((v) => Math.round(v / DEG));
    };
    for (const side of ["l", "r"]) {
        const sx = side === "l" ? 1 : -1;
        for (const [kind, upper, lower, frameBone, tip, bend] of [
            ["arm", `upperarm_${side}`, `forearm_${side}`, "chest", [sx, 0, 0], [0, 0, 1]],
            ["leg", `thigh_${side}`, `shin_${side}`, "hips", [0, -1, 0], [0, 0, -1]],
        ]) {
            const s = spec[`${kind}_${side}`];
            if (!s) continue;
            figure.root.updateMatrixWorld(true);
            const fq = worldQ(b[frameBone]);
            const d1 = V(s.upper).applyQuaternion(fq);
            const d2 = V(s.lower || s.upper).applyQuaternion(fq);
            // the way the lower bone bends off the upper one (straight: any way, so the default bend)
            let ref = d2.clone().addScaledVector(d1, -d2.dot(d1));
            if (ref.lengthSq() < 1e-6) ref = new THREE.Vector3(...bend).applyQuaternion(fq);
            const parentQ = worldQ(b[upper].parent);
            const local = parentQ.clone().invert().multiply(frameTo(V(tip), V(bend), d1, ref));
            // (no further than the elbow or knee bends)
            const most = kind === "arm" ? -jointLimits(`forearm_l`)[1][0] : jointLimits("shin_l")[0][1];
            const angle = Math.min(most, Math.round(Math.acos(Math.min(1, Math.max(-1, d1.dot(d2)))) / DEG));
            const lowerRot = (a) => (kind === "arm" ? [s.twist || 0, -sx * a, 0] : [a, 0, 0]);
            let rot = euler(local);
            if (JSON.stringify(clampRotation(upper, rot)) !== JSON.stringify(rot)) {
                rot = search(upper, parentQ, V(tip), d1, d2, (a) => lowerRot(a), angle);
            }
            pose[upper] = rot;
            pose[lower] = lowerRot(angle);
            figure.state.pose = pose;
            figure.applyPose();
        }
    }
    for (const [k, v] of Object.entries(spec.after || {})) pose[k] = v;
    figure.state.pose = pose;
    figure.applyPose();
    figure.dropToFloor();
    window.pose3d.viewport.requestRender?.();
    return pose;
}

// a quick check that BONE tips agree with the frames used here
export const tips = () => ({ upperarm_l: BONE.upperarm_l.tip, thigh_l: BONE.thigh_l.tip });
