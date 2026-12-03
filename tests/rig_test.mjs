// Pose 3D for Forge Neo - the figure's data: skeleton, presets, mirroring and pose files.
// Run: node --test tests/rig_test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    BODY_PRESETS, BODY_RANGES, BONE, BONES, HAND_PRESETS, POSABLE, POSE_INFO, POSE_PRESETS, cameraTags, clampRotation, cleanPose, countTags, figureNoun,
    flipPose, handRotations, jointLimits, mirrorPose, normalizeBody, presetPose, promptWithScene, sceneFromJSON, sceneText, sceneToJSON,
    splitTags,
} from "../pose3d/rig.js";

test("bones come parent before child", () => {
    const seen = new Set();
    for (const b of BONES) {
        if (b.parent) assert.ok(seen.has(b.parent), `${b.name} before its parent ${b.parent}`);
        seen.add(b.name);
    }
});

test("every pose preset names only posable joints, inside their limits", () => {
    for (const [name, pose] of Object.entries(POSE_PRESETS)) {
        for (const [joint, rot] of Object.entries(pose)) {
            assert.ok(POSABLE.includes(joint), `${name}: ${joint} is not posable`);
            assert.equal(rot.length, 3, `${name}: ${joint}`);
            assert.deepEqual(clampRotation(joint, rot), rot, `${name}: ${joint} outside its limits`);
        }
    }
});

test("every pose preset has its group and tags, and hands that exist", () => {
    assert.deepEqual(Object.keys(POSE_INFO).sort(), Object.keys(POSE_PRESETS).sort());
    for (const [name, info] of Object.entries(POSE_INFO)) {
        assert.ok(info.group, `${name}: no group`);
        assert.ok(splitTags(info.tags).length, `${name}: no tags`);
        for (const h of Object.values(info.hands || {})) assert.ok(HAND_PRESETS[h], `${name}: hand ${h}`);
    }
});

test("camera tags: from the side, behind, above, below, straight on", () => {
    const n = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
    const front = [0, 0, 1];
    assert.deepEqual(cameraTags([0, 0.05, 1], front), ["straight-on"]);
    assert.deepEqual(cameraTags(n([0.6, 0.25, 1]), front), []);
    assert.deepEqual(cameraTags([1, 0.05, 0], front), ["from side"]);
    assert.deepEqual(cameraTags([0, 0.05, -1], front), ["from behind"]);
    assert.deepEqual(cameraTags(n([0, 1, 0.8]), front), ["from above"]);
    assert.deepEqual(cameraTags(n([-1, -0.6, 0]), front), ["from side", "from below"]);
    // lying face up, seen from above: no side to speak of
    assert.deepEqual(cameraTags([0, 1, 0.0001], [0, 1, 0]), ["from above"]);
});

test("one figure: its tags go at the end of the prompt once, and come out when they change", () => {
    const one = (tags, view = []) => sceneText([{ body: {}, tags, x: 0 }], view);
    let r = promptWithScene("1girl, solo, standing", one("standing, crossed arms", ["from side"]));
    assert.equal(r.prompt, "1girl, solo, standing, crossed arms, from side");
    r = promptWithScene(r.prompt, one("standing, waving"), r.added);
    assert.equal(r.prompt, "1girl, solo, standing, waving");
    assert.equal(promptWithScene("", one("sitting")).prompt, "sitting");
    assert.equal(promptWithScene("a girl on a beach,\n", one("Sitting")).prompt, "a girl on a beach, Sitting");
    assert.equal(promptWithScene("Sitting, smile", one("sitting")).prompt, "Sitting, smile");
});

test("several figures: how many at the start, a sentence per figure from left to right at the end", () => {
    const woman = { gender: 0 };
    const man = { gender: 1 };
    const scene = sceneText([
        { body: man, tags: "standing, hands on hips", x: 0.4 },
        { body: woman, tags: "sitting, indian style", x: -0.4 },
    ], ["from side"]);
    assert.equal(scene.head, "1boy, 1girl");
    assert.equal(scene.tail, "At left, a woman, sitting, indian style. At right, a man, standing, hands on hips. from side.");
    let r = promptWithScene("school uniform, white background", scene);
    assert.equal(r.prompt, `1boy, 1girl, school uniform, white background. ${scene.tail}`);
    // sent again after a change: the old text comes out, the user's stays
    const next = sceneText([{ body: woman, who: "a nurse", tags: "waving", x: -1 }, { body: woman, tags: "", x: 1 }]);
    r = promptWithScene(r.prompt, next, r.added);
    assert.equal(r.prompt, "2girls, school uniform, white background. At left, a nurse, waving. At right, a woman.");
    // a prompt that says how many keeps its own count
    assert.equal(promptWithScene("2girls, beach", next).added.head, "");
    assert.equal(promptWithScene("", next).prompt, "2girls. At left, a nurse, waving. At right, a woman.");
    assert.deepEqual(countTags([{ gender: 0.2 }, { gender: 0.9 }, { gender: 0.8 }]), ["2boys", "1girl"]);
    // what the user called a figure wins over its body
    const child = { gender: 0.5, age: 0 };
    assert.equal(sceneText([{ body: man, who: "an old man in a suit", x: 0 }, { body: child, who: "a little girl in a yellow dress", x: 1 }]).head, "1boy, 1girl");
    assert.equal(sceneText([{ body: man, who: "a woman with her son", x: 0 }, { body: woman, who: "a knight", x: 1 }]).head, "2girls");
    assert.equal(figureNoun({ gender: 0, age: 0.8 }), "a girl");
    assert.equal(figureNoun({ gender: 1, age: 1 }), "a man");
});

