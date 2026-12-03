// Pose 3D for Forge Neo - the panel: the 3D view and its controls (figures, body, pose, joint, camera, output).
// mountPose3D(container, host) builds it inside `container`; `host` connects it to the page:
//   getSize()                      -> {w, h} of the picture to generate (the frame and the export follow it)
//   controlNetUnits()              -> the ControlNet unit numbers on the page
//   sendToControlNet(blob, unit)   -> puts the image in that unit (async, returns a message or throws)
//   getPrompt() / setPrompt(text)  -> the prompt, for the pose and camera tags (optional)

import * as THREE from "../vendor/three/three.module.js";
import { Viewport } from "./viewport.js";
import { RENDER_MODES, render } from "./render.js";
import {
    BODY_PRESETS, BODY_RANGES, HAND_PRESETS, JOINT_GROUPS, POSE_INFO, cameraTags, clampRotation, cleanPose, flipPose,
    figureNoun, jointLabel, mirrorPose, newFigure, normalizeBody, presetPose, promptWithScene, sceneFromJSON, sceneText,
    sceneToJSON,
} from "./rig.js";
import { FIGURE_COLORS } from "./figure.js";

const MAX_FIGURES = 4;
const BODY_LABELS = {
    height: "Height (cm)", gender: "Woman / man", age: "Child / adult", weight: "Weight", head: "Head size",
};

function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") e.className = v;
        else if (k === "text") e.textContent = v;
        else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
        else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(children)) if (c) e.append(c);
    return e;
}

function button(label, onclick, title, cls = "") {
    return el("button", { type: "button", class: `pose3d-btn ${cls}`, title, onclick }, label);
}

function fillSelect(s, options) {
    s.innerHTML = "";
    for (const o of options) {
        if (o.group) {
            const g = el("optgroup", { label: o.group });
            for (const c of o.options) g.append(el("option", { value: c.value }, c.label));
            s.append(g);
        } else s.append(el("option", { value: o.value ?? o }, o.label ?? o));
    }
}

function select(options, value, onchange, cls = "") {
    const s = el("select", { class: `pose3d-select ${cls}`, onchange: (e) => onchange(e.target.value) });
    fillSelect(s, options);
    if (value !== undefined) s.value = value;
    return s;
}

// the user's own poses, kept in the browser
const MY_POSES = "pose3d.myPoses";
function loadMyPoses() {
    try {
        const p = JSON.parse(localStorage.getItem(MY_POSES) || "{}");
        return p && typeof p === "object" ? p : {};
    } catch {
        return {};
    }
}
const storeMyPoses = (p) => localStorage.setItem(MY_POSES, JSON.stringify(p));

// A labelled slider with a number box; onInput while dragging, onCommit when let go.
function slider(label, [min, max, step], value, onInput, onCommit) {
    const range = el("input", { type: "range", min, max, step, value });
    const num = el("input", { type: "text", inputmode: "decimal", class: "pose3d-num", value: String(value) });
    const set = (v, commit) => {
        const n = Math.min(max, Math.max(min, Number(v)));
        if (!Number.isFinite(n)) return;
        range.value = n;
        num.value = String(Math.round(n * 100) / 100);
        onInput(n);
        if (commit) onCommit?.(n);
    };
    range.addEventListener("input", () => set(range.value, false));
    range.addEventListener("change", () => set(range.value, true));
    num.addEventListener("change", () => set(num.value, true));
    num.addEventListener("keydown", (e) => {
        if (e.key === "Enter") set(num.value, true);
        e.stopPropagation();
    });
    const row = el("label", { class: "pose3d-row" }, [el("span", { class: "pose3d-row-label" }, label), range, num]);
    row.update = (v) => {
        range.value = v;
        num.value = String(Math.round(v * 100) / 100);
    };
    return row;
}

function downloadBlob(blob, name) {
    const a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
    }, 1000);
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");

