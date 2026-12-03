// Pose 3D for Forge Neo - the control images, rendered offscreen from the view's camera at the output size.
//   model:    the shaded body on black, one color per figure (Anima 3D pose ControlNet-LLLite)
//   openpose: COCO-18 sticks, optionally with hands, drawn like the controlnet_aux annotator
//   depth:    white near, black far, fitted to the figures
//   mask:     each figure as a solid color on black (regional control and masks)

import * as THREE from "../vendor/three/three.module.js";

export const RENDER_MODES = {
    model: "3D model (Anima 3D pose)",
    openpose: "OpenPose",
    openpose_hands: "OpenPose + hands",
    depth: "Depth",
    mask: "Mask (one color per figure)",
};

let offscreen = null;

function getRenderer() {
    if (!offscreen) {
        offscreen = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
        offscreen.setPixelRatio(1);
        offscreen.outputColorSpace = THREE.SRGBColorSpace;
    }
    return offscreen;
}

export function exportCamera(viewCamera, w, h) {
    const cam = viewCamera.clone();
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    cam.layers.set(0);
    return cam;
}

function toCanvas(renderer, w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(renderer.domElement, 0, 0, w, h);
    return c;
}

// Renders the figures with their own materials (the view looks the same), on black, from `camera`.
// `scene` must hold the lights; helpers live on layer 1 and stay out.
export function renderModel(scene, camera, figures, w, h) {
    const r = getRenderer();
    r.setSize(w, h, false);
    const highlights = figures.map((f) => f.highlighted);
    figures.forEach((f) => f.setHighlight(null));
    const bg = scene.background;
    scene.background = new THREE.Color(0x000000);
    r.render(scene, camera);
    scene.background = bg;
    figures.forEach((f, i) => f.setHighlight(highlights[i]));
    return toCanvas(r, w, h);
}

const depthMaterial = new THREE.ShaderMaterial({
    uniforms: { near: { value: 1 }, far: { value: 10 } },
    vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        varying float vDepth;
        void main() {
            #include <skinbase_vertex>
            #include <begin_vertex>
            #include <skinning_vertex>
            vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: `
        uniform float near;
        uniform float far;
        varying float vDepth;
        void main() {
            float d = clamp((far - vDepth) / max(far - near, 1e-4), 0.0, 1.0);
            gl_FragColor = vec4(vec3(d), 1.0);
        }`,
});

export function renderDepth(scene, camera, figures, w, h) {
    const r = getRenderer();
    r.setSize(w, h, false);
    // fit near and far to the figures, with a little room so the nearest point is not pure white
    camera.updateMatrixWorld(true);
    const inv = camera.matrixWorldInverse;
    let near = Infinity;
    let far = -Infinity;
    const v = new THREE.Vector3();
    for (const f of figures) {
        f.root.updateMatrixWorld(true);
        for (const m of f.meshes) {
            const pos = m.geometry.attributes.position;
            const step = Math.max(1, Math.floor(pos.count / 200));
            for (let i = 0; i < pos.count; i += step) {
                // (the skin's vertices where the pose puts them)
                m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
                near = Math.min(near, -v.z);
                far = Math.max(far, -v.z);
            }
        }
    }
    const pad = (far - near) * 0.08;
    depthMaterial.uniforms.near.value = near - pad;
    depthMaterial.uniforms.far.value = far + pad;
    const bg = scene.background;
    scene.background = new THREE.Color(0x000000);
    scene.overrideMaterial = depthMaterial;
    r.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    return toCanvas(r, w, h);
}

export const MASK_COLORS = ["#ff3030", "#30a0ff", "#30d050", "#ffd020"];

export function renderMask(scene, camera, figures, w, h) {
    const r = getRenderer();
    r.setSize(w, h, false);
    const saved = [];
    figures.forEach((f, i) => {
        for (const m of f.meshes) {
            saved.push([m, m.material]);
            m.material = new THREE.MeshBasicMaterial({ color: MASK_COLORS[i % MASK_COLORS.length] });
        }
    });
    const bg = scene.background;
    scene.background = new THREE.Color(0x000000);
    r.render(scene, camera);
    scene.background = bg;
    for (const [m, mat] of saved) {
        m.material.dispose();
        m.material = mat;
    }
    return toCanvas(r, w, h);
}

// ------------------------------------------------------------------------------------------------------------ OpenPose

// The controlnet_aux body drawing: COCO-18, limbs as ellipses at 60% of their color, points on top.
export const LIMB_SEQ = [[2, 3], [2, 6], [3, 4], [4, 5], [6, 7], [7, 8], [2, 9], [9, 10], [10, 11], [2, 12], [12, 13], [13, 14], [2, 1], [1, 15], [15, 17], [1, 16], [16, 18]];
export const POSE_COLORS = [[255, 0, 0], [255, 85, 0], [255, 170, 0], [255, 255, 0], [170, 255, 0], [85, 255, 0], [0, 255, 0], [0, 255, 85], [0, 255, 170], [0, 255, 255], [0, 170, 255], [0, 85, 255], [0, 0, 255], [85, 0, 255], [170, 0, 255], [255, 0, 255], [255, 0, 170], [255, 0, 85]];
export const HAND_EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [0, 9], [9, 10], [10, 11], [11, 12], [0, 13], [13, 14], [14, 15], [15, 16], [0, 17], [17, 18], [18, 19], [19, 20]];

