// Pose 3D for Forge Neo - the 3D view: scene, lights, camera, figures, picking and the gizmos.
// Everything that is only for the view (floor grid, gizmos) is on layer 1, so the exported images never show it.

import * as THREE from "../vendor/three/three.module.js";
import { OrbitControls } from "../vendor/three/OrbitControls.js";
import { TransformControls } from "../vendor/three/TransformControls.js";
import { Figure } from "./figure.js";
import { BONE, DEG } from "./rig.js";

const HELPER_LAYER = 1;

// Dragging a body part pulls the point grabbed; these joints turn to follow it, nearest first. Parts not listed (hips,
// clavicles) are not pulled: a drag that starts on them turns the camera.
const PULL_CHAINS = {
    foot: ["shin", "thigh"],
    shin: ["shin", "thigh"],
    thigh: ["thigh"],
    hand: ["forearm", "upperarm"],
    forearm: ["forearm", "upperarm"],
    upperarm: ["upperarm"],
    head: ["head", "neck"],
    neck: ["neck"],
    chest: ["chest", "spine2", "spine1"],
    spine2: ["spine2", "spine1"],
    spine1: ["spine1"],
};
const FINGER = /^(thumb|index|middle|ring|pinky)\d_(l|r)$/;
// joints that bend about one axis when pulled (the index of the Euler angle)
const HINGES = { forearm: 1, shin: 0 };

// the direction a bone points in, in its own frame
function boneAxis(name) {
    const tip = BONE[name]?.tip || [0, 1, 0];
    const v = new THREE.Vector3(...tip);
    return v.lengthSq() > 1e-12 ? v.normalize() : new THREE.Vector3(0, 1, 0);
}

// the joint a part of the body belongs to in the panel: fingers are posed by the hand presets, so they pick the wrist
function jointOf(bone) {
    return FINGER.test(bone) ? `hand_${bone.slice(-1)}` : bone;
}

function pullChain(bone) {
    const joint = jointOf(bone);
    const [base, side] = joint.split("_");
    const chain = PULL_CHAINS[base];
    return chain ? chain.map((b) => (side ? `${b}_${side}` : b)) : null;
}

function onLayer(obj, layer) {
    obj.traverse((o) => o.layers.set(layer));
}

export class Viewport {
    constructor(canvas, { onChange, onSelect, onDragEnd, clampJoint } = {}) {
        this.canvas = canvas;
        this.onChange = onChange || (() => {});
        this.onSelect = onSelect || (() => {});
        this.onDragEnd = onDragEnd || (() => {});
        // (joint, [x, y, z] degrees) -> the rotation allowed, or the same one when joint limits are off
        this.clampJoint = clampJoint || ((joint, rot) => rot);
        this.figures = [];
        this.selection = { figure: null, joint: null };
        this.mode = "rotate";

        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0b0b0d);

        this.camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
        this.camera.layers.enable(HELPER_LAYER);
        this.camera.position.set(0, 1.0, 4.6);
        this.scene.add(this.camera);