export function mountPose3D(container, host) {
    container.innerHTML = "";
    const scene = { figures: [newFigure()], camera: null };
    const ui = {
        current: 0,
        joint: null,
        mode: "rotate",
        output: "model",
        unit: 0,
        limits: true,
        lastPose: "",
        added: { head: "", tail: "" }, // what Send put in the prompt last time
        undo: [],
        redo: [],
    };

    // ------------------------------------------------------------------------------------------------- layout

    const canvas = el("canvas", { class: "pose3d-canvas" });
    const view = el("div", { class: "pose3d-view", tabindex: "0" }, [canvas]);
    const sizeTag = el("div", { class: "pose3d-size-tag" });
    view.append(sizeTag);
    const status = el("div", { class: "pose3d-status" });

    const toolbar = el("div", { class: "pose3d-toolbar" });
    const stage = el("div", { class: "pose3d-stage" }, [toolbar, view, el("div", { class: "pose3d-hint" },
        "Drag a hand, foot, head or limb to pull it; click a part for its rings and sliders. Drag the background to orbit, right drag pans, the wheel zooms. R rotate · G move · F frame · Ctrl+Z undo")]);
    const side = el("div", { class: "pose3d-side" });
    const root = el("div", { class: "pose3d-panel" }, [el("div", { class: "pose3d-main" }, [stage, side]), status]);
    container.append(root);

    const vp = new Viewport(canvas, {
        onChange: ({ joint }) => {
            const f = currentFigure();
            if (f && ui.limits && joint && vp.gizmo.mode === "rotate" && joint !== "hips") {
                const r = f.state.pose[joint];
                const c = clampRotation(joint, r);
                if (c.some((v, i) => v !== r[i])) {
                    f.state.pose[joint] = c;
                    f.applyPose();
                }
            }
            refreshJoint();
            refreshPosition();
            schedulePreview();
        },
        onSelect: ({ figure, joint }) => {
            if (figure) ui.current = vp.figures.indexOf(figure);
            ui.joint = joint;
            refreshFigureTabs();
            refreshBody();
            refreshJoint();
            refreshPosition();
            refreshPoseFields();
        },
        onDragEnd: () => commit(),
        clampJoint: (joint, rot) => (ui.limits && joint !== "hips" ? clampRotation(joint, rot) : rot),
    });

    const currentFigure = () => vp.figures[ui.current] || null;

    // ------------------------------------------------------------------------------------------------- history

    const snapshot = () => JSON.stringify(sceneToJSON({ figures: scene.figures, camera: null }).figures);
    let last = null;
    function commit() {
        const s = snapshot();
        if (s === last) return;
        if (last !== null) {
            ui.undo.push(last);
            if (ui.undo.length > 60) ui.undo.shift();
            ui.redo = [];
        }
        last = s;
        schedulePreview();
    }
    function restore(s) {
        const keepJoint = ui.joint;
        const figs = JSON.parse(s).map((f) => newFigure(f));
        scene.figures = figs;
        vp.setFigures(figs);
        ui.current = Math.min(ui.current, figs.length - 1);
        last = s;
        refreshAll();
        if (keepJoint) vp.select(vp.figures[ui.current], keepJoint);
        schedulePreview();
    }
    function undo() {
        if (!ui.undo.length) return;
        ui.redo.push(last);
        restore(ui.undo.pop());
    }
    function redo() {
        if (!ui.redo.length) return;
        ui.undo.push(last);
        restore(ui.redo.pop());
    }

    // ------------------------------------------------------------------------------------------------- toolbar

    const modeRotate = button("⟲ Rotate", () => setMode("rotate"), "Rotate the selected joint (R)", "pose3d-toggle");
    const modeMove = button("✥ Move", () => setMode("translate"), "Move the whole figure (G)", "pose3d-toggle");
    function setMode(m) {
        ui.mode = m;
        vp.setMode(m);
        modeRotate.classList.toggle("active", m === "rotate");
        modeMove.classList.toggle("active", m === "translate");
        if (m === "translate" && !ui.joint && currentFigure()) vp.select(currentFigure(), "hips");
    }
    const fov = el("input", { type: "range", min: 15, max: 70, step: 1, value: 35, title: "Lens: narrow (telephoto) to wide" });
    fov.addEventListener("input", () => {
        vp.setFov(Number(fov.value));
        schedulePreview();
    });
    toolbar.append(
        el("div", { class: "pose3d-group" }, [modeRotate, modeMove]),
        el("div", { class: "pose3d-group" }, [
            button("Front", () => frame("front"), "Look from the front"),
            button("Side", () => frame("left"), "Look from the figure's left"),
            button("Back", () => frame("back"), "Look from behind"),
            button("Top", () => frame("top"), "Look from above"),
            button("¾", () => frame("three"), "Three-quarter view"),
            button("⛶ Fit", () => frame(null), "Fit the figures in the frame (F)"),
        ]),
        el("label", { class: "pose3d-group pose3d-fov" }, ["Lens", fov]),
        el("div", { class: "pose3d-group" }, [
            button("↶", undo, "Undo (Ctrl+Z)"),
            button("↷", redo, "Redo (Ctrl+Y)"),
        ]),
    );
    function frame(v) {
        vp.frame(v);
        schedulePreview();
    }

    // ------------------------------------------------------------------------------------------------- figures + body

    const figTabs = el("div", { class: "pose3d-figtabs" });
    const colorInput = el("input", { type: "color", class: "pose3d-color", title: "This figure's color in the 3D model image" });
    colorInput.addEventListener("input", () => {
        currentFigure()?.setColor(colorInput.value);
        vp.requestRender();
        schedulePreview();
    });
    colorInput.addEventListener("change", commit);
    const bodyPreset = select([{ value: "", label: "Body preset…" }, ...Object.keys(BODY_PRESETS)], "", (v) => {
        const f = currentFigure();
        if (!f || !v) return;
        f.state.body = normalizeBody(BODY_PRESETS[v]);
        rebuildFigure(f);
        refreshBody();
        bodyPreset.value = "";
        commit();
    });
    const bodyRows = {};
    const bodyBox = el("div", { class: "pose3d-rows" });
    for (const [k, range] of Object.entries(BODY_RANGES)) {
        bodyRows[k] = slider(BODY_LABELS[k], range, 1, (v) => {
            const f = currentFigure();
            if (!f) return;
            f.state.body = { ...f.state.body, [k]: v };
            rebuildFigure(f, true);
            refreshWho();
        }, () => {
            const f = currentFigure();
            if (f) f.dropToFloor();
            vp.requestRender();
            commit();
        });
        bodyBox.append(bodyRows[k]);
    }
    let rebuildTimer = null;
    function rebuildFigure(f, live = false) {
        const doIt = () => {
            const joint = ui.joint;
            f.build();
            if (!live) f.dropToFloor();
            if (vp.selection.figure === f) vp.select(f, joint);
            vp.requestRender();
            schedulePreview();
        };
        if (!live) return doIt();
        clearTimeout(rebuildTimer);
        rebuildTimer = setTimeout(doIt, 30);
    }
    // what the prompt calls this figure when there are several
    const whoInput = el("input", {
        type: "text", class: "pose3d-text",
        title: "What the prompt calls this figure when there are 2 or more (a nurse, an old man...). Empty: from the body.",
    });
    whoInput.addEventListener("input", () => {
        const f = currentFigure();
        if (f) f.state.who = whoInput.value;
        refreshTagLine();
    });
    whoInput.addEventListener("change", commit);
    whoInput.addEventListener("keydown", (e) => e.stopPropagation());
    function refreshWho() {
        const f = currentFigure();
        if (!f) return;
        whoInput.value = f.state.who || "";
        whoInput.placeholder = figureNoun(f.state.body);
        refreshTagLine();
    }
    side.append(section("Figure", [
        el("div", { class: "pose3d-line" }, [figTabs, colorInput]),
        el("div", { class: "pose3d-line" }, [bodyPreset]),
        bodyBox,
        el("div", { class: "pose3d-line" }, [el("span", { class: "pose3d-row-label" }, "Called"), whoInput]),
    ], true));

    function refreshFigureTabs() {
        figTabs.innerHTML = "";
        vp.figures.forEach((f, i) => {
            const b = button(String(i + 1), () => {
                ui.current = i;
                vp.select(f, ui.joint && ui.joint !== "hips" ? ui.joint : null);
            }, `Figure ${i + 1}`, "pose3d-figtab");
            b.style.setProperty("--fig", f.color);
            b.classList.toggle("active", i === ui.current);
            figTabs.append(b);
        });
        if (vp.figures.length < MAX_FIGURES) figTabs.append(button("+", addFigure, "Add a figure (up to 4)", "pose3d-figtab"));
        if (vp.figures.length > 1) figTabs.append(button("✕", removeFigure, "Delete this figure", "pose3d-figtab pose3d-danger"));
    }
    function refreshBody() {
        const f = currentFigure();
        if (!f) return;
        for (const [k, row] of Object.entries(bodyRows)) row.update(f.state.body[k]);
        colorInput.value = f.color;
        refreshWho();
    }
    function addFigure() {
        if (vp.figures.length >= MAX_FIGURES) return;
        const src = currentFigure();
        const n = vp.figures.length;
        const st = newFigure({ body: src?.state.body, pose: presetPose("Standing"), tags: POSE_INFO.Standing.tags });
        // beside the others, on the floor
        const xs = vp.figures.map((f) => f.state.position[0]);
        st.position = [Math.max(...xs, 0) + 0.7, 0, 0];
        scene.figures.push(st);
        const f = vp.addFigure(st);
        f.index = n;
        f.setColor(null);
        f.dropToFloor();
        ui.current = n;
        vp.select(f, null);
        vp.frame(null);
        commit();
    }
    function removeFigure() {
        const f = currentFigure();
        if (!f || vp.figures.length <= 1) return;
        scene.figures.splice(ui.current, 1);
        vp.removeFigure(f);
        ui.current = Math.max(0, ui.current - 1);
        refreshAll();
        commit();
    }

    // ------------------------------------------------------------------------------------------------- pose

    let myPoses = loadMyPoses();
    function poseOptions() {
        const groups = {};
        for (const [name, info] of Object.entries(POSE_INFO)) (groups[info.group] ||= []).push({ value: `preset:${name}`, label: name });
        const out = [{ value: "", label: "Pose preset…" }, ...Object.entries(groups).map(([group, options]) => ({ group, options }))];
        const mine = Object.keys(myPoses).sort((a, b) => a.localeCompare(b));
        if (mine.length) out.push({ group: "My poses", options: mine.map((n) => ({ value: `mine:${n}`, label: n })) });
        return out;
    }
    // a preset sets the pose, the hands it wants and its tags
    const posePreset = select(poseOptions(), "", (v) => {
        const f = currentFigure();
        posePreset.value = "";
        if (!f || !v) return;
        const i = v.indexOf(":");
        const name = v.slice(i + 1);
        const p = v.startsWith("mine:") ? myPoses[name] : POSE_INFO[name] && { ...POSE_INFO[name], pose: presetPose(name) };
        if (!p) return;
        f.state.pose = cleanPose(p.pose);
        f.state.hands = { l: "Relaxed", r: "Relaxed", ...(p.hands || {}) };
        f.state.tags = p.tags || "";
        ui.lastPose = v;
        f.applyPose();
        f.dropToFloor();
        vp.requestRender();
        refreshAll();
        commit();
    });
    const savePose = button("★ Save", () => {
        const f = currentFigure();
        if (!f) return;
        const last = ui.lastPose.startsWith("mine:") ? ui.lastPose.slice(5) : "";
        const name = (window.prompt("Save this pose in My poses, as:", last || `My pose ${Object.keys(myPoses).length + 1}`) || "").trim();
        if (!name) return;
        if (myPoses[name] && name !== last && !window.confirm(`Replace "${name}" in My poses?`)) return;
        myPoses = { ...loadMyPoses(), [name]: { pose: cleanPose(f.state.pose), hands: { ...f.state.hands }, tags: f.state.tags || "" } };
        storeMyPoses(myPoses);
        ui.lastPose = `mine:${name}`;
        fillSelect(posePreset, poseOptions());
        refreshMine();
        say(`Saved "${name}" in My poses (kept in this browser).`);
    }, "Keep this pose in the list, under My poses");
    const deletePose = button("✕", () => {
        if (!ui.lastPose.startsWith("mine:")) return;
        const name = ui.lastPose.slice(5);
        if (!window.confirm(`Delete "${name}" from My poses?`)) return;
        myPoses = loadMyPoses();
        delete myPoses[name];
        storeMyPoses(myPoses);
        ui.lastPose = "";
        fillSelect(posePreset, poseOptions());
        refreshMine();
        say(`Deleted "${name}" from My poses.`);
    }, "", "pose3d-danger");
    function refreshMine() {
        const mine = ui.lastPose.startsWith("mine:") ? ui.lastPose.slice(5) : "";
        deletePose.disabled = !mine;
        deletePose.title = mine ? `Delete "${mine}" from My poses` : "Load one of My poses, then this deletes it";
    }
    const tagsInput = el("input", {
        type: "text", class: "pose3d-text", placeholder: "standing, crossed arms…",
        title: "Prompt tags that say what this figure's pose is (the presets fill them in)",
    });
    tagsInput.addEventListener("input", () => {
        const f = currentFigure();
        if (f) f.state.tags = tagsInput.value;
        refreshTagLine();
    });
    tagsInput.addEventListener("change", commit);
    tagsInput.addEventListener("keydown", (e) => e.stopPropagation());
    const handOptions = Object.keys(HAND_PRESETS);
    const handL = select(handOptions, "Relaxed", (v) => setHand("l", v));
    const handR = select(handOptions, "Relaxed", (v) => setHand("r", v));
    function setHand(side, v) {
        const f = currentFigure();
        if (!f) return;
        f.state.hands = { ...f.state.hands, [side]: v };
        f.applyPose();
        vp.requestRender();
        commit();
    }
    const limits = el("input", { type: "checkbox", checked: true });
    limits.addEventListener("change", () => (ui.limits = limits.checked));
    side.append(section("Pose", [
        el("div", { class: "pose3d-line" }, [posePreset, savePose, deletePose]),
        el("div", { class: "pose3d-line" }, [el("span", { class: "pose3d-row-label" }, "Tags"), tagsInput]),
        el("div", { class: "pose3d-line" }, [el("span", { class: "pose3d-row-label" }, "Left hand"), handL]),
        el("div", { class: "pose3d-line" }, [el("span", { class: "pose3d-row-label" }, "Right hand"), handR]),
        el("div", { class: "pose3d-line pose3d-wrap" }, [
            button("L → R", () => mirror("l"), "Copy the left side onto the right"),
            button("R → L", () => mirror("r"), "Copy the right side onto the left"),
            button("⇋ Flip", flip, "Swap left and right"),
            button("⤓ Floor", () => {
                currentFigure()?.dropToFloor();
                vp.requestRender();
                refreshPosition();
                commit();
            }, "Put the figure's lowest point on the floor"),
            button("Reset", () => {
                const f = currentFigure();
                if (!f) return;
                f.state.pose = presetPose("Standing");
                f.state.hands = { l: "Relaxed", r: "Relaxed" };
                f.state.tags = POSE_INFO.Standing.tags;
                f.applyPose();
                f.dropToFloor();
                refreshAll();
                vp.requestRender();
                commit();
            }, "Back to standing"),
        ]),
        el("label", { class: "pose3d-line pose3d-check" }, [limits, "Joint limits"]),
    ]));
    function mirror(from) {
        const f = currentFigure();
        if (!f) return;
        f.state.pose = mirrorPose(f.state.pose, from);
        const to = from === "l" ? "r" : "l";
        f.state.hands = { ...f.state.hands, [to]: f.state.hands[from] };
        f.applyPose();
        vp.requestRender();
        refreshAll();
        commit();
    }
    function flip() {
        const f = currentFigure();
        if (!f) return;
        f.state.pose = flipPose(f.state.pose);
        f.state.hands = { l: f.state.hands.r, r: f.state.hands.l };
        f.applyPose();
        vp.requestRender();
        refreshAll();
        commit();
    }

    // ------------------------------------------------------------------------------------------------- joint

    const jointSelect = select(
        [{ value: "", label: "Pick a joint, or click the body" }, ...JOINT_GROUPS.map((g) => ({
            group: g.label, options: g.joints.map((j) => ({ value: j, label: jointLabel(j) })),
        }))],
        "",
        (v) => {
            const f = currentFigure();
            if (f) vp.select(f, v || null);
        },
    );
    const axisRows = ["X", "Y", "Z"].map((axis, i) => slider(axis, [-180, 180, 1], 0, (v) => {
        const f = currentFigure();
        if (!f || !ui.joint) return;
        const r = [...(f.state.pose[ui.joint] || [0, 0, 0])];
        r[i] = v;
        f.state.pose = { ...f.state.pose, [ui.joint]: ui.limits && ui.joint !== "hips" ? clampRotation(ui.joint, r) : r };
        f.applyPose();
        vp.requestRender();
        schedulePreview();
    }, () => {
        refreshJoint();
        commit();
    }));
    const zeroJoint = button("0", () => {
        const f = currentFigure();
        if (!f || !ui.joint) return;
        f.state.pose = { ...f.state.pose, [ui.joint]: [0, 0, 0] };
        f.applyPose();
        vp.requestRender();
        refreshJoint();
        commit();
    }, "Put this joint back at rest");
    const posRows = ["X", "Y", "Z"].map((axis, i) => slider(`Move ${axis}`, [-5, 5, 0.01], 0, (v) => {
        const f = currentFigure();
        if (!f) return;
        const p = [...f.state.position];
        p[i] = v;
        f.state.position = p;
        f.applyPose();
        vp.requestRender();
        schedulePreview();
    }, commit));
    const jointBox = el("div", { class: "pose3d-rows" }, axisRows);
    const posBox = el("div", { class: "pose3d-rows" }, posRows);
    side.append(section("Joint", [el("div", { class: "pose3d-line" }, [jointSelect, zeroJoint]), jointBox, posBox]));

    function refreshJoint() {
        const f = currentFigure();
        jointSelect.value = ui.joint || "";
        const r = (f && ui.joint && f.state.pose[ui.joint]) || [0, 0, 0];
        axisRows.forEach((row, i) => row.update(r[i]));
        jointBox.classList.toggle("pose3d-disabled", !ui.joint);
    }
    function refreshPosition() {
        const f = currentFigure();
        const p = f ? f.state.position : [0, 0, 0];
        posRows.forEach((row, i) => row.update(p[i]));
    }

    // ------------------------------------------------------------------------------------------------- output

    const preview = el("img", { class: "pose3d-preview", alt: "" });
    const outputSelect = select(Object.entries(RENDER_MODES).map(([value, label]) => ({ value, label })), ui.output, (v) => {
        ui.output = v;
        schedulePreview(true);
    });
    const unitSelect = select([0], 0, (v) => (ui.unit = Number(v)), "pose3d-unit");
    function refreshUnits() {
        const units = host.controlNetUnits?.() || [];
        const keep = ui.unit;
        unitSelect.innerHTML = "";
        for (const u of units) unitSelect.append(el("option", { value: u }, `Unit ${u + 1}`));
        if (units.includes(keep)) unitSelect.value = String(keep);
        else if (units.length) ui.unit = units[0];
        unitSelect.disabled = !units.length;
    }
    const sendButton = button("Send to ControlNet", sendToControlNet, "Put the image in the ControlNet unit and turn the unit on", "pose3d-primary");
    const addTags = el("input", { type: "checkbox", checked: localStorage.getItem("pose3d.addTags") !== "0" });
    const tagLine = el("div", {
        class: "pose3d-tagline",
        title: "What Send adds to the prompt. With 2 or more figures: how many at the start, and a sentence per figure, left to right.",
    });
    addTags.addEventListener("change", () => {
        localStorage.setItem("pose3d.addTags", addTags.checked ? "1" : "0");
        refreshTagLine();
    });
    const fileInput = el("input", { type: "file", accept: ".json,application/json", class: "pose3d-hidden" });
    fileInput.addEventListener("change", loadScene);
    side.append(section("Output", [
        el("div", { class: "pose3d-line" }, [outputSelect]),
        preview,
        el("div", { class: "pose3d-line" }, [unitSelect, sendButton]),
        el("label", {
            class: "pose3d-line pose3d-check",
            title: "On Send, add this to the prompt, and take out what Send added last time (if the prompt still has it as it was)",
        }, [addTags, "Add to the prompt on Send"]),
        tagLine,
        el("div", { class: "pose3d-line pose3d-wrap" }, [
            button("⤓ PNG", downloadPNG, "Download the image at the output size"),
            button("⤓ OpenPose JSON", downloadOpenPose, "Download the OpenPose keypoints"),
            button("Save scene", saveScene, "Save the figures, their poses and the camera"),
            button("Load scene", () => fileInput.click(), "Load a scene or pose file"),
            fileInput,
        ]),
    ], true));

    function outputSize() {
        const s = host.getSize?.() || { w: 1024, h: 1024 };
        const w = Math.max(64, Math.round(s.w / 8) * 8);
        const h = Math.max(64, Math.round(s.h / 8) * 8);
        return { w, h };
    }

    function renderOutput(mode, w, h) {
        return render(mode, vp.scene, vp.camera, vp.figures, w, h);
    }

    let previewTimer = null;
    function schedulePreview(now = false) {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(updatePreview, now ? 0 : 250);
    }
    function updatePreview() {
        if (!root.isConnected || !root.offsetParent) return;
        const { w, h } = outputSize();
        const k = Math.min(1, 320 / Math.max(w, h));
        const { canvas: c } = renderOutput(ui.output, Math.round(w * k), Math.round(h * k));
        preview.src = c.toDataURL("image/png");
        refreshTagLine();
    }

    function canvasBlob(c) {
        return new Promise((res) => c.toBlob(res, "image/png"));
    }

    // where the camera stands, seen from a figure (its chest, the way its hips face)
    function viewTags(f) {
        f.root.updateMatrixWorld(true);
        const at = f.bones.chest.getWorldPosition(new THREE.Vector3());
        const toCamera = vp.camera.position.clone().sub(at).normalize();
        const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(f.bones.hips.getWorldQuaternion(new THREE.Quaternion()));
        return cameraTags(toCamera.toArray(), facing.toArray());
    }
    // the figures as the prompt tells them: who, their tags, and where they stand across the picture; the camera's tags
    // that hold for all of them
    function promptScene() {
        const figs = vp.figures.map((f) => {
            const at = f.bones.chest.getWorldPosition(new THREE.Vector3()).project(vp.camera);
            return { body: f.state.body, who: f.state.who, tags: f.state.tags, x: at.x };
        });
        const views = vp.figures.map((f) => viewTags(f));
        const view = views.length ? views[0].filter((t) => views.every((v) => v.includes(t))) : [];
        return sceneText(figs, view);
    }
    function refreshTagLine() {
        const prompt = host.getPrompt?.();
        const { added } = promptWithScene(typeof prompt === "string" ? prompt : "", promptScene(), ui.added);
        const head = added.head.replace(/[\s,.]+$/, "");
        const tail = added.tail.replace(/^[\s,.]+/, "");
        tagLine.innerHTML = "";
        if (head) tagLine.append(el("div", {}, [el("b", {}, "Start: "), head]));
        if (tail) tagLine.append(el("div", {}, [el("b", {}, "End: "), tail]));
        if (!head && !tail) tagLine.append(el("div", {}, "Nothing to add: the prompt has it all."));
        tagLine.classList.toggle("pose3d-off", !addTags.checked);
    }

    async function sendToControlNet() {
        const { w, h } = outputSize();
        const { canvas: c } = renderOutput(ui.output, w, h);
        const blob = await canvasBlob(c);
        try {
            let msg = (await host.sendToControlNet(blob, ui.unit, ui.output)) || `Sent to ControlNet unit ${ui.unit + 1}.`;
            const prompt = addTags.checked ? host.getPrompt?.() : null;
            if (typeof prompt === "string") {
                const r = promptWithScene(prompt, promptScene(), ui.added);
                if (r.prompt !== prompt) host.setPrompt(r.prompt);
                // what this panel has put in the prompt, to take out next time
                ui.added = r.added;
                if (r.prompt !== prompt) msg += " The prompt has the pose text.";
                refreshTagLine();
            }
            say(msg);
        } catch (e) {
            say(String(e.message || e), true);
        }
    }

    async function downloadPNG() {
        const { w, h } = outputSize();
        const { canvas: c } = renderOutput(ui.output, w, h);
        downloadBlob(await canvasBlob(c), `pose3d_${ui.output}_${stamp()}.png`);
    }

    function downloadOpenPose() {
        const { w, h } = outputSize();
        const { json } = renderOutput("openpose_hands", w, h);
        downloadBlob(new Blob([JSON.stringify(json)], { type: "application/json" }), `pose3d_openpose_${stamp()}.json`);
    }

    function saveScene() {
        const data = sceneToJSON({ figures: scene.figures, camera: vp.cameraState() });
        downloadBlob(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), `pose3d_scene_${stamp()}.json`);
    }

    async function loadScene() {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        if (!file) return;
        try {
            const data = sceneFromJSON(JSON.parse(await file.text()));
            scene.figures = data.figures;
            vp.setFigures(scene.figures);
            ui.current = 0;
            if (data.camera) vp.setCameraState(data.camera);
            else vp.frame("front");
            refreshAll();
            commit();
            say(`Loaded ${file.name}.`);
        } catch (e) {
            say(`Could not read ${file.name}: ${e.message || e}`, true);
        }
    }

    // ------------------------------------------------------------------------------------------------- misc

    function section(title, children, open = true) {
        const d = el("details", { class: "pose3d-section", open }, [el("summary", {}, title), ...children]);
        return d;
    }

    let sayTimer = null;
    function say(text, error = false) {
        status.textContent = text;
        status.classList.toggle("pose3d-error", error);
        clearTimeout(sayTimer);
        sayTimer = setTimeout(() => (status.textContent = ""), 6000);
    }

    function sizeChanged() {
        const { w, h } = outputSize();
        view.style.aspectRatio = `${w} / ${h}`;
        view.style.setProperty("--pose3d-ar", String(w / h));
        sizeTag.textContent = `${w} × ${h}`;
        vp.resize();
        schedulePreview();
    }

    function refreshAll() {
        refreshFigureTabs();
        refreshBody();
        refreshJoint();
        refreshPosition();
        refreshUnits();
        refreshPoseFields();
        refreshMine();
    }
    // the current figure's hands and tags
    function refreshPoseFields() {
        const f = currentFigure();
        if (f) {
            handL.value = f.state.hands.l;
            handR.value = f.state.hands.r;
            tagsInput.value = f.state.tags || "";
        }
        refreshTagLine();
    }

    view.addEventListener("keydown", (e) => {
        if (e.target.closest("input, select, textarea")) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && k === "z") (e.shiftKey ? redo : undo)();
        else if ((e.ctrlKey || e.metaKey) && k === "y") redo();
        else if (k === "r") setMode("rotate");
        else if (k === "g") setMode("translate");
        else if (k === "f") frame(null);
        else if (k === "escape") vp.select(null, null);
        else return;
        e.preventDefault();
        e.stopPropagation();
    });
    view.addEventListener("pointerdown", () => view.focus({ preventScroll: true }));
    // the preview and the camera tags catch up with the camera once it stops
    vp.orbit.addEventListener("end", () => schedulePreview());

    // ------------------------------------------------------------------------------------------------- start

    vp.setFigures(scene.figures);
    vp.figures[0].dropToFloor();
    setMode("rotate");
    sizeChanged();
    vp.frame("front");
    refreshAll();
    commit();

    return {
        sizeChanged,
        promptChanged: () => refreshTagLine(),
        refreshUnits,
        viewport: vp,
        scene,
        render: renderOutput,
        outputSize,
        visible: () => {
            vp.resize();
            schedulePreview(true);
        },
        dispose: () => vp.dispose(),
    };
}

export { FIGURE_COLORS };