// world points -> pixel points (null when behind the camera or outside the frame)
export function project(points, camera, w, h) {
    camera.updateMatrixWorld(true);
    return points.map((p) => {
        const v = p.clone().project(camera);
        if (v.z < -1 || v.z > 1) return null;
        const x = (v.x * 0.5 + 0.5) * w;
        const y = (1 - (v.y * 0.5 + 0.5)) * h;
        if (x < 0 || y < 0 || x > w || y > h) return null;
        return [x, y];
    });
}

function hsvToRgb(h, s, v) {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
    return [r * 255, g * 255, b * 255].map(Math.round);
}

export function drawOpenPose(people, w, h, { hands = false } = {}) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    // the annotator draws at 512 and the result is scaled to the output: widths follow the short side
    const k = Math.min(w, h) / 512;
    const stick = 4 * k;
    const dot = 4 * k;
    for (const person of people) {
        const kp = person.body;
        LIMB_SEQ.forEach(([a, b], i) => {
            const p1 = kp[a - 1];
            const p2 = kp[b - 1];
            if (!p1 || !p2) return;
            const [r, g, bl] = POSE_COLORS[i].map((v) => Math.floor(v * 0.6));
            const mx = (p1[0] + p2[0]) / 2;
            const my = (p1[1] + p2[1]) / 2;
            const len = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
            const ang = Math.atan2(p1[1] - p2[1], p1[0] - p2[0]);
            ctx.fillStyle = `rgb(${r},${g},${bl})`;
            ctx.beginPath();
            ctx.ellipse(mx, my, Math.max(len / 2, 0.5), stick, ang, 0, Math.PI * 2);
            ctx.fill();
        });
        kp.forEach((p, i) => {
            if (!p) return;
            ctx.fillStyle = `rgb(${POSE_COLORS[i].join(",")})`;
            ctx.beginPath();
            ctx.arc(p[0], p[1], dot, 0, Math.PI * 2);
            ctx.fill();
        });
        if (!hands) continue;
        for (const hand of [person.handR, person.handL]) {
            if (!hand) continue;
            ctx.lineWidth = 2 * k;
            HAND_EDGES.forEach(([a, b], i) => {
                const p1 = hand[a];
                const p2 = hand[b];
                if (!p1 || !p2) return;
                ctx.strokeStyle = `rgb(${hsvToRgb(i / HAND_EDGES.length, 1, 1).join(",")})`;
                ctx.beginPath();
                ctx.moveTo(p1[0], p1[1]);
                ctx.lineTo(p2[0], p2[1]);
                ctx.stroke();
            });
            ctx.fillStyle = "rgb(0,0,255)";
            for (const p of hand) {
                if (!p) continue;
                ctx.beginPath();
                ctx.arc(p[0], p[1], dot, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    return c;
}

export function renderOpenPose(camera, figures, w, h, opts) {
    const people = figures.map((f) => {
        const kp = f.keypoints();
        return {
            body: project(kp.body, camera, w, h),
            handR: project(kp.handR, camera, w, h),
            handL: project(kp.handL, camera, w, h),
        };
    });
    return { canvas: drawOpenPose(people, w, h, opts), people };
}

// The OpenPose JSON: one entry per figure, flat [x, y, confidence] arrays, as the annotators write it.
export function openPoseJSON(people, w, h) {
    const flat = (pts) => pts.flatMap((p) => (p ? [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, 1] : [0, 0, 0]));
    return {
        people: people.map((p) => ({
            pose_keypoints_2d: flat(p.body),
            hand_right_keypoints_2d: flat(p.handR),
            hand_left_keypoints_2d: flat(p.handL),
        })),
        canvas_width: w,
        canvas_height: h,
    };
}

export function render(mode, scene, viewCamera, figures, w, h) {
    const cam = exportCamera(viewCamera, w, h);
    if (mode === "depth") return { canvas: renderDepth(scene, cam, figures, w, h) };
    if (mode === "mask") return { canvas: renderMask(scene, cam, figures, w, h) };
    if (mode === "openpose" || mode === "openpose_hands") {
        const { canvas, people } = renderOpenPose(cam, figures, w, h, { hands: mode === "openpose_hands" });
        return { canvas, json: openPoseJSON(people, w, h) };
    }
    return { canvas: renderModel(scene, cam, figures, w, h) };
}