        // lights travel with the camera: the body is lit from the viewer's side whatever the angle, like the
        // renders the 3D pose adapter was trained on
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x303030, 1.1));
        const key = new THREE.DirectionalLight(0xffffff, 2.3);
        key.position.set(-2.2, 2.6, 3);
        this.camera.add(key);
        key.target.position.set(0, 0, -5);
        this.camera.add(key.target);
        const fill = new THREE.DirectionalLight(0xffffff, 0.55);
        fill.position.set(3, 0.5, 1.5);
        this.camera.add(fill);
        fill.target.position.set(0, 0, -5);
        this.camera.add(fill.target);

        const grid = new THREE.GridHelper(10, 20, 0x3a3a44, 0x24242a);
        onLayer(grid, HELPER_LAYER);
        this.scene.add(grid);
        this.grid = grid;

        this.orbit = new OrbitControls(this.camera, canvas);
        this.orbit.target.set(0, 0.85, 0);
        this.orbit.enableDamping = false;
        this.orbit.addEventListener("change", () => this.requestRender());

        this.gizmo = new TransformControls(this.camera, canvas);
        this.gizmo.setSpace("local");
        this.gizmo.setSize(0.8);
        const helper = this.gizmo.getHelper();
        onLayer(helper, HELPER_LAYER);
        this.scene.add(helper);
        this.gizmoHelper = helper;
        this.gizmo.addEventListener("dragging-changed", (e) => {
            this.orbit.enabled = !e.value;
            if (!e.value) this.onDragEnd();
        });
        this.gizmo.addEventListener("objectChange", () => {
            const { figure, joint } = this.selection;
            if (!figure) return;
            if (this.gizmo.mode === "translate") figure.readPosition();
            else figure.readJoint(joint);
            this.onChange({ figure, joint, live: true });
            this.requestRender();
        });
        this.gizmo.addEventListener("change", () => this.requestRender());

        this.raycaster = new THREE.Raycaster();
        this.raycaster.layers.set(0);
        this.down = null;
        this.pull = null;
        // capture: runs before OrbitControls, so a drag on the body pulls it instead of turning the camera
        canvas.addEventListener("pointerdown", (e) => {
            this.down = [e.clientX, e.clientY];
            this.startPull(e);
        }, { capture: true });
        canvas.addEventListener("pointermove", (e) => this.movePull(e));
        canvas.addEventListener("pointerup", (e) => {
            const pulled = this.endPull(e);
            if (!pulled) this.pick(e);
        });
        canvas.addEventListener("pointercancel", (e) => this.endPull(e));

        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas);
        this.pending = false;
        this.resize();
    }

    resize() {
        const el = this.canvas;
        const w = el.clientWidth || 1;
        const h = el.clientHeight || 1;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.requestRender();
    }

    requestRender() {
        if (this.pending) return;
        this.pending = true;
        requestAnimationFrame(() => {
            this.pending = false;
            this.renderer.render(this.scene, this.camera);
        });
    }

    // ---------------------------------------------------------------------------------------------------- figures

    setFigures(states) {
        this.select(null, null);
        for (const f of this.figures) f.dispose();
        this.figures = states.map((s, i) => {
            const f = new Figure(s, i);
            this.scene.add(f.root);
            return f;
        });
        this.requestRender();
    }

    addFigure(state) {
        const f = new Figure(state, this.figures.length);
        this.scene.add(f.root);
        this.figures.push(f);
        this.requestRender();
        return f;
    }

    removeFigure(figure) {
        if (this.selection.figure === figure) this.select(null, null);
        figure.dispose();
        this.figures = this.figures.filter((f) => f !== figure);
        this.figures.forEach((f, i) => {
            f.index = i;
            f.setColor(f.state.color);
        });
        this.requestRender();
    }

    // ---------------------------------------------------------------------------------------------------- selection

    pointer(e) {
        const rect = this.canvas.getBoundingClientRect();
        return new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    }

    // the body part under the pointer: { object, point, figure, bone }
    hit(e) {
        for (const f of this.figures) f.updateBounds();
        this.raycaster.setFromCamera(this.pointer(e), this.camera);
        const hit = this.raycaster.intersectObjects(this.figures.flatMap((f) => f.meshes), false)[0];
        if (!hit) return null;
        const figure = hit.object.userData.figure;
        return { object: hit.object, point: hit.point, figure, bone: figure.boneOfHit(hit) };
    }

    pick(e) {
        if (!this.down || Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 4) return;
        if (this.gizmo.dragging || this.gizmo.axis) return;
        const hit = this.hit(e);
        if (!hit) {
            this.select(null, null);
            return;
        }
        this.select(hit.figure, jointOf(hit.bone));
    }

    // ---------------------------------------------------------------------------------------------------- pulling

    startPull(e) {
        this.pull = null;
        if (e.button !== 0 || this.mode !== "rotate" || this.gizmo.axis || this.gizmo.dragging) return;
        const hit = this.hit(e);
        if (!hit) return;
        const { figure, bone } = hit;
        const chain = pullChain(bone)?.filter((name) => figure.bones[name]);
        if (!chain?.length) return;
        // the point grabbed rides on its bone (the skin itself moves with the figure only)
        const grabbed = hit.object.userData.skinned ? figure.bones[bone] : hit.object;
        this.pull = {
            figure, bone, chain, grabbed, id: e.pointerId, moved: false,
            local: grabbed.worldToLocal(hit.point.clone()),
            plane: new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), hit.point),
        };
        this.orbit.enabled = false;
    }

    movePull(e) {
        const p = this.pull;
        if (!p || e.pointerId !== p.id) return;
        if (!p.moved) {
            if (Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) <= 4) return;
            p.moved = true;
            try {
                this.canvas.setPointerCapture(e.pointerId);
            } catch {
                // a pointer the browser no longer tracks: the drag still follows it while it stays over the view
            }
            this.select(p.figure, jointOf(p.bone));
        }
        this.raycaster.setFromCamera(this.pointer(e), this.camera);
        const target = this.raycaster.ray.intersectPlane(p.plane, new THREE.Vector3());
        if (!target) return;
        this.solvePull(p, target);
        for (const name of p.chain) p.figure.readJoint(name);
        this.onChange({ figure: p.figure, joint: jointOf(p.bone), live: true, pulled: p.chain });
        this.requestRender();
    }

    endPull(e) {
        const p = this.pull;
        if (!p || (e && e.pointerId !== p.id)) return false;
        this.pull = null;
        this.orbit.enabled = true;
        if (this.canvas.hasPointerCapture(p.id)) this.canvas.releasePointerCapture(p.id);
        if (p.moved) this.onDragEnd();
        return p.moved;
    }

    // Cyclic coordinate descent: each joint of the chain in turn, nearest first, turns so that the grabbed point moves
    // toward the target, then is held inside its limits.
    solvePull(p, target) {
        const bones = p.chain.map((name) => p.figure.bones[name]);
        const eff = new THREE.Vector3();
        const pivot = new THREE.Vector3();
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const axis = new THREE.Vector3();
        const turn = new THREE.Quaternion();
        const twist = new THREE.Quaternion();
        const world = new THREE.Quaternion();
        const parent = new THREE.Quaternion();
        const euler = new THREE.Euler();
        const set = (bone, name, deg) => {
            const c = this.clampJoint(name, deg);
            bone.rotation.set(c[0] * DEG, c[1] * DEG, c[2] * DEG, "XYZ");
        };
        for (let iter = 0; iter < 16; iter++) {
            for (let i = 0; i < bones.length; i++) {
                const bone = bones[i];
                const name = p.chain[i];
                p.figure.root.updateMatrixWorld(true);
                eff.copy(p.local).applyMatrix4(p.grabbed.matrixWorld);
                if (eff.distanceToSquared(target) < 1e-8) return;
                bone.getWorldPosition(pivot);
                a.subVectors(eff, pivot);
                b.subVectors(target, pivot);
                bone.parent.getWorldQuaternion(parent);
                const deg = [bone.rotation.x / DEG, bone.rotation.y / DEG, bone.rotation.z / DEG];
                const hinge = HINGES[name.split("_")[0]];
                if (hinge !== undefined) {
                    // elbow and knee bend about one axis only: Y of the forearm (after its twist X), X of the shin
                    if (hinge === 0) axis.set(1, 0, 0);
                    else axis.set(0, Math.cos(bone.rotation.x), Math.sin(bone.rotation.x));
                    axis.applyQuaternion(parent).normalize();
                    a.addScaledVector(axis, -a.dot(axis));
                    b.addScaledVector(axis, -b.dot(axis));
                    if (a.lengthSq() < 1e-10 || b.lengthSq() < 1e-10) continue;
                    const angle = Math.atan2(axis.dot(new THREE.Vector3().crossVectors(a, b)), a.dot(b));
                    deg[hinge] += angle / DEG;
                    set(bone, name, deg);
                    continue;
                }
                if (a.lengthSq() < 1e-10 || b.lengthSq() < 1e-10) continue;
                turn.setFromUnitVectors(a.normalize(), b.normalize());
                // no turning about the bone's own length: pulling swings a limb, it does not wring it
                bone.getWorldQuaternion(world);
                axis.copy(boneAxis(name)).applyQuaternion(world).normalize();
                const d = turn.x * axis.x + turn.y * axis.y + turn.z * axis.z;
                twist.set(axis.x * d, axis.y * d, axis.z * d, turn.w).normalize();
                turn.multiply(twist.invert());
                // the new world orientation, back into the parent's frame
                bone.quaternion.copy(parent.invert().multiply(turn.multiply(world)));
                euler.setFromQuaternion(bone.quaternion, "XYZ");
                set(bone, name, [euler.x / DEG, euler.y / DEG, euler.z / DEG]);
            }
        }
    }

    select(figure, joint) {
        for (const f of this.figures) f.setHighlight(f === figure ? joint : null);
        this.selection = { figure, joint };
        this.attachGizmo();
        this.onSelect(this.selection);
        this.requestRender();
    }

    setMode(mode) {
        this.mode = mode;
        this.attachGizmo();
        this.requestRender();
    }

    attachGizmo() {
        const { figure, joint } = this.selection;
        if (!figure || !joint) {
            this.gizmo.detach();
            return;
        }
        if (this.mode === "translate") {
            this.gizmo.setMode("translate");
            this.gizmo.setSpace("world");
            this.gizmo.attach(figure.root);
        } else {
            this.gizmo.setMode("rotate");
            this.gizmo.setSpace("local");
            this.gizmo.attach(figure.bones[joint]);
        }
    }

    // ---------------------------------------------------------------------------------------------------- camera

    cameraState() {
        return {
            position: this.camera.position.toArray(),
            target: this.orbit.target.toArray(),
            fov: this.camera.fov,
        };
    }

    setCameraState(c) {
        if (!c) return;
        this.camera.position.fromArray(c.position);
        this.orbit.target.fromArray(c.target);
        this.camera.fov = c.fov || 35;
        this.camera.updateProjectionMatrix();
        this.orbit.update();
        this.requestRender();
    }

    setFov(fov) {
        // keep what is framed about the same size: move the camera along its line as the angle changes
        const target = this.orbit.target;
        const dist = this.camera.position.distanceTo(target);
        const k = Math.tan((this.camera.fov * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
        const dir = this.camera.position.clone().sub(target).normalize();
        this.camera.position.copy(target).addScaledVector(dir, dist * k);
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
        this.orbit.update();
        this.requestRender();
    }

    // look at all figures from a side, at a distance that fits them in the frame
    frame(view = null) {
        const box = new THREE.Box3();
        for (const f of this.figures) box.union(f.box());
        if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0.85, 0), new THREE.Vector3(0.6, 1.7, 0.4));
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        let dir = this.camera.position.clone().sub(this.orbit.target).normalize();
        const views = {
            front: [0, 0.08, 1], back: [0, 0.08, -1], left: [1, 0.08, 0], right: [-1, 0.08, 0], top: [0, 1, 0.0001],
            three: [0.6, 0.25, 1],
        };
        if (views[view]) dir = new THREE.Vector3(...views[view]).normalize();
        const vfov = (this.camera.fov * Math.PI) / 180;
        const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
        // fit the box's silhouette: half its extent across and up, seen from dir
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
        const up = new THREE.Vector3().crossVectors(dir, right).normalize();
        const half = (axis) => Math.abs(axis.x) * size.x / 2 + Math.abs(axis.y) * size.y / 2 + Math.abs(axis.z) * size.z / 2;
        const depth = half(dir);
        const dist = Math.max(half(up) / Math.tan(vfov / 2), half(right) / Math.tan(hfov / 2)) * 1.08 + depth;
        this.orbit.target.copy(center);
        this.camera.position.copy(center).addScaledVector(dir, dist);
        this.camera.updateProjectionMatrix();
        this.orbit.update();
        this.requestRender();
    }

    dispose() {
        this.resizeObserver.disconnect();
        this.gizmo.dispose();
        this.orbit.dispose();
        for (const f of this.figures) f.dispose();
        this.renderer.dispose();
    }
}