test("a preset comes back as a copy, the rest of the joints at rest", () => {
    const a = presetPose("Running");
    a.thigh_l[0] = 99;
    assert.notEqual(presetPose("Running").thigh_l[0], 99);
});

test("clampRotation keeps a joint inside its limits", () => {
    const lim = jointLimits("shin_l");
    const out = clampRotation("shin_l", [999, -999, 0]);
    assert.equal(out[0], lim[0][1]);
    assert.equal(out[1], lim[1][0]);
});

test("mirroring copies one side onto the other, Y and Z negated", () => {
    const pose = { upperarm_l: [10, 20, -70], forearm_l: [0, -40, 0], spine2: [5, 0, 0] };
    const out = mirrorPose(pose, "l");
    assert.deepEqual(out.upperarm_r, [10, -20, 70]);
    assert.deepEqual(out.forearm_r, [0, 40, 0]);
    assert.deepEqual(out.spine2, [5, 0, 0]);
});

test("flipping twice gives the pose back", () => {
    const pose = presetPose("Fighting stance");
    const back = flipPose(flipPose(pose));
    for (const [joint, rot] of Object.entries(pose)) assert.deepEqual(back[joint].map((v) => v + 0), rot.map((v) => v + 0));
});

test("every body preset and hand preset is usable", () => {
    for (const [name, body] of Object.entries(BODY_PRESETS)) {
        const b = normalizeBody(body);
        for (const [k, [lo, hi]] of Object.entries(BODY_RANGES)) {
            assert.ok(b[k] >= lo && b[k] <= hi, `${name}: ${k} outside its range`);
            if (body[k] !== undefined) assert.equal(b[k], body[k], `${name}: ${k} was changed`);
        }
    }
    for (const preset of Object.keys(HAND_PRESETS)) {
        for (const side of ["l", "r"]) assert.ok(Object.keys(handRotations(side, preset)).length > 0, `${preset} ${side}`);
    }
});

test("a body from an old scene still loads", () => {
    const b = normalizeBody({ height: 178, head: 1, build: 1.05, bust: 0, waist: 1.08 });
    assert.equal(b.height, 178);
    assert.equal(b.gender, 1);
    assert.equal(b.waist, undefined, "the old measures are left behind");
    assert.equal(normalizeBody({ height: 170, gender: 0, weight: 0.9 }).weight, undefined, "a 0.1.0 weight is left behind");
    assert.ok(BONE.head);
});

test("cleanPose drops unknown joints and zero rotations", () => {
    assert.deepEqual(cleanPose({ spine1: [0, 0, 0], nope: [1, 2, 3], head: [1.234, 0, 0] }), { head: [1.23, 0, 0] });
});

test("a scene survives saving and loading", () => {
    const scene = {
        figures: [
            { body: BODY_PRESETS["Adult man"], pose: presetPose("Walking"), hands: { l: "Fist", r: "Open" }, position: [0.3, 0, -0.2], color: "#8fb4d8", tags: "walking" },
            { body: {}, pose: presetPose("Sitting"), hands: {}, position: [0, 0, 0] },
        ],
        camera: { position: [1, 1.5, 3], target: [0, 0.85, 0], fov: 35 },
    };
    const json = JSON.parse(JSON.stringify(sceneToJSON(scene)));
    const back = sceneFromJSON(json);
    assert.equal(back.figures.length, 2);
    assert.deepEqual(back.figures[0].pose, cleanPose(presetPose("Walking")));
    assert.deepEqual(back.figures[0].hands, { l: "Fist", r: "Open" });
    assert.deepEqual(back.figures[0].position, [0.3, 0, -0.2]);
    assert.equal(back.figures[0].tags, "walking");
    assert.deepEqual(back.camera, scene.camera);
    assert.deepEqual(sceneToJSON(back), json);
});

test("a file with one pose on its own loads as one figure", () => {
    const back = sceneFromJSON({ pose: { head: [10, 0, 0] } });
    assert.equal(back.figures.length, 1);
    assert.deepEqual(back.figures[0].pose, { head: [10, 0, 0] });
    assert.throws(() => sceneFromJSON({}));
    assert.throws(() => sceneFromJSON(null));
});
