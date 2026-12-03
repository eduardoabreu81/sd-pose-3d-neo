// Dev helper for tools/harness.html: renders every pose preset from two views into one image and saves it through
// the dev server. Run in the page: (await import("./contact_sheet.js")).sheet()

import { BODY_PRESETS, POSE_PRESETS, presetPose } from "../pose3d/rig.js";

// presets: names of POSE_PRESETS, or poses: { label: pose } to show poses that are not presets yet
export async function sheet({ views = ["three", "left"], w = 200, h = 300, name = "contact.png", presets = Object.keys(POSE_PRESETS), poses = null } = {}) {
    if (poses) presets = Object.keys(poses);
    const app = window.pose3d;
    const vp = app.viewport;
    const f = vp.figures[0];
    const cols = presets.length;
    const out = document.createElement("canvas");
    out.width = cols * w;
    out.height = views.length * h + 20;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, out.width, out.height);
    const saved = JSON.stringify(f.state.pose);
    presets.forEach((p, i) => {
        f.state.pose = poses ? JSON.parse(JSON.stringify(poses[p])) : presetPose(p);
        f.applyPose();
        f.dropToFloor();
        views.forEach((v, j) => {
            vp.frame(v);
            const { canvas } = app.render("model", w, h);
            ctx.drawImage(canvas, i * w, j * h);
        });
        ctx.fillStyle = "#fff";
        ctx.font = "13px sans-serif";
        ctx.fillText(p, i * w + 4, views.length * h + 15);
    });
    f.state.pose = JSON.parse(saved);
    f.applyPose();
    f.dropToFloor();
    vp.frame("front");
    const blob = await new Promise((r) => out.toBlob(r, "image/png"));
    const r = await fetch(`/save?name=${name}`, { method: "POST", body: blob });
    return r.text();
}

// Close-ups of one preset: each shot is [bone name, view direction [x, y, z], distance in m]
export async function closeup({ preset = "Standing", shots = [["chest", [0, 0.1, 1], 0.9]], w = 360, h = 360, name = "closeup.png", body = null } = {}) {
    const app = window.pose3d;
    const vp = app.viewport;
    const f = vp.figures[0];
    const savedBody = JSON.stringify(f.state.body);
    if (body) { Object.assign(f.state.body, body); f.build(); }
    f.state.pose = presetPose(preset);
    f.applyPose();
    f.dropToFloor();
    const out = document.createElement("canvas");
    out.width = shots.length * w;
    out.height = h;
    const ctx = out.getContext("2d");
    for (const [i, [bone, dir, dist]] of shots.entries()) {
        const p = f.bones[bone].getWorldPosition(new (vp.camera.position.constructor)());
        vp.orbit.target.copy(p);
        vp.camera.position.copy(p).add(new (vp.camera.position.constructor)(...dir).normalize().multiplyScalar(dist));
        vp.orbit.update();
        const { canvas } = app.render("model", w, h);
        ctx.drawImage(canvas, i * w, 0);
    }
    if (body) { f.state.body = JSON.parse(savedBody); f.build(); }
    vp.frame("front");
    const blob = await new Promise((r) => out.toBlob(r, "image/png"));
    const r = await fetch(`/save?name=${name}`, { method: "POST", body: blob });
    return r.text();
}

// Every body preset in one pose, side by side
export async function bodies({ preset = "Standing", views = ["front", "three"], w = 220, h = 400, name = "bodies.png", list = Object.keys(BODY_PRESETS) } = {}) {
    const app = window.pose3d;
    const vp = app.viewport;
    const f = vp.figures[0];
    const saved = JSON.stringify([f.state.body, f.state.pose]);
    const out = document.createElement("canvas");
    out.width = list.length * w;
    out.height = views.length * h + 20;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, out.width, out.height);
    f.state.pose = presetPose(preset);
    for (const [i, b] of list.entries()) {
        f.state.body = { ...BODY_PRESETS[b] };
        f.build();
        f.dropToFloor();
        views.forEach((v, j) => {
            vp.frame(v);
            ctx.drawImage(app.render("model", w, h).canvas, i * w, j * h);
        });
        ctx.fillStyle = "#fff";
        ctx.font = "13px sans-serif";
        ctx.fillText(b, i * w + 4, views.length * h + 15);
    }
    [f.state.body, f.state.pose] = JSON.parse(saved);
    f.build();
    f.dropToFloor();
    vp.frame("front");
    const blob = await new Promise((r) => out.toBlob(r, "image/png"));
    return (await fetch(`/save?name=${name}`, { method: "POST", body: blob })).text();
}
